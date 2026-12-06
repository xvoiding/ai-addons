# AI Addons (Nuvio)

The hub site for the Nuvio addons: Void Home, Void Turbo, Void Dub and Void X-Ray.
A static page plus the addons that are hosted from it.

Unofficial fan project. Not affiliated with Nuvio.

## What's in here

```
index.html                 the hub page
vercel.json                clean URLs, security headers, and the /void-dub rewrites
addons/<name>/             source for each addon (its own README and tests)
api/<name>/                the Vercel entry points that mount an addon on this site
```

Right now Void Dub is hosted from here:

- Setup page: `/void-dub/configure`
- Manifest (before setup): `/void-dub/manifest.json`
- After setup the page gives you a personal install link: `/void-dub/<your config>/manifest.json`

The other three cards show a disabled "Link coming soon" button until their code is added.

## Add another addon

1. Put its source in `addons/<name>/`.
2. Add `api/<name>/index.js` and `api/<name>/[...path].js` that export the addon's handler. For Void Dub both files are one line:
   `module.exports = require('../../addons/void-dub/src/handler').createHandler('/void-dub');`
3. Add two rewrites to `vercel.json`, the same shape as the `/void-dub` ones.
4. In `index.html`, set its path in the `LINKS` block near the bottom, for example `'void-turbo': 'void-turbo/configure'`.

A card with an empty link shows a disabled button. A card with a link turns into a blue button.

## Deploy on Vercel

Any of these works:

- Import this repo at vercel.com/new. Framework preset: Other. No build command, no output directory.
- Or from this folder: `npx vercel --prod`

Optional: set `TMDB_API_KEY` in the project's environment variables so Void Dub works without each user adding their own free TMDB key.

## Privacy note

Void Dub fetches streams from the addon links people paste into it. Those links are part of the install link, so they reach this site's server and can appear in Vercel's request logs. Nothing is stored in a database. Anyone who wants to avoid that can run their own copy from `addons/void-dub`.

## Preview locally

Open `index.html` in a browser for the page alone. To run Void Dub too: `cd addons/void-dub && node server.js`, then open http://localhost:7000/configure
