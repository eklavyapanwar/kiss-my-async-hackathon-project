// 3D force-directed impact map (three.js via react-force-graph-3d). Loaded lazily so the
// 2D views stay fast. Styled like a service map in an observability tool: matte nodes with a
// risk-coloured rim, thin edges, small labels on a dark pill, and one accent for the selected path.
import { useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph3D from 'react-force-graph-3d'
import SpriteText from 'three-spritetext'
import * as THREE from 'three'
import { model, components, DOMAINS } from '../lib/engine.js'
import { riskLabel } from '../lib/copy.js'

const RISK_HEX = { High: '#f0517f', Degraded: '#f2a93b', Uncertain: '#8f80f5' }
const ACCENT = '#38bdf8' // selected path
const ROOT_FILL = '#e8ecf4'
const IDLE_FILL = '#2a3349'
const IDLE_RIM = '#3b4560'
const BG = '#0f1424'
// Radii stay close so size hints at tier without dominating the picture.
const TIER_R = { 'Tier 0': 6, 'Tier 1': 5, 'Tier 2': 4.2 }

// Domain anchors on a ring, so each domain forms its own cluster.
const ANCHOR = Object.fromEntries(
  DOMAINS.map((d, i) => {
    const a = (i / DOMAINS.length) * Math.PI * 2
    return [d, { x: Math.cos(a) * 150, y: Math.sin(a) * 150, z: (i % 2 ? 1 : -1) * 40 }]
  }),
)

function clusterForce(strength = 0.08) {
  let nodes = []
  const force = (alpha) => {
    for (const n of nodes) {
      const a = ANCHOR[n.domain]
      if (!a) continue
      n.vx += (a.x - n.x) * strength * alpha
      n.vy += (a.y - n.y) * strength * alpha
      n.vz += (a.z - n.z) * strength * alpha
    }
  }
  force.initialize = (ns) => { nodes = ns }
  return force
}

// Shared geometry and materials, so re-rendering during the ripple allocates nothing new.
const SPHERE = new THREE.SphereGeometry(1, 24, 16)
const fills = new Map()
const rims = new Map()
const fillMat = (hex) => {
  if (!fills.has(hex)) fills.set(hex, new THREE.MeshLambertMaterial({ color: hex }))
  return fills.get(hex)
}
// The rim is a slightly larger back-facing shell: it reads as a clean outline from any angle.
const rimMat = (hex) => {
  if (!rims.has(hex)) rims.set(hex, new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide }))
  return rims.get(hex)
}

function makeLabel(text, color, strong) {
  const label = new SpriteText(text)
  label.color = color
  // Fixed on-screen size (like a map pin), so labels stay crisp and never balloon when zooming in.
  label.material.sizeAttenuation = false
  label.textHeight = strong ? 0.017 : 0.0145
  label.center.set(0.5, -0.35)
  label.fontFace = 'Inter, system-ui, sans-serif'
  label.fontWeight = strong ? '700' : '600'
  label.backgroundColor = 'rgba(15, 20, 36, 0.88)'
  label.borderColor = 'rgba(255, 255, 255, 0.14)'
  label.borderWidth = 0.0009
  label.borderRadius = 0.004
  label.padding = [0.0065, 0.0035] // padding and border use the same units as textHeight
  label.material.depthWrite = false
  label.renderOrder = 10
  return label
}

function useSize(ref) {
  const [size, setSize] = useState({ width: 800, height: 640 })
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width: Math.round(width), height: Math.round(height) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return size
}

