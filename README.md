# AI Addons (Nuvio)

A hub site for the Nuvio addons: Void Home, Void Turbo, Void Dub and Void X-Ray.
One static page, no build step, no dependencies.

Unofficial fan project. Not affiliated with Nuvio.

## What's in here

```
index.html          the hub page
vercel.json         clean URLs and basic security headers
addons/<name>/      source for each addon (its own README explains setup)
downloads/<name>.zip  the zip the site serves from each card's Download button
```

Right now `addons/void-dub` and `downloads/void-dub.zip` exist. The other three cards show a disabled "Zip coming soon" button until their zips are added.

## Add an addon's zip

1. Put the source in `addons/<name>/` (for example `addons/void-turbo`).
2. Build the zip from inside `addons/`, so it unzips to one folder:
   `cd addons && zip -r ../downloads/<name>.zip <name> -x "*/node_modules/*"`
3. In `index.html`, find the `FILES` block near the bottom and set the path:

```js
var FILES = {
  'void-home': '',
  'void-turbo': '',
  'void-dub': 'downloads/void-dub.zip',
  'void-xray': ''
};
```

A card with an empty path shows a disabled "Zip coming soon" button. A card with a path turns into a blue "Download zip" button that downloads straight from the site.

## Deploy the hub on Vercel

Any of these works:

- Import this repo at vercel.com/new. Framework preset: Other. No build command, no output directory.
- Or from this folder: `npx vercel --prod`
- Or unzip and drop the folder on vercel.com/drop

Each addon is deployed separately by whoever uses it. See that addon's README.

## Add a fifth addon

Copy one `<article class="card reveal" data-addon="...">` block, give it a new `data-addon` id, then add that id to `FILES` in the script.
Pick the artwork colors with `--c1` and `--c2` on its `.art` element.

## Preview locally

Open `index.html` in a browser, or run `npx serve`.
