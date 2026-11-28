import { useCallback, useEffect, useState } from 'react'

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Drives the hop-by-hop "ripple" playback: hop 0 is the change itself,
 * hop N lights up every service first reached N dependency hops away.
 * Auto-plays whenever `key` (the change) changes.
 */
export function useRipple(maxDepth, key, stepMs = 900) {
  const [state, setState] = useState(() => ({ key, hop: reducedMotion() ? maxDepth : 0, playing: !reducedMotion() }))

  // Restart when the change changes (state reset during render, no effect needed).
  if (state.key !== key) {
    setState({ key, hop: reducedMotion() ? maxDepth : 0, playing: !reducedMotion() })
  }

  const { hop, playing } = state
  useEffect(() => {
    if (!playing) return undefined
    const t = setTimeout(() => {
      setState((s) => (s.hop >= maxDepth ? { ...s, playing: false } : { ...s, hop: s.hop + 1, playing: s.hop + 1 < maxDepth }))
    }, hop === 0 ? 650 : stepMs)
    return () => clearTimeout(t)
  }, [playing, hop, maxDepth, stepMs])

  const play = useCallback((restart = false) => setState((s) => ({ ...s, hop: restart ? 0 : s.hop, playing: true })), [])
  const pause = useCallback(() => setState((s) => ({ ...s, playing: false })), [])
  const seek = useCallback((h) => setState((s) => ({ ...s, hop: h, playing: false })), [])

  return { hop, playing, play, pause, seek }
}