export default function ImpactGraph3D({ result, hop, selectedId, onSelect, only }) {
  const wrapRef = useRef(null)
  const fgRef = useRef(null)
  const [hoverId, setHoverId] = useState(null)
  const selectedRef = useRef(selectedId) // the end-of-layout zoomToFit must not undo a focus
  useEffect(() => { selectedRef.current = selectedId }, [selectedId])
  const { width, height } = useSize(wrapRef)
  const rootId = result.root.component_id
  const affectedById = useMemo(() => new Map(result.affected.map((a) => [a.component_id, a])), [result])
  const reachedAt = (id) => (id === rootId ? 0 : affectedById.get(id)?.hops ?? Infinity)

  // Graph data is built once per change so the layout does not restart during the ripple.
  const data = useMemo(() => {
    const carried = new Set(result.affected.flatMap((a) => a.edges.map((e) => e.edge_id)))
    return {
      nodes: components.map((c) => ({ id: c.component_id, name: c.name, domain: c.domain, tier: c.criticality })),
      links: model.edges.map((e) => ({ id: e.edge_id, source: e.provider_id, target: e.consumer_id, risk: e.risk, carried: carried.has(e.edge_id) })),
    }
  }, [result])

  const focus = affectedById.get(selectedId)
  const focusEdges = useMemo(() => new Set(focus?.edges.map((e) => e.edge_id) ?? []), [focus])
  const focusNodes = useMemo(() => new Set(focus?.path ?? []), [focus])

  // Domain clustering and the opening camera, set up once.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return undefined
    fg.d3Force('cluster', clusterForce())
    fg.d3Force('charge')?.strength(-60)
    fg.d3Force('link')?.distance(28)
    fg.cameraPosition({ x: 0, y: 0, z: 300 })
    const fit = setTimeout(() => { if (!selectedRef.current) fg.zoomToFit(800, 20) }, 1600)
    return () => clearTimeout(fit)
  }, [])

  // Fly the camera to a selected service.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || !selectedId) return
    const node = data.nodes.find((n) => n.id === selectedId)
    if (!node || node.x === undefined) return
    const dist = 180
    const r = 1 + dist / Math.hypot(node.x, node.y, node.z || 1)
    fg.cameraPosition({ x: node.x * r, y: node.y * r, z: node.z * r }, node, 1200)
  }, [selectedId, data])

  const isLit = (id) => id === rootId || (affectedById.has(id) && reachedAt(id) <= hop && (!only || only.has(id)))

  const nodeObject = (n) => {
    const a = affectedById.get(n.id)
    const lit = isLit(n.id)
    const isRoot = n.id === rootId
    const r = isRoot ? 7 : TIER_R[n.tier] ?? 3.6
    const fill = isRoot ? ROOT_FILL : lit ? RISK_HEX[a.risk] : IDLE_FILL
    const rim = focusNodes.has(n.id) || n.id === selectedId ? ACCENT : isRoot ? '#0f1424' : lit ? '#0f1424' : IDLE_RIM

    const group = new THREE.Group()
    const ball = new THREE.Mesh(SPHERE, fillMat(fill))
    ball.scale.setScalar(r)
    const shell = new THREE.Mesh(SPHERE, rimMat(rim))
    shell.scale.setScalar(r + (rim === ACCENT ? 1.1 : 0.6))
    group.add(ball, shell)

    // Labels only where they help: the changed service, the selected path, Tier 0 hits, and hover.
    const showLabel = isRoot || focusNodes.has(n.id) || n.id === hoverId || (lit && n.tier === 'Tier 0' && !selectedId)
    if (showLabel) {
      const label = makeLabel(isRoot ? `⚡ ${n.name}` : n.name, isRoot ? '#ffffff' : '#dfe5ef', isRoot || n.id === selectedId)
      label.position.y = r
      group.add(label)
    }
    return group
  }

  const linkLit = (l) => {
    const t = typeof l.target === 'object' ? l.target.id : l.target
    const s = typeof l.source === 'object' ? l.source.id : l.source
    return l.carried && reachedAt(t) <= hop && reachedAt(s) <= hop && (!only || only.has(t))
  }

  const linkColor = (l) => {
    if (focusEdges.has(l.id)) return ACCENT
    if (linkLit(l)) return RISK_HEX[l.risk]
    return 'rgba(140, 155, 185, 0.16)'
  }

  return (
    <div ref={wrapRef} className="graph3d">
      <ForceGraph3D
        ref={fgRef}
        width={width}
        height={height}
        graphData={data}
        backgroundColor={BG}
        showNavInfo={false}
        enableNodeDrag={false}
        warmupTicks={60}
        cooldownTicks={120}
        onEngineStop={() => { if (!selectedRef.current) fgRef.current?.zoomToFit(600, 20) }}
        nodeLabel={(n) => {
          const a = affectedById.get(n.id)
          return `<div class="g3-tip"><b>${n.id} · ${n.name}</b><br/>${n.domain} · ${n.tier}${a ? `<br/><span style="color:${RISK_HEX[a.risk]}">${riskLabel(a.risk)} · ${a.relation} · hop ${a.hops}</span>` : n.id === rootId ? '<br/>Changed service' : '<br/>Not affected'}</div>`
        }}
        nodeThreeObject={nodeObject}
        onNodeHover={(n) => setHoverId(n && isLit(n.id) ? n.id : null)}
        linkColor={linkColor}
        linkOpacity={0.85}
        linkWidth={(l) => (focusEdges.has(l.id) ? 1.1 : 0)}
        linkCurvature={0.12}
        linkDirectionalArrowLength={(l) => (linkLit(l) ? 2.6 : 0)}
        linkDirectionalArrowRelPos={0.88}
        linkDirectionalArrowColor={linkColor}
        linkDirectionalParticles={(l) => (linkLit(l) ? (focusEdges.has(l.id) ? 3 : 1) : 0)}
        linkDirectionalParticleWidth={(l) => (focusEdges.has(l.id) ? 1.8 : 1.2)}
        linkDirectionalParticleSpeed={0.008}
        linkDirectionalParticleColor={linkColor}
        onNodeClick={(n) => onSelect(n.id === rootId ? null : n.id)}
        onBackgroundClick={() => onSelect(null)}
      />
    </div>
  )
}
