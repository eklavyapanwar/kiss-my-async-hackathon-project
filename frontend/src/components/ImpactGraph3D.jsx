// 3D force-directed impact map (three.js via react-force-graph-3d). Loaded lazily so the
// 2D views stay fast. Services cluster by domain; impacted ones glow in their risk color and
// particles flow along the edges that carry the change, in ripple order.
import { useEffect, useMemo, useRef, useState } from 'react'
import ForceGraph3D from 'react-force-graph-3d'
import SpriteText from 'three-spritetext'
import * as THREE from 'three'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { model, components, DOMAINS } from '../lib/engine.js'

const RISK_HEX = { High: '#ff4d8d', Degraded: '#ffab2e', Uncertain: '#9d8cff' }
const ROOT_HEX = '#ffffff'
const IDLE_HEX = '#3a4a66'
const TIER_SIZE = { 'Tier 0': 9, 'Tier 1': 6, 'Tier 2': 4 }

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

export default function ImpactGraph3D({ result, hop, selectedId, onSelect, theme }) {
  const wrapRef = useRef(null)
  const fgRef = useRef(null)
  const { width, height } = useSize(wrapRef)
  const rootId = result.root.component_id
  const affectedById = useMemo(() => new Map(result.affected.map((a) => [a.component_id, a])), [result])
  const reachedAt = (id) => (id === rootId ? 0 : affectedById.get(id)?.hops ?? Infinity)

  // Graph data is built once per change so the layout does not restart during the ripple.
  const data = useMemo(() => {
    const carried = new Set(result.affected.flatMap((a) => a.edges.map((e) => e.edge_id)))
    return {
      nodes: components.map((c) => ({ id: c.component_id, name: c.name, domain: c.domain, tier: c.criticality })),
      links: model.edges.map((e) => ({ id: e.edge_id, source: e.provider_id, target: e.consumer_id, risk: e.risk, carried: carried.has(e.edge_id), contract: e.contract_type })),
    }
  }, [result])

  const focus = affectedById.get(selectedId)
  const focusEdges = useMemo(() => new Set(focus?.edges.map((e) => e.edge_id) ?? []), [focus])

  // Domain clustering, bloom glow and a gentle auto-rotate, set up once.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return undefined
    fg.d3Force('cluster', clusterForce())
    fg.d3Force('charge')?.strength(-60)
    fg.d3Force('link')?.distance(28)
    const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.9, 0.5, 0.3)
    const output = new OutputPass() // keeps colours (and the dark background) correct after bloom
    fg.postProcessingComposer().addPass(bloom)
    fg.postProcessingComposer().addPass(output)
    // Start close enough that the clusters fill the frame; zoomToFit refines it once the layout settles.
    fg.cameraPosition({ x: 0, y: 0, z: 300 })
    const fit = setTimeout(() => fg.zoomToFit(800, 8), 1600)
    const controls = fg.controls()
    if (controls) {
      controls.autoRotate = true
      controls.autoRotateSpeed = 0.6
    }
    return () => {
      clearTimeout(fit)
      fg.postProcessingComposer().removePass(output)
      fg.postProcessingComposer().removePass(bloom)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Stop rotating once someone interacts.
  useEffect(() => {
    const controls = fgRef.current?.controls()
    if (controls && selectedId) controls.autoRotate = false
  }, [selectedId])

  // Fly the camera to a selected service.
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || !selectedId) return
    const node = data.nodes.find((n) => n.id === selectedId)
    if (!node || node.x === undefined) return
    const dist = 230
    const r = 1 + dist / Math.hypot(node.x, node.y, node.z || 1)
    fg.cameraPosition({ x: node.x * r, y: node.y * r, z: node.z * r }, node, 1200)
  }, [selectedId, data])

  const nodeColor = (n) => {
    if (n.id === rootId) return ROOT_HEX
    const a = affectedById.get(n.id)
    if (!a || reachedAt(n.id) > hop) return IDLE_HEX
    return RISK_HEX[a.risk]
  }

  const nodeObject = (n) => {
    const a = affectedById.get(n.id)
    const lit = n.id === rootId || (a && reachedAt(n.id) <= hop)
    if (!lit) return null
    const label = new SpriteText(n.id === rootId ? `⚡ ${n.name}` : n.name)
    label.color = n.id === rootId ? '#ffffff' : RISK_HEX[a.risk]
    label.textHeight = n.id === rootId ? 8 : 5.5
    label.fontWeight = '600'
    label.position.y = (TIER_SIZE[n.tier] ?? 5) + 6
    label.material.depthWrite = false
    return label
  }

  const linkLit = (l) => {
    const t = typeof l.target === 'object' ? l.target.id : l.target
    const s = typeof l.source === 'object' ? l.source.id : l.source
    return l.carried && reachedAt(t) <= hop && reachedAt(s) <= hop
  }

  // The bloom composer re-encodes to sRGB, so pass the background in linear space to keep it deep navy.
  const bg = useMemo(() => `#${new THREE.Color(theme === 'dark' ? '#0b0f17' : '#0f1424').convertSRGBToLinear().getHexString()}`, [theme])

  return (
    <div ref={wrapRef} className="graph3d">
      <ForceGraph3D
        ref={fgRef}
        width={width}
        height={height}
        graphData={data}
        backgroundColor={bg}
        showNavInfo={false}
        enableNodeDrag={false}
        warmupTicks={60}
        cooldownTicks={120}
        onEngineStop={() => fgRef.current?.zoomToFit(600, 8)}
        nodeLabel={(n) => {
          const a = affectedById.get(n.id)
          return `<div class="g3-tip"><b>${n.id} · ${n.name}</b><br/>${n.domain} · ${n.tier}${a ? `<br/><span style="color:${RISK_HEX[a.risk]}">${a.risk} · ${a.relation} · hop ${a.hops}</span>` : n.id === rootId ? '<br/>Changed service' : '<br/>Not affected'}</div>`
        }}
        nodeVal={(n) => TIER_SIZE[n.tier] ?? 5}
        nodeColor={nodeColor}
        nodeOpacity={0.95}
        nodeResolution={16}
        nodeThreeObject={nodeObject}
        nodeThreeObjectExtend
        linkColor={(l) => (focusEdges.has(l.id) ? '#ffffff' : linkLit(l) ? RISK_HEX[l.risk] : '#2a3448')}
        linkOpacity={0.55}
        linkWidth={(l) => (focusEdges.has(l.id) ? 2.4 : linkLit(l) ? 1.2 : 0)}
        linkCurvature={0.18}
        linkDirectionalArrowLength={(l) => (linkLit(l) ? 3.5 : 0)}
        linkDirectionalArrowRelPos={0.92}
        linkDirectionalArrowColor={(l) => RISK_HEX[l.risk]}
        linkDirectionalParticles={(l) => (linkLit(l) ? (focusEdges.has(l.id) ? 6 : 3) : 0)}
        linkDirectionalParticleWidth={(l) => (focusEdges.has(l.id) ? 3 : 2)}
        linkDirectionalParticleSpeed={0.012}
        linkDirectionalParticleColor={(l) => RISK_HEX[l.risk]}
        onNodeClick={(n) => onSelect(n.id === rootId ? null : n.id)}
        onBackgroundClick={() => onSelect(null)}
      />
      <div className="graph3d-hint">Drag to orbit · scroll to zoom · click a glowing service</div>
    </div>
  )
}
