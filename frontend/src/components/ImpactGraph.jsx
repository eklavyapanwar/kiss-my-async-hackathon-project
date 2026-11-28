import { memo, useEffect, useMemo } from 'react'
import { ReactFlow, Background, Controls, MiniMap, Handle, Position, MarkerType, useReactFlow, ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { model, components, tierShort } from '../lib/engine.js'
import { layoutGraph, layoutByDomain, NODE_W } from '../lib/layout.js'

const RISK_VAR = { High: 'var(--high)', Degraded: 'var(--degraded)', Uncertain: 'var(--uncertain)' }

const ServiceNode = memo(function ServiceNode({ data }) {
  const { comp, risk, isRoot, relation, dim, selected, onPath } = data
  const cls = [
    'svc',
    isRoot ? 'svc-root' : risk ? `svc-${risk.toLowerCase()}` : 'svc-safe',
    dim ? 'svc-dim' : '',
    selected ? 'svc-selected' : '',
    onPath ? 'svc-onpath' : '',
  ].join(' ')
  return (
    <div className={cls}>
      <Handle type="target" position={Position.Left} className="svc-handle" isConnectable={false} />
      <div className="svc-top">
        <span className="svc-id">{comp.component_id}</span>
        <span className={`svc-tier tier-${tierShort(comp.criticality).toLowerCase()}`}>{tierShort(comp.criticality)}</span>
      </div>
      <div className="svc-name" title={comp.name}>{comp.name}</div>
      <div className="svc-meta">
        {isRoot ? 'Changed service' : risk ? `${risk} · ${relation}` : comp.domain}
      </div>
      <Handle type="source" position={Position.Right} className="svc-handle" isConnectable={false} />
    </div>
  )
})

function LaneNode({ data }) {
  return <div className="lane" style={{ width: NODE_W }}>{data.label}</div>
}

const nodeTypes = { svc: ServiceNode, lane: LaneNode }

function FitOnChange({ fitKey }) {
  const { fitView } = useReactFlow()
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.12, duration: 300 }), 120)
    return () => clearTimeout(t)
  }, [fitKey, fitView])
  return null
}

