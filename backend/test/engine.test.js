import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildModel, analyzeChange, edgeRisk, contractForChange, runBenchmark } from '../../engine/index.js';

const comp = (id, criticality = 'Tier 1') => ({ component_id: id, name: id.toLowerCase(), domain: 'Test', type: 'API', criticality, owner: 'Team T' });
let n = 0;
const dep = (consumer, provider, contract_type = 'API', strength = 'Hard', evidence = 'Confirmed') =>
  ({ edge_id: `E${++n}`, consumer_id: consumer, provider_id: provider, contract_type, strength, evidence });
const model = (ids, deps) => buildModel({ components: ids.map((i) => comp(i)), dependencies: deps, telemetry: [] });
const byId = (res) => Object.fromEntries(res.affected.map((a) => [a.component_id, a]));

test('R4 edge risk table', () => {
  assert.equal(edgeRisk({ strength: 'Hard', evidence: 'Confirmed' }), 'High');
  assert.equal(edgeRisk({ strength: 'Hard', evidence: 'Observed' }), 'High');
  assert.equal(edgeRisk({ strength: 'Soft', evidence: 'Observed' }), 'Degraded');
  assert.equal(edgeRisk({ strength: 'Hard', evidence: 'Inferred' }), 'Uncertain');
  assert.equal(edgeRisk({ strength: 'Unknown', evidence: 'Confirmed' }), 'Uncertain');
  assert.equal(edgeRisk({ strength: null, evidence: null }), 'Uncertain');
});

test('R2 change type to contract scope', () => {
  assert.equal(contractForChange('Unavailable'), null);
  assert.equal(contractForChange('API incompatible'), 'API');
  assert.equal(contractForChange('Schema incompatible'), 'Data');
  assert.equal(contractForChange('event breaking'), 'Event');
  assert.throws(() => contractForChange('Something odd'));
});

test('R1 impact flows provider to consumer, never upstream', () => {
  const m = model(['A', 'B', 'C'], [dep('B', 'A'), dep('A', 'C')]); // B uses A, A uses C
  const res = analyzeChange(m, { component_id: 'A', change_type: 'Unavailable' });
  assert.deepEqual(Object.keys(byId(res)), ['B']);
});

test('R2 incompatible change only crosses matching first-hop contracts', () => {
  const m = model(['A', 'B', 'C'], [dep('B', 'A', 'API'), dep('C', 'A', 'Event')]);
  const res = analyzeChange(m, { component_id: 'A', change_type: 'API incompatible' });
  assert.deepEqual(Object.keys(byId(res)), ['B']);
  assert.equal(res.notAffected[0].component_id, 'C');
});

test('R3 any contract type is exposed after the first hop', () => {
  const m = model(['A', 'B', 'C'], [dep('B', 'A', 'API'), dep('C', 'B', 'Event')]);
  const res = analyzeChange(m, { component_id: 'A', change_type: 'API incompatible' });
  const got = byId(res);
  assert.equal(got.C.relation, 'indirect');
  assert.deepEqual(got.C.path, ['A', 'B', 'C']);
});

test('R5 weakest link on a path, strongest path wins', () => {
  // A -> B (Hard) -> D (Soft)  gives Degraded; A -> C (Hard) -> D (Hard) gives High: High wins.
  const m = model(['A', 'B', 'C', 'D'], [
    dep('B', 'A'), dep('D', 'B', 'API', 'Soft'), dep('C', 'A'), dep('D', 'C'),
  ]);
  const got = byId(analyzeChange(m, { component_id: 'A', change_type: 'Unavailable' }));
  assert.equal(got.D.risk, 'High');
  assert.deepEqual(got.D.path, ['A', 'C', 'D']);
});

test('R5 a single weak edge caps everything behind it', () => {
  const m = model(['A', 'B', 'C'], [dep('B', 'A', 'API', 'Hard', 'Inferred'), dep('C', 'B')]);
  const got = byId(analyzeChange(m, { component_id: 'A', change_type: 'Unavailable' }));
  assert.equal(got.B.risk, 'Uncertain');
  assert.equal(got.C.risk, 'Uncertain');
  assert.match(got.C.reason, /incomplete/);
});

test('R5 cycles terminate, are reported, and the root stays High', () => {
  // A -> B -> C -> B (cycle B/C) and C -> A (back to the root)
  const m = model(['A', 'B', 'C'], [dep('B', 'A'), dep('C', 'B'), dep('B', 'C'), dep('A', 'C')]);
  const res = analyzeChange(m, { component_id: 'A', change_type: 'Unavailable' });
  assert.equal(res.root.risk, 'High');
  assert.equal(res.affected.length, 2);
  assert.ok(!res.affected.some((a) => a.component_id === 'A'));
  assert.ok(res.cycles.length >= 1);
});

test('direct consumer stays direct even when an indirect path is stronger', () => {
  const m = model(['A', 'B', 'C'], [dep('C', 'A', 'API', 'Soft'), dep('B', 'A'), dep('C', 'B')]);
  const got = byId(analyzeChange(m, { component_id: 'A', change_type: 'Unavailable' }));
  assert.equal(got.C.relation, 'direct');
  assert.equal(got.C.risk, 'High');
});

test('unknown component is rejected', () => {
  const m = model(['A'], []);
  assert.throws(() => analyzeChange(m, { component_id: 'Z', change_type: 'Unavailable' }), /Unknown component/);
});

test('telemetry raises confidence but never changes the risk label', () => {
  const deps = [dep('B', 'A', 'API', 'Hard', 'Observed')];
  const base = { components: ['A', 'B'].map((i) => comp(i)), dependencies: deps };
  const tel = [1, 2, 3].map((i) => ({ observation_id: `O${i}`, timestamp: `2026-10-0${i} 10:00:00`, consumer_id: 'B', provider_id: 'A', calls: 100, status: 'OK', latency_ms: 50 }));
  const without = byId(analyzeChange(buildModel({ ...base, telemetry: [] }), { component_id: 'A', change_type: 'Unavailable' })).B;
  const withTel = byId(analyzeChange(buildModel({ ...base, telemetry: tel }), { component_id: 'A', change_type: 'Unavailable' })).B;
  assert.equal(without.risk, withTel.risk);
  assert.ok(withTel.confidence > without.confidence);
});

test('benchmark catches a wrong engine answer', () => {
  // Sanity check that the oracle is not a rubber stamp: corrupt one edge after building.
  const data = JSON.parse(readFileSync(new URL('../../data/ps04.json', import.meta.url)));
  const m = buildModel(data);
  const target = data.changes.find((c) => c.change_id === 'CH009');
  const realRun = runBenchmark(m, [target]);
  assert.equal(realRun.passed, 1);
  const e = m.edges.find((x) => x.provider_id === target.component_id && x.contract_type === 'Event');
  e.rank = 3; // engine now sees this edge as High while the oracle uses the R4 label
  assert.equal(runBenchmark(m, [target]).passed, 0);
});

test('all 36 practice changes pass the rule benchmark', () => {
  const data = JSON.parse(readFileSync(new URL('../../data/ps04.json', import.meta.url)));
  const report = runBenchmark(buildModel(data), data.changes);
  const failed = report.rows.filter((r) => !r.pass).map((r) => r.change_id);
  assert.deepEqual(failed, []);
  assert.equal(report.changes, 36);
});
