const { createHandler } = require('../addons/joyride/handler');
const handle = createHandler('/joyride');

// Same rewrite shape as api/void-dub.js: the real path arrives in ?p=.
module.exports = (req, res) => {
  const query = new URL(req.url, 'http://x').searchParams;
  let p = query.get('p');
  if (p !== null) {
    // "genre=X&skip=100.json" is one path segment, but its "&" can split it off into its own query value.
    if (query.has('skip') && !p.endsWith('.json')) p += '&skip=' + query.get('skip');
    req.url = '/joyride' + (p ? '/' + p.replace(/^\/+/, '') : '');
  }
  return handle(req, res);
};
