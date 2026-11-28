import { useCallback, useEffect, useLayoutEffect, useState } from 'react'

// A four-step guided walkthrough for judges and first-time users.
const STEPS = [
  {
    target: '.picker-row',
    title: 'Pick a change',
    body: 'Choose a service and what changes about it, or press "Simulate a breaking change" for a dramatic one.',
  },
  {
    target: '.graph',
    title: 'Watch the ripple',
    body: 'The change spreads hop by hop from the changed service to everything that depends on it. Pink breaks, orange slows down, purple is not sure.',
    event: 'bib:replay',
  },
  {
    target: '.graph',
    title: 'Click a service',
    body: 'We picked the service to start with. Its path back to the change is highlighted. Click any other service to compare.',
    event: 'bib:select-first',
  },
  {
    target: '.panel',
    title: 'Read the fix',
    body: 'The side panel says why it is affected, how sure we are, and what to do about it.',
  },
]

function useRect(selector, step) {
  const [rect, setRect] = useState(null)
  const measure = useCallback(() => {
    const el = document.querySelector(selector)
    setRect(el ? el.getBoundingClientRect() : null)
  }, [selector])
  useLayoutEffect(() => {
    const el = document.querySelector(selector)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = setTimeout(measure, 450)
    measure()
    return () => clearTimeout(t)
  }, [selector, step, measure])
  useEffect(() => {
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
    }
  }, [measure])
  return rect
}

export function Tour({ onClose }) {
  const [i, setI] = useState(0)
  const step = STEPS[i]
  const rect = useRect(step.target, i)

  useEffect(() => {
    if (step.event) window.dispatchEvent(new Event(step.event))
  }, [step])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, STEPS.length - 1))
      if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const last = i === STEPS.length - 1
  const pad = 8
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={`Demo tour, step ${i + 1} of ${STEPS.length}`}>
      {rect && (
        <div
          className="tour-spot"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
        />
      )}
      <div className="tour-card">
        <div className="tour-steps" aria-hidden="true">
          {STEPS.map((s, n) => <span key={s.title} className={n <= i ? 'on' : ''} />)}
        </div>
        <span className="tour-count">Step {i + 1} of {STEPS.length}</span>
        <h3 className="tour-title">{step.title}</h3>
        <p className="tour-body">{step.body}</p>
        <div className="tour-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Skip tour</button>
          <span className="spacer" />
          {i > 0 && <button type="button" className="btn" onClick={() => setI(i - 1)}>Back</button>}
          <button type="button" className="btn btn-primary" onClick={() => (last ? onClose() : setI(i + 1))} autoFocus>
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
