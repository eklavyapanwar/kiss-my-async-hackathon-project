import { GLOSSARY } from '../lib/copy.js'

/** A small ⓘ that explains a term on hover, focus or tap. */
export function Info({ term, text }) {
  const body = text ?? GLOSSARY[term]
  if (!body) return null
  return (
    <span className="info" tabIndex={0} role="note" aria-label={body} onClick={(e) => e.stopPropagation()}>
      <span aria-hidden="true">i</span>
      <span className="info-pop" aria-hidden="true">{body}</span>
    </span>
  )
}
