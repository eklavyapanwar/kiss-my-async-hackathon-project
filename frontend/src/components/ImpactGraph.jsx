import { lazy, memo, Suspense, useEffect, useMemo, useState } from 'react'
import { ReactFlow, Background, BackgroundVariant, Controls, MiniMap, Handle, Position, MarkerType, useReactFlow, ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { model, components, tierShort } from '../lib/engine.js'
import { layoutGraph, layoutByDomain, NODE_W, NODE_H } from '../lib/layout.js'
import { useRipple } from '../lib/useRipple.js'
import { riskLabel } from '../lib/copy.js'
import { FILTERS, filterIds } from '../lib/filters.js'
import { Info } from './Info.jsx'

// three.js is large; only load it when someone opens the 3D view.
const ImpactGraph3D = lazy(() => import('./ImpactGraph3D.jsx'))

const RISK_VAR = { High: 'var(--high)', Degraded: 'var(--degraded)', Uncertain: 'var(--uncertain)' }
const DOMAIN_ICON = { Identity: '🔐', Commerce: '🛒', Fulfillment: '📦', Billing: '💳', Analytics: '📊', Platform: '🧱' }

const SIDES = [['l', Position.Left], ['r', Position.Right], ['t', Position.Top], ['b', Position.Bottom]]

// Pick the sides that face each other, so edges in the grid do not loop around nodes.
function sidesFor(sp, tp) {
  const dx = tp.x - sp.x
  const dy = tp.y - sp.y
  if (Math.abs(dx) < 10) return dy > 0 ? ['b', 't'] : ['t', 'b']
  return dx > 0 ? ['r', 'l'] : ['l', 'r']
}

const ServiceNode = memo(function ServiceNode({ data }) {
  const { comp, risk, isRoot, relation, state } = data
  // state: root | lit | fresh (lit this hop) | pending (will be hit later) | safe
  const lit = state === 'lit' || state === 'fresh'
  const cls = [
    'svc',
    isRoot ? 'svc-root' : lit ? `svc-${risk.toLowerCase()}` : 'svc-safe',
    state === 'fresh' ? 'svc-fresh' : '',
    state === 'pending' ? 'svc-pending' : '',
    state === 'safe' ? 'svc-dim' : '',
  ].join(' ')
  return (
    <div className={cls}>
      {isRoot && <span className="svc-pulse" aria-hidden="true" />}
      {SIDES.map(([id, pos]) => <Handle key={`t-${id}`} id={`t-${id}`} type="target" position={pos} className="svc-handle" isConnectable={false} />)}
      <div className="svc-top">
        <span className="svc-id">{comp.component_id}</span>
        <span className={`svc-tier tier-${tierShort(comp.criticality).toLowerCase()}`}>{tierShort(comp.criticality)}</span>
      </div>
      <div className="svc-name" title={comp.name}>{comp.name}</div>
      <div className="svc-meta">
        {isRoot ? '⚡ Changed service' : lit ? `${riskLabel(risk)} · ${relation}` : state === 'pending' ? 'Waiting…' : comp.type}
      </div>
      {SIDES.map(([id, pos]) => <Handle key={`s-${id}`} id={`s-${id}`} type="source" position={pos} className="svc-handle" isConnectable={false} />)}
    </div>
  )
})

function LaneNode({ data }) {
  return (
    <div className={`lane ${data.hit ? 'lane-hit' : ''}`} style={{ width: NODE_W, height: data.height }}>
      <span className="lane-title"><span aria-hidden="true">{DOMAIN_ICON[data.label] ?? '•'}</span> {data.label}</span>
      {data.hit > 0 && <span className="lane-count">{data.hit} hit</span>}
    </div>
  )
}

const nodeTypes = { svc: ServiceNode, lane: LaneNode }

function FitOnChange({ fitKey }) {
  const { fitView } = useReactFlow()
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.08, duration: 400 }), 120)
    return () => clearTimeout(t)
  }, [fitKey, fitView])
  return null
}

