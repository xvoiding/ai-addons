# AI Addons (Nuvio)

A hub site for the Nuvio addons: Void Home, Void Turbo, Void Dub and Void X-Ray.
One static page, no build step, no dependencies.

Unofficial fan project. Not affiliated with Nuvio.

## Put the real links in

Open `index.html`, scroll to the bottom and fill in the `LINKS` block with each addon's setup page:

```js
var LINKS = {
  'void-home': 'https://...',
  'void-turbo': 'https://...',
  'void-dub': 'https://.../configure',
  'void-xray': 'https://...'
};
```

A card with an empty link shows a disabled "Link coming soon" button. A card with a link turns into a blue button.

## Deploy on Vercel

Any of these works:

- Import this repo at vercel.com/new. Framework preset: Other. No build command, no output directory.
- Or from this folder: `npx vercel --prod`
- Or unzip and drag the folder onto vercel.com/new

## Add a fifth addon

Copy one `<article class="card reveal" data-addon="...">` block, give it a new `data-addon` id, then add that id to `LINKS` and `LABELS` in the script.
Pick the artwork colors with `--c1` and `--c2` on its `.art` element.

## Preview locally

Open `index.html` in a browser, or run `npx serve`.