function GraphInner({ result, view, selectedId, onSelect }) {
  const rootId = result.root.component_id
  const scope = result.contractScope
  const affectedById = useMemo(() => new Map(result.affected.map((a) => [a.component_id, a])), [result])

  // Structure (which nodes and edges, and where) only depends on the change and the view.
  const structure = useMemo(() => {
    const ids = view === 'full'
      ? components.map((c) => c.component_id)
      : [rootId, ...result.affected.map((a) => a.component_id)]
    const idSet = new Set(ids)
    const rawEdges = model.edges
      .filter((e) => idSet.has(e.provider_id) && idSet.has(e.consumer_id))
      .map((e) => ({
        id: e.edge_id,
        source: e.provider_id,
        target: e.consumer_id,
        dep: e,
        // R2: a first-hop edge on an unbroken contract does not carry this change.
        blocked: e.provider_id === rootId && scope !== 'ALL' && e.contract_type !== scope,
      }))
    const edges = view === 'full' ? rawEdges : rawEdges.filter((e) => !e.blocked)
    if (view === 'full') {
      const { pos, domains, colWidth } = layoutByDomain(components)
      return { ids, edges, pos, lanes: domains.map((d, i) => ({ d, x: i * colWidth })) }
    }
    return { ids, edges, pos: layoutGraph(ids, edges, { rootId }), lanes: [] }
  }, [result, view, rootId, scope])

  const pathEdges = useMemo(() => new Set(result.affected.flatMap((a) => a.edges.map((e) => e.edge_id))), [result])
  const selected = affectedById.get(selectedId)
  const selectedEdges = useMemo(() => new Set(selected?.edges.map((e) => e.edge_id) ?? []), [selected])
  const selectedNodes = useMemo(() => new Set(selected?.path ?? []), [selected])

  const nodes = useMemo(() => [
    ...structure.lanes.map((l) => ({
      id: `lane-${l.d}`,
      type: 'lane',
      position: { x: l.x, y: 0 },
      data: { label: l.d },
      draggable: false,
      selectable: false,
    })),
    ...structure.ids.map((id) => {
    const a = affectedById.get(id)
    return {
      id,
      type: 'svc',
      position: structure.pos.get(id),
      data: {
        comp: model.components.get(id),
        risk: a?.risk ?? null,
        relation: a?.relation,
        isRoot: id === rootId,
        dim: view === 'full' && !a && id !== rootId,
        selected: id === selectedId,
        onPath: selected ? selectedNodes.has(id) : false,
      },
      draggable: false,
    }
  })], [structure, affectedById, rootId, view, selectedId, selected, selectedNodes])

  const edges = useMemo(() => structure.edges.map((e) => {
    const onSel = selectedEdges.has(e.id)
    const onAny = pathEdges.has(e.id)
    const color = onSel || onAny ? RISK_VAR[e.dep.risk] : 'var(--edge-muted)'
    const faded = selected && !onSel
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      animated: onSel,
      className: `edge ${onSel ? 'edge-selected' : ''} ${e.blocked ? 'edge-blocked' : ''}`,
      style: {
        stroke: color,
        strokeWidth: onSel ? 2.6 : onAny ? 1.6 : 1,
        strokeDasharray: e.dep.risk === 'Uncertain' ? '5 4' : undefined,
        opacity: faded ? 0.22 : onAny || view === 'impact' ? 1 : 0.3,
      },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
      zIndex: onSel ? 10 : 0,
    }
  }), [structure, selectedEdges, pathEdges, selected, view])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={(_, n) => n.type === 'svc' && onSelect(n.id)}
      onPaneClick={() => onSelect(null)}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      fitView
      minZoom={0.15}
      maxZoom={1.75}
      proOptions={{ hideAttribution: true }}
    >
      <FitOnChange fitKey={`${result.change.component_id}|${result.change.change_type}|${view}`} />
      <Background gap={22} size={1} color="var(--border)" />
      <Controls showInteractive={false} position="bottom-left" />
      {view === 'full' && (
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => (n.type === 'lane' ? 'transparent' : n.data.isRoot ? 'var(--root)' : RISK_VAR[n.data.risk] ?? 'var(--surface-3)')}
          maskColor="rgba(120,130,150,0.12)"
        />
      )}
    </ReactFlow>
  )
}

export function ImpactGraph(props) {
  const { result, view, onView } = props
  return (
    <section className="graph card" aria-label="Dependency graph">
      <div className="graph-head">
        <div>
          <h2 className="h2">Impact map</h2>
          <p className="muted small">Arrows show how the change travels, from provider to consumer. Click a service for its path.</p>
        </div>
        <div className="seg seg-sm" role="group" aria-label="Graph view">
          <button type="button" aria-pressed={view === 'impact'} className={`seg-btn ${view === 'impact' ? 'seg-on' : ''}`} onClick={() => onView('impact')}>
            Impacted only
          </button>
          <button type="button" aria-pressed={view === 'full'} className={`seg-btn ${view === 'full' ? 'seg-on' : ''}`} onClick={() => onView('full')}>
            All 60 services
          </button>
        </div>
      </div>
      <div className="graph-canvas">
        {result.affected.length === 0 && view === 'impact' ? (
          <div className="empty">
            <div className="empty-icon" aria-hidden="true">✓</div>
            <h3>Nothing downstream breaks</h3>
            <p className="muted">
              No service consumes {result.root.component_id} over {result.contractScope === 'ALL' ? 'any contract' : `a ${result.contractScope} contract`}.
              {result.notAffected.length > 0 && ` ${result.notAffected.length} consumer(s) use other contracts and stay safe.`}
            </p>
            <button type="button" className="btn" onClick={() => onView('full')}>Show all 60 services</button>
          </div>
        ) : (
          <ReactFlowProvider>
            <GraphInner {...props} />
          </ReactFlowProvider>
        )}
      </div>
      <div className="graph-legend" aria-label="Legend">
        <span className="legend-item"><span className="swatch swatch-root" />Changed</span>
        <span className="legend-item"><span className="swatch swatch-high" />High</span>
        <span className="legend-item"><span className="swatch swatch-degraded" />Degraded</span>
        <span className="legend-item"><span className="swatch swatch-uncertain" />Uncertain (dashed)</span>
        <span className="legend-item"><span className="swatch swatch-safe" />Not affected</span>
      </div>
    </section>
  )
}