function GraphInner({ result, view, selectedId, onSelect, hop, only }) {
  const rootId = result.root.component_id
  const scope = result.contractScope
  const [hoverId, setHoverId] = useState(null)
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
    if (view === 'full') {
      // 107 crossing edges in a grid read as noise; show only the edges that carry this change.
      const carried = new Set(result.affected.flatMap((a) => a.edges.map((e) => e.edge_id)))
      const { pos, domains, colWidth, height } = layoutByDomain(components)
      return { ids, edges: rawEdges.filter((e) => carried.has(e.id)), pos, lanes: domains.map((d, i) => ({ d, x: i * colWidth, height })) }
    }
    const edges = rawEdges.filter((e) => !e.blocked)
    return { ids, edges, pos: layoutGraph(ids, edges, { rootId }), lanes: [] }
  }, [result, view, rootId, scope])

  // When was each node reached? Root at 0, affected at their BFS hop.
  const reachedAt = (id) => (id === rootId ? 0 : affectedById.get(id)?.hops ?? Infinity)
  const pathEdges = useMemo(() => new Set(result.affected.flatMap((a) => a.edges.map((e) => e.edge_id))), [result])

  // Hover wins over selection for highlighting, so judges can sweep the mouse over the map.
  const focusId = hoverId ?? selectedId
  const focused = affectedById.get(focusId)
  const focusEdges = useMemo(() => new Set(focused?.edges.map((e) => e.edge_id) ?? []), [focused])
  const focusNodes = useMemo(() => new Set(focused?.path ?? []), [focused])

  const nodes = useMemo(() => {
    const laneHits = {}
    for (const a of result.affected) if (a.hops <= hop) laneHits[a.domain] = (laneHits[a.domain] ?? 0) + 1
    return [
      ...structure.lanes.map((l) => ({
        id: `lane-${l.d}`,
        type: 'lane',
        position: { x: l.x - 8, y: -6 },
        data: { label: l.d, hit: laneHits[l.d] ?? 0, height: l.height },
        width: NODE_W + 16,
        height: l.height,
        draggable: false,
        selectable: false,
        zIndex: -1,
      })),
      ...structure.ids.map((id) => {
        const a = affectedById.get(id)
        const at = reachedAt(id)
        const state = id === rootId ? 'root' : !a ? 'safe' : at > hop ? 'pending' : at === hop ? 'fresh' : 'lit'
        return {
          id,
          type: 'svc',
          position: structure.pos.get(id),
          // Fixed size: React Flow then never hides nodes to re-measure them (that caused hover flicker).
          width: NODE_W,
          height: NODE_H,
          data: { comp: model.components.get(id), risk: a?.risk ?? null, relation: a?.relation, isRoot: id === rootId, state },
          draggable: false,
        }
      }),
    ]
  }, [structure, affectedById, rootId, hop]) // eslint-disable-line react-hooks/exhaustive-deps

  // Hover/selection highlighting is pure CSS keyed on node ids, so hovering never rebuilds nodes.
  const filterCss = useMemo(() => {
    if (!only) return ''
    const sel = [rootId, ...only].map((id) => `.react-flow__node[data-id="${id}"] .svc`).join(',')
    return `.graph-canvas .react-flow__node-svc .svc { opacity: 0.18; }\n${sel} { opacity: 1; }`
  }, [only, rootId])

  const focusCss = useMemo(() => {
    if (!focused) return ''
    const sel = (ids) => ids.map((id) => `.react-flow__node[data-id="${id}"] .svc`).join(',')
    const onPath = [...focusNodes].filter((id) => id !== focusId)
    return [
      `.graph-canvas .react-flow__node-svc .svc { opacity: 0.25; }`,
      `${sel([focusId, ...onPath])} { opacity: 1; }`,
      `${sel([focusId])} { box-shadow: 0 0 0 3px var(--accent), var(--shadow-md); }`,
      onPath.length ? `${sel(onPath)} { box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 50%, transparent); }` : '',
    ].join('\n')
  }, [focused, focusId, focusNodes])

  const edges = useMemo(() => structure.edges.map((e) => {
    const onFocus = focusEdges.has(e.id)
    const onPath = pathEdges.has(e.id)
    const tgtAt = reachedAt(e.target)
    const srcAt = reachedAt(e.source)
    const lit = onPath && tgtAt <= hop && srcAt <= hop
    const travelling = lit && tgtAt === hop
    const color = lit || onFocus ? RISK_VAR[e.dep.risk] : 'var(--edge-muted)'
    let opacity = view === 'full' ? 0 : 0.5
    if (lit) opacity = 0.9
    if (focused && !onFocus) opacity = Math.min(opacity, 0.12)
    if (only && !focused && !only.has(e.target)) opacity = Math.min(opacity, 0.08)
    const [sh, th] = sidesFor(structure.pos.get(e.source), structure.pos.get(e.target))
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: `s-${sh}`,
      targetHandle: `t-${th}`,
      type: view === 'full' ? 'simplebezier' : 'default',
      animated: onFocus || travelling,
      style: {
        stroke: color,
        strokeWidth: onFocus ? 3 : travelling ? 2.6 : lit ? 1.8 : 1,
        strokeDasharray: e.dep.risk === 'Uncertain' && !(onFocus || travelling) ? '5 4' : undefined,
        opacity,
        transition: 'opacity 300ms, stroke 300ms, stroke-width 300ms',
        filter: travelling || onFocus ? `drop-shadow(0 0 4px ${RISK_VAR[e.dep.risk]})` : undefined,
      },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      zIndex: onFocus ? 10 : lit ? 5 : 0,
    }
  }), [structure, focusEdges, pathEdges, focused, view, hop, only]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
    {(filterCss || focusCss) && <style>{filterCss + '\n' + focusCss}</style>}
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={(_, n) => n.type === 'svc' && onSelect(n.id)}
      onNodeMouseEnter={(_, n) => n.type === 'svc' && affectedById.has(n.id) && setHoverId(n.id)}
      onNodeMouseLeave={() => setHoverId(null)}
      onPaneClick={() => onSelect(null)}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      fitView
      fitViewOptions={{ padding: 0.08 }}
      minZoom={0.15}
      maxZoom={1.75}
    >
      <FitOnChange fitKey={`${result.change.component_id}|${result.change.change_type}|${view}`} />
      <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} color="var(--border-strong)" />
      <Controls showInteractive={false} position="bottom-left" />
      {view === 'impact' && <MiniMap
        pannable
        zoomable
        nodeColor={(n) => (n.type === 'lane' ? 'transparent' : n.data.isRoot ? 'var(--root)' : (n.data.state === 'lit' || n.data.state === 'fresh') ? RISK_VAR[n.data.risk] : 'var(--surface-3)')}
        maskColor="rgba(120,130,150,0.12)"
      />}
    </ReactFlow>
    </>
  )
}

