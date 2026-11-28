// Parse a set of changes from CSV, JSON or an .xlsx file shaped like the Changes sheet.

const ALIASES = {
  change_id: ['change_id', 'id', 'change'],
  component_id: ['component_id', 'component', 'service', 'service_id'],
  change_type: ['change_type', 'type'],
  urgency: ['urgency', 'priority'],
  description: ['description', 'desc'],
}

function normaliseRow(obj) {
  const lower = Object.fromEntries(Object.entries(obj).map(([k, v]) => [String(k).trim().toLowerCase(), v]))
  const out = {}
  for (const [key, names] of Object.entries(ALIASES)) {
    const hit = names.find((n) => lower[n] !== undefined && lower[n] !== null && lower[n] !== '')
    out[key] = hit ? String(lower[hit]).trim() : null
  }
  return out
}

function fromTable(rows) {
  const [header, ...body] = rows
  return body
    .filter((r) => r.some((v) => v !== null && v !== ''))
    .map((r) => normaliseRow(Object.fromEntries(header.map((h, i) => [h, r[i]]))))
}

function splitCsvLine(line) {
  const out = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',' || ch === '\t') { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out.map((v) => v.trim())
}

export function parseText(text) {
  const t = text.trim()
  if (!t) return []
  if (t.startsWith('[') || t.startsWith('{')) {
    const data = JSON.parse(t)
    const list = Array.isArray(data) ? data : data.changes
    if (!Array.isArray(list)) throw new Error('JSON must be an array of changes or { "changes": [...] }')
    return list.map(normaliseRow)
  }
  const lines = t.split(/\r?\n/).filter((l) => l.trim())
  const first = splitCsvLine(lines[0]).map((h) => h.toLowerCase())
  if (first.includes('component_id') || first.includes('change_type')) {
    return fromTable(lines.map(splitCsvLine))
  }
  // Headerless shorthand: "S006, Event incompatible, Planned" per line.
  return lines.map((l) => {
    const [component_id, change_type, urgency] = splitCsvLine(l)
    return { change_id: null, component_id, change_type, urgency: urgency || null, description: null }
  })
}

export async function parseFile(file) {
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile } = await import('read-excel-file/browser')
    const sheets = await readXlsxFile(file)
    const sheet = sheets.find((s) => s.sheet === 'Changes') ?? sheets.find((s) => String(s.data[0] ?? '').toLowerCase().includes('component_id')) ?? sheets[0]
    return fromTable(sheet.data)
  }
  return parseText(await file.text())
}

export function toCsv(rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const cols = Object.keys(rows[0] ?? {})
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n') + '\n'
}
