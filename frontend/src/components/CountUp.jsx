import { useEffect, useState } from 'react'

/** Animates a number from 0 to `value` (keeps decimals of the target). */
export function CountUp({ value, duration = 700, suffix = '' }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(value)
      return undefined
    }
    let raf
    const start = performance.now()
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 3
      setShown(value * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])
  const decimals = Number.isInteger(value) ? 0 : 1
  return <>{shown.toFixed(decimals)}{suffix}</>
}
