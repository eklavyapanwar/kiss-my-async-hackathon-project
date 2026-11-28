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
