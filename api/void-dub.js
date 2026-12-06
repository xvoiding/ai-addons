const { createHandler } = require('../addons/void-dub/src/handler');
const handle = createHandler('/void-dub');

// vercel.json rewrites /void-dub/<anything>/<here> to /api/void-dub?p=<anything>/<here>.
// Vercel's file-system catch-all only matches one path segment, so the real path travels in the query.
module.exports = (req, res) => {
  const p = new URL(req.url, 'http://x').searchParams.get('p');
  if (p !== null) req.url = '/void-dub' + (p ? '/' + p.replace(/^\/+/, '') : '');
  return handle(req, res);
};
