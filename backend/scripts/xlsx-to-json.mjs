#!/usr/bin/env node
// Converts data/PS04_Before_It_Breaks.xlsx into data/ps04.json.
// Usage: npm run convert [-- <input.xlsx> <output.json>]
// Blank cells become null (Readme: "blanks mean unknown or not applicable").
import readXlsxFile from 'read-excel-file/node';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const input = process.argv[2] ?? path.join(root, 'data/PS04_Before_It_Breaks.xlsx');
const output = process.argv[3] ?? path.join(root, 'data/ps04.json');

// Sheet name -> key in the JSON output.
const TABLES = {
  Components: 'components',
  Dependencies: 'dependencies',
  Telemetry: 'telemetry',
  Changes: 'changes',
  Rules: 'rules',
};

function clean(v) {
  if (v === null || v === undefined || v === '') return null;
  // Timestamps are IST local time; keep them as written, without a timezone shift.
  if (v instanceof Date) return v.toISOString().replace('T', ' ').slice(0, 19);
  return typeof v === 'string' ? v.trim() : v;
}

function toObjects(rows) {
  const [header, ...body] = rows;
  return body
    .filter((r) => r.some((v) => clean(v) !== null))
    .map((r) => Object.fromEntries(header.filter(Boolean).map((k, i) => [k, clean(r[i])])));
}

const sheets = new Map((await readXlsxFile(input)).map((s) => [s.sheet, s.data]));
const out = { source: path.basename(input) };

if (sheets.has('Readme')) {
  out.readme = Object.fromEntries(
    sheets.get('Readme').filter((r) => clean(r[0]) !== null).map((r) => [clean(r[0]), clean(r[1])]),
  );
}

for (const [sheetName, key] of Object.entries(TABLES)) {
  if (!sheets.has(sheetName)) throw new Error(`Missing sheet "${sheetName}" in ${input}`);
  out[key] = toObjects(sheets.get(sheetName));
}

await writeFile(output, JSON.stringify(out, null, 2) + '\n');
console.log(`Wrote ${path.relative(process.cwd(), output)}: ` +
  Object.values(TABLES).map((k) => `${out[k].length} ${k}`).join(', '));
