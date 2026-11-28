// Turns an engine result into a shareable Markdown report and file downloads.

export function toMarkdown(r) {
  const s = r.summary
  const title = r.change.change_id ? `${r.change.change_id}: ` : 'What-if: '
  const lines = [
    `# ${title}${r.root.component_id} ${r.root.name} - ${r.change.change_type}`,
    '',
    `Urgency: ${r.change.urgency ?? 'n/a'} | Contract scope: ${r.contractScope} | Overall risk: **${s.overallRisk}**`,
    '',
    `- Affected: ${s.affectedCount} (${s.direct} direct, ${s.indirect} indirect), max depth ${s.maxDepth}`,
    `- High ${s.byRisk.High}, Degraded ${s.byRisk.Degraded}, Uncertain ${s.byRisk.Uncertain}`,
    `- Blast radius ${s.blastRadiusPct}% | Tier 0 affected ${s.tier0Affected} (${s.tier0High} High) | Cycles ${s.cyclesDetected}`,
    '',
    '## Rollout plan',
    ...r.mitigationPlan.map((p, i) => `${i + 1}. ${p}`),
    '',
    '## Affected services',
    '',
    '| Service | Risk | Relation | Tier | Hops | Confidence | Owner | Path |',
    '|---|---|---|---|---|---|---|---|',
    ...r.affected.map((a) => `| ${a.component_id} ${a.name} | ${a.risk} | ${a.relation} | ${a.criticality} | ${a.hops} | ${Math.round(a.confidence * 100)}% ${a.confidenceLabel} | ${a.owner} | ${a.path.join(' -> ')} |`),
    '',
    '## Reasons and mitigations',
    ...r.affected.flatMap((a) => ['', `### ${a.component_id} ${a.name} (${a.risk})`, a.reason, '', ...a.mitigations.map((m) => `- ${m}`)]),
  ]
  if (r.notAffected.length) {
    lines.push('', '## Direct consumers that stay safe', ...r.notAffected.map((n) => `- ${n.component_id}: ${n.reason}`))
  }
  if (r.cycles.length) {
    lines.push('', '## Cycles', ...r.cycles.map((c) => `- ${(c.example ?? c.members).join(' -> ')}: ${c.note}`))
  }
  lines.push('', `_${r.disclaimer}_`, '')
  return lines.join('\n')
}

export function download(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function reportName(r, ext) {
  const id = r.change.change_id ?? `whatif-${r.root.component_id}-${r.change.change_type.replace(/\s+/g, '-').toLowerCase()}`
  return `impact-${id}.${ext}`
}
