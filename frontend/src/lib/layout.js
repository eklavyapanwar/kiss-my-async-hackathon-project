// Left-to-right layered layout (dagre): the changed service on the left, impact flowing right.
import dagre from '@dagrejs/dagre'

export const NODE_W = 188
export const NODE_H = 66

export function layoutGraph(nodeIds, edges, { rankdir = 'LR', rootId } = {}) {
  const g = new dagre.graphlib.Graph({ multigraph: true })
  g.setGraph({ rankdir, nodesep: 18, ranksep: 70, marginx: 20, marginy: 20 })
  g.setDefaultEdgeLabel(() => ({}))
  for (const id of nodeIds) g.setNode(id, { width: NODE_W, height: NODE_H })
  for (const e of edges) {
    // Edges into the root would pull it right; skip them for layout only (cycles back to the root).
    if (e.target === rootId) continue
    g.setEdge(e.source, e.target, {}, e.id)
  }
  dagre.layout(g)
  const pos = new Map()
  for (const id of nodeIds) {
    const n = g.node(id)
    pos.set(id, { x: n.x - NODE_W / 2, y: n.y - NODE_H / 2 })
  }
  return pos
}

// Full map: one column per domain, so 60 services read as a tidy grid instead of a tall tree.
export function layoutByDomain(comps, { colGap = 64, rowGap = 16 } = {}) {
  const domains = [...new Set(comps.map((c) => c.domain))]
  const pos = new Map()
  let rows = 0
  domains.forEach((d, col) => {
    const inDomain = comps.filter((c) => c.domain === d)
    rows = Math.max(rows, inDomain.length)
    inDomain.forEach((c, row) => {
      pos.set(c.component_id, { x: col * (NODE_W + colGap), y: 40 + row * (NODE_H + rowGap) })
    })
  })
  const height = 40 + rows * (NODE_H + rowGap) + 6
  return { pos, domains, colWidth: NODE_W + colGap, height }
}