function Playback({ ripple, maxDepth, hitByHop, total }) {
  const { hop, playing, play, pause, seek } = ripple
  const shown = Math.min(hop, maxDepth)
  const hitSoFar = hitByHop.slice(1, shown + 1).reduce((s, n) => s + n, 0)
  const done = hop >= maxDepth
  return (
    <div className="playback">
      <button
        type="button"
        className="play-btn"
        onClick={() => (playing ? pause() : play(done))}
        aria-label={playing ? 'Pause ripple' : done ? 'Replay ripple' : 'Play ripple'}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" /></svg>
        ) : done ? (
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor" /></svg>
        )}
        <span>{playing ? 'Pause' : done ? 'Replay' : 'Play ripple'}</span>
      </button>
      <div className="hops" role="group" aria-label="Jump to hop">
        {Array.from({ length: maxDepth + 1 }, (_, i) => (
          <button
            key={i}
            type="button"
            className={`hop ${i <= shown ? 'hop-on' : ''} ${i === shown ? 'hop-cur' : ''}`}
            onClick={() => seek(i)}
            aria-label={i === 0 ? 'Change only' : `Hop ${i}: ${hitByHop[i]} service(s)`}
            title={i === 0 ? 'The change' : `Hop ${i}: ${hitByHop[i]} service(s)`}
          >
            {i === 0 ? '⚡' : i}
          </button>
        ))}
      </div>
      <span className="playback-status" aria-live="polite">
        {shown === 0 ? 'Change applied' : `Hop ${shown} of ${maxDepth}`} <Info term="hop" /> · <strong>{hitSoFar}</strong>/{total} hit
      </span>
    </div>
  )
}

