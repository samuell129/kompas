// Puts a Content-Security-Policy into the exported page: a second wall, should a script ever get into
// Kompas. Only the app's own script files run; styles, pictures and requests stay as they are, because
// OneDrive answers from many addresses. Only in the build: the dev server needs scripts this refuses.
const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' data: blob: https:",
  "worker-src 'self' blob:",
  "frame-src 'self' blob: https:", // a PDF, YouTube, Microsoft's sign-in renewal
  "object-src 'self' blob:",
  "base-uri 'self'",
  "form-action 'self' https://login.microsoftonline.com https://login.live.com",
].join('; ');

function withPolicy(html) {
  if (html.includes('Content-Security-Policy')) return html;
  if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(html)) throw new Error('The page has an inline script: the policy would stop it.');
  const at = /<meta charset="utf-8" ?\/?>/i.exec(html);
  if (!at) throw new Error('No <meta charset> in the page.');
  const end = at.index + at[0].length;
  return `${html.slice(0, end)}\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />${html.slice(end)}`;
}

module.exports = { POLICY, withPolicy };
