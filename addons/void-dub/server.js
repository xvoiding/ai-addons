'use strict';

const http = require('node:http');

// Local runner: allow localhost / LAN upstream addons (the Vercel entry keeps that blocked).
if (process.env.ALLOW_PRIVATE_UPSTREAMS === undefined) process.env.ALLOW_PRIVATE_UPSTREAMS = '1';

const handler = require('./src/handler');
const port = Number(process.env.PORT) || 7000;

http.createServer(handler).listen(port, () => {
  console.log('Void Dub running');
  console.log('  Configure:  http://localhost:' + port + '/configure');
  if (!process.env.TMDB_API_KEY) {
    console.log('  Heads up:   set TMDB_API_KEY (free) so it knows each movie\'s original language');
  }
});
