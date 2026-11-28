#!/usr/bin/env node
// Analyse changes from the command line, e.g. for the judges' unseen set.
//   npm run analyze -- CH009                       practice change by id
//   npm run analyze -- S006 "Event incompatible"   ad-hoc change
//   npm run analyze -- --file unseen.json [--out results.json]
//     (unseen.json: array of { change_id, component_id, change_type, urgency })
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildModel, analyzeChange } from '../../engine/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dataset = JSON.parse(await readFile(process.env.DATA_PATH ?? path.join(root, 'data/ps04.json'), 'utf8'));
const model = buildModel(dataset);
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };

let changes;
if (flag('--file')) {
  const raw = JSON.parse(await readFile(flag('--file'), 'utf8'));
  changes = Array.isArray(raw) ? raw : raw.changes;
} else if (args[0]?.startsWith('S') && args[1]) {
  changes = [{ component_id: args[0], change_type: args[1], urgency: args[2] ?? null }];
} else if (args.length) {
  changes = args.map((id) => dataset.changes.find((c) => c.change_id === id) ?? { change_id: id, missing: true });
} else {
  console.error('Usage: npm run analyze -- <CHxxx ...> | <Sxxx> "<change type>" | --file changes.json');
  process.exit(2);
}

const results = changes.map((c) => {
  if (c.missing) return { change: c, error: `Unknown change_id ${c.change_id}` };
  try { return analyzeChange(model, c); } catch (err) { return { change: c, error: err.message }; }
});

if (flag('--out')) {
  await writeFile(flag('--out'), JSON.stringify(results, null, 2) + '\n');
  console.log(`Wrote ${results.length} result(s) to ${flag('--out')}`);
}
for (const r of results) {
  if (r.error) { console.log(`\n${r.change.change_id ?? r.change.component_id}: ERROR ${r.error}`); continue; }
  const s = r.summary;
  console.log(`\n${r.change.change_id ?? 'ad-hoc'} ${r.root.component_id} (${r.root.name}) ${r.change.change_type}: ` +
    `${s.overallRisk}, ${s.affectedCount} affected (${s.direct} direct, ${s.indirect} indirect), ` +
    `High ${s.byRisk.High} / Degraded ${s.byRisk.Degraded} / Uncertain ${s.byRisk.Uncertain}, cycles ${s.cyclesDetected}`);
  for (const a of r.affected) {
    console.log(`  ${a.risk.padEnd(9)} ${a.relation.padEnd(8)} ${a.component_id} ${String(a.name).padEnd(22)} conf ${a.confidenceLabel.padEnd(6)} ${a.path.join(' -> ')}`);
  }
  for (const x of r.notAffected) console.log(`  not hit           ${x.component_id} ${x.reason}`);
  r.mitigationPlan.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
}
