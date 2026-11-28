import { toMarkdown, download, reportName } from '../lib/report.js'

export function ExportMenu({ result }) {
  return (
    <div className="export" role="group" aria-label="Export this analysis">
      <button type="button" className="btn" onClick={() => download(reportName(result, 'md'), toMarkdown(result), 'text/markdown')}>
        Report (.md)
      </button>
      <button type="button" className="btn" onClick={() => download(reportName(result, 'json'), JSON.stringify(result, null, 2), 'application/json')}>
        JSON
      </button>
      <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
        Print
      </button>
    </div>
  )
}
