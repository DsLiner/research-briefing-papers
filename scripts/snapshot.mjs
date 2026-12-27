// A portable snapshot uses the same markup, routes and language selector as the live reader.
// Escape HTML delimiters before inserting JSON into the raw text of a script element.
export function snapshotHTML(html, endpoints) {
  const payload = JSON.stringify(endpoints).replaceAll('<', '\\u003c');
  const embedded = '<script id="briefing-snapshot" type="application/json">' + payload + '</script>';
  if (!html.includes('<body>') || !html.includes("getElementById('briefing-snapshot')")) {
    throw new Error('Unsupported reader');
  }
  return html
    .replace('<body>', () => '<body>\n' + embedded)
    .replace('<head>', '<head>\n<meta name="robots" content="noindex">')
    .replaceAll('/archive-files/', './archive-files/');
}
