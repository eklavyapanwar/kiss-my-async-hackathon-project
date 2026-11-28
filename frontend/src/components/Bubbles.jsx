// Soft bubbles drifting up behind the page: pink in dark mode, light blue in light mode.
// Pure CSS transforms (cheap on the GPU), fixed positions so nothing re-renders.
const BUBBLES = [
  [4, 46, 26, 0], [11, 90, 34, -9], [19, 28, 22, -16], [27, 64, 30, -4], [36, 120, 40, -22],
  [44, 38, 24, -12], [52, 76, 32, -2], [61, 30, 21, -18], [69, 104, 38, -7], [77, 52, 27, -25],
  [85, 84, 33, -14], [93, 36, 23, -5], [8, 140, 44, -30], [57, 150, 46, -36], [88, 130, 42, -20],
]

export function Bubbles() {
  return (
    <div className="bubbles" aria-hidden="true">
      {BUBBLES.map(([left, size, dur, delay], i) => (
        <span
          key={i}
          className="bubble"
          style={{ left: `${left}%`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `${delay}s` }}
        />
      ))}
    </div>
  )
}
