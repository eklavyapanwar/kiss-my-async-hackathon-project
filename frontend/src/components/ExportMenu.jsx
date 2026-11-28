import { toMarkdown, download, reportName } from '../lib/report.js'
import { useAuth, can } from '../lib/auth.jsx'

// Exports are admin only; viewers see a small note instead.
export function ExportMenu({ result }) {
  const { user, record } = useAuth()
  if (!can(user, 'export')) return <div className="export export-locked" title="Exports are for admins">🔒 Export: admins only</div>
  const save = (ext, body, type) => { download(reportName(result, ext), body, type); record('export', reportName(result, ext)) }
  return (
    <div className="export" role="group" aria-label="Export this analysis">
      <button type="button" className="btn" onClick={() => save('md', toMarkdown(result), 'text/markdown')}>
        Report (.md)
      </button>
      <button type="button" className="btn" onClick={() => save('json', JSON.stringify(result, null, 2), 'application/json')}>
        JSON
      </button>
      <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
        Print
      </button>
    </div>
  )
}
