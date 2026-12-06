# Void Dub

A Stremio / Nuvio addon that puts **English dubs first** on foreign-language movies and shows. The original-language streams stay right underneath, so you can pick either.

Example (Exit 8, Japanese original):

```
🇬🇧 English Dub        <- English-dubbed streams first
🎧 English + Japanese  <- dual audio
🎞️ Original · Japanese <- everything else, in your addon's own order
```

English-language titles are passed through untouched.

## How it works

Addons can't reorder other addons' results, so Void Dub wraps them:

1. You give it the manifest links of your existing stream addons.
2. When you open a title, it asks all of them for streams (in parallel) and merges them.
3. It looks up the title's original language on TMDB.
4. If the title is not English, it reads each stream's name / description / filename / flags, works out the audio (English dub, dual audio, original, other-language dub) and sorts. Subtitle tags like `ENG SUBS` are ignored, so they are never mistaken for a dub.
5. Within each group your addon's own order is kept (so your best quality stays on top).

It doesn't find any content itself. It only reorders what your addons return, and it can only spot a dub if the release name or the addon's language flags say so.

## Run it locally

```
npm start
```

Set a free TMDB key first (themoviedb.org, Settings, API) so it knows each title's original language:

```
# Windows PowerShell
$env:TMDB_API_KEY="your_key"; npm start
```

Open http://localhost:7000/configure, paste your stream addon manifest links, copy the install link.
For a phone or TV on the same Wi-Fi, use your PC's LAN IP instead of localhost.

## Deploy on Vercel (easiest for TV / phone)

1. Push this folder to a GitHub repo and import it in Vercel (no build settings needed).
2. Add an environment variable `TMDB_API_KEY`.
3. Open `https://your-project.vercel.app/configure`, paste your addon links, copy the install link.

## Install in Nuvio

Settings, Addons, Add Addon, paste the install link, Install.
Then **remove your original stream addons** from Nuvio (Void Dub already includes them), otherwise you'll see their streams twice. Void Dub gets its own tab in the stream list.

## Options (config page)

- **Hide original-language streams when an English dub exists**: only dubs / dual audio show, but if no dub exists you still get the originals.
- **Keep other-language dubs**: French / German / etc. dubs sit at the very bottom instead of being hidden.

## Env vars

| Var | Default | What |
| --- | --- | --- |
| `TMDB_API_KEY` | none | TMDB v3 key or v4 read token |
| `PORT` | 7000 | local runner port |
| `UPSTREAM_TIMEOUT_MS` | 7000 | per-addon timeout |
| `ALLOW_PRIVATE_UPSTREAMS` | `1` locally, off on Vercel | allow localhost / LAN addon URLs |

Without a TMDB key it still works, but it can't tell English films from foreign ones, so it labels by tags only and won't call anything a "dub".

## Tests

```
npm test
```

Runs the language classifier on real-looking release names and an end-to-end check against fake addons.