export function ImpactGraph(props) {
  const { result, view, onView, filter, onFilter } = props
  const maxDepth = result.summary.maxDepth
  const ripple = useRipple(maxDepth, `${result.change.component_id}|${result.change.change_type}|${result.change.urgency}`)
  const only = useMemo(() => filterIds(result, filter), [result, filter])
  const { play } = ripple
  // The demo tour asks the map to replay the ripple.
  useEffect(() => {
    const onTour = () => play(true)
    window.addEventListener('bib:replay', onTour)
    return () => window.removeEventListener('bib:replay', onTour)
  }, [play])
  const hitByHop = useMemo(() => {
    const arr = Array(maxDepth + 1).fill(0)
    for (const a of result.affected) arr[a.hops]++
    return arr
  }, [result, maxDepth])

  return (
    <section className="graph card" aria-label="Dependency graph">
      <div className="graph-head">
        <div className="graph-title">
          <h2 className="h2">Impact map</h2>
          <p className="muted small">Watch the change ripple from provider to consumer. Hover a service to trace its path; click to pin it.</p>
          {only && (
            <button type="button" className="filter-pill" onClick={() => onFilter(null)} aria-label="Clear filter">
              Showing {only.size} · {FILTERS[filter].label} <span aria-hidden="true">✕</span>
            </button>
          )}
        </div>
        <div className="seg seg-sm" role="group" aria-label="Graph view">
          <button type="button" aria-pressed={view === 'full'} className={`seg-btn ${view === 'full' ? 'seg-on' : ''}`} onClick={() => onView('full')}>
            All 60 by domain
          </button>
          <button type="button" aria-pressed={view === 'impact'} className={`seg-btn ${view === 'impact' ? 'seg-on' : ''}`} onClick={() => onView('impact')}>
            Impact tree
          </button>
          <button type="button" aria-pressed={view === '3d'} className={`seg-btn seg-3d ${view === '3d' ? 'seg-on' : ''}`} onClick={() => onView('3d')}>
            3D
          </button>
        </div>
      </div>
      {result.affected.length > 0 && <Playback ripple={ripple} maxDepth={maxDepth} hitByHop={hitByHop} total={result.affected.length} />}
      <div className={`graph-canvas graph-${view}`}>
        {view === '3d' ? (
          <Suspense fallback={<div className="graph3d graph3d-loading">Loading 3D view…</div>}>
            <ImpactGraph3D
              result={result}
              hop={result.affected.length ? ripple.hop : Infinity}
              selectedId={props.selectedId}
              onSelect={props.onSelect}
              only={only}
            />
          </Suspense>
        ) : result.affected.length === 0 && view === 'impact' ? (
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
            <GraphInner {...props} only={only} hop={result.affected.length ? ripple.hop : Infinity} />
          </ReactFlowProvider>
        )}
        {result.affected.length === 0 && view !== 'impact' && (
          <div className="graph-toast" role="status">✓ Nothing downstream breaks. No consumer uses {result.contractScope === 'ALL' ? 'any contract' : `the ${result.contractScope} contract`} of {result.root.component_id}.</div>
        )}
      </div>
      {view === '3d' ? (
        <div className="graph-legend" aria-label="Legend">
          <span className="legend-item"><span className="dot3 dot3-root" />Changed</span>
          <span className="legend-item"><span className="dot3 bg-high" />High</span>
          <span className="legend-item"><span className="dot3 bg-degraded" />{riskLabel('Degraded')}</span>
          <span className="legend-item"><span className="dot3 bg-uncertain" />{riskLabel('Uncertain')}</span>
          <span className="legend-item"><span className="dot3 dot3-idle" />Not affected</span>
          <span className="legend-item"><span className="dot3 dot3-path" />Selected path</span>
          <span className="legend-hint muted">Drag to orbit · scroll to zoom · click a service for details</span>
        </div>
      ) : (
        <div className="graph-legend" aria-label="Legend">
          <span className="legend-item"><span className="swatch swatch-root" />Changed</span>
          <span className="legend-item"><span className="swatch swatch-high" />High</span>
          <span className="legend-item"><span className="swatch swatch-degraded" />{riskLabel('Degraded')}</span>
          <span className="legend-item"><span className="swatch swatch-uncertain" />{riskLabel('Uncertain')} (dashed)</span>
          <span className="legend-item"><span className="swatch swatch-safe" />Not affected</span>
          <span className="legend-hint muted">Scroll to zoom · drag to pan</span>
        </div>
      )}
    </section>
  )
}

