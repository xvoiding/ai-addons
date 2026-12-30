const { createHandler } = require('../addons/joyride/handler');
const handle = createHandler('/joyride');

// Same rewrite shape as api/void-dub.js: the real path arrives in ?p=.
module.exports = (req, res) => {
  const p = new URL(req.url, 'http://x').searchParams.get('p');
  if (p !== null) req.url = '/joyride' + (p ? '/' + p.replace(/^\/+/, '') : '');
  return handle(req, res);
};
