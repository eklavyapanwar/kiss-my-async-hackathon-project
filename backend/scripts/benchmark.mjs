#!/usr/bin/env node
// Runs every practice change through the engine and scores it against the rules.
// Usage: npm run bench [-- <dataset.json>]   Writes data/benchmark-report.{json,md}.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildModel, runBenchmark } from '../../engine/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const datasetPath = process.argv[2] ?? path.join(root, 'data/ps04.json');
const dataset = JSON.parse(await readFile(datasetPath, 'utf8'));

const t0 = performance.now();
const model = buildModel(dataset);
const buildMs = performance.now() - t0;
const report = runBenchmark(model, dataset.changes);

const md = [
  '# PS-04 benchmark',
  '',
  `Dataset: ${path.basename(datasetPath)} (${dataset.components.length} components, ${dataset.dependencies.length} dependencies, ${dataset.telemetry.length} telemetry rows)`,
  '',
  `**${report.passed}/${report.changes} changes pass (${report.passRate}%)**, ${report.checks.passed}/${report.checks.total} checks. ` +
    `Model build ${buildMs.toFixed(1)} ms, analysis avg ${report.avgMs} ms, max ${report.maxMs} ms.`,
  '',
  'Each change is compared with a brute-force oracle that enumerates every simple path, plus rule checks (R1-R5).',
  '',
  '| Change | Component | Type | Overall | Affected | High | Degraded | Uncertain | Direct | Indirect | Cycles | ms | Result |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...report.rows.map((r) =>
    `| ${r.change_id} | ${r.component_id} | ${r.change_type} | ${r.overallRisk} | ${r.affected} | ${r.byRisk.High} | ${r.byRisk.Degraded} | ${r.byRisk.Uncertain} | ${r.direct} | ${r.indirect} | ${r.cycles} | ${r.ms} | ${r.pass ? 'PASS' : 'FAIL'} |`),
  '',
  ...report.rows.filter((r) => !r.pass).flatMap((r) => [
    `## ${r.change_id} failures`, ...r.checks.filter((c) => !c.ok).map((c) => `- ${c.name}: ${c.detail}`), '']),
].join('\n');

await writeFile(path.join(root, 'data/benchmark-report.json'), JSON.stringify({ buildMs, ...report }, null, 2) + '\n');
await writeFile(path.join(root, 'data/benchmark-report.md'), md + '\n');

for (const r of report.rows) {
  const failed = r.checks.filter((c) => !c.ok).map((c) => c.name);
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.change_id} ${r.component_id} ${r.change_type.padEnd(19)} affected=${String(r.affected).padStart(2)} ${r.ms}ms${failed.length ? '  <- ' + failed.join('; ') : ''}`);
}
console.log(`\n${report.passed}/${report.changes} changes pass (${report.passRate}%), ${report.checks.passed}/${report.checks.total} checks, avg ${report.avgMs} ms`);
process.exitCode = report.passed === report.changes ? 0 : 1;
