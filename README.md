# AI Addons (Nuvio)

The hub site for the Nuvio addons: Void Home, Void Turbo, Void Dub and Void X-Ray.
A static page plus the addons that are hosted from it.

Unofficial fan project. Not affiliated with Nuvio.

## What's in here

```
index.html                 the hub page
vercel.json                clean URLs, security headers, and the /void-dub rewrites
addons/<name>/             source for each addon (its own README and tests)
api/<name>.js              the Vercel function that mounts an addon on this site
```

Right now Void Dub is hosted from here:

- Setup page: `/void-dub/configure`
- Manifest (before setup): `/void-dub/manifest.json`
- After setup the page gives you a personal install link: `/void-dub/<your config>/manifest.json`

The other three cards show a disabled "Link coming soon" button until their code is added.

## Joyride

A catalog addon that lays out the Nuvio home screen: a numbered Top 10, a holiday row that follows the date,
and curated rows. Source is in `addons/joyride/`.

- Page: `/joyride`
- Manifest: `/joyride/manifest.json`
- Theme and genre tiles (Nuvio collections import): `/joyride/collections.json`
- Test: `node addons/joyride/test/run.js`

## Add another addon

1. Put its source in `addons/<name>/`.
2. Copy `api/void-dub.js` to `api/<name>.js` and change the handler path and mount path (`/<name>`).
3. Add two rewrites to `vercel.json`, the same shape as the `/void-dub` ones. The second one passes the whole path in `?p=`, because Vercel's file-system catch-all (`[...path].js`) only matches one path segment, so a link like `/void-dub/<config>/manifest.json` would 404 without it.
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
