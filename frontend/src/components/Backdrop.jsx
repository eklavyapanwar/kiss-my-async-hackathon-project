// Animated page background: a few large, softly blurred colour fields drifting slowly (an aurora),
// over a faint grid that pans. Pink in dark mode, light blue in light mode. CSS transforms only.
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <span className="aurora aurora-1" />
      <span className="aurora aurora-2" />
      <span className="aurora aurora-3" />
      <span className="backdrop-grid" />
    </div>
  )
}
