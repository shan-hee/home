English | [简体中文](../README.md)

# Homepage

A personal navigation homepage built with React and Cloudflare, including links, weather, Hitokoto, music, wallpapers, and an owner dashboard.

![home](../screenshots/image.png)

[Live demo](https://ajjj.de/)

## Features

- Responsive homepage with site and social-link management
- Time, weather, Hitokoto, and time-progress views
- Music search, playlist playback, lyrics, and media shortcuts
- Bing, Wallhaven, and custom R2 wallpapers with scheduled rotation
- Owner dashboard, device management, and audit history
- PWA offline startup and offline owner-draft synchronization

## Stack

- React, TypeScript, Vite, Zustand
- Cloudflare Pages Functions, D1, R2
- IndexedDB, Workbox PWA
- IconPark, Iconify

## Deploy to Cloudflare

You need a GitHub account and a Cloudflare account with Pages, D1, and R2 enabled. Cloudflare Pages is the only supported deployment target.

### 1. Prepare the repository and Cloudflare resources

1. Fork this repository to your GitHub account.
2. Create a D1 database named `home` in the Cloudflare dashboard and note its Database ID.
3. Create an R2 bucket named `home-assets`.

### 2. Create the Pages project

Open Workers & Pages in the Cloudflare dashboard, create an application, and connect the forked GitHub repository:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `pnpm build` |
| Build output directory | `dist` |
| Root directory | Leave empty |

### 3. Add bindings and secrets

Add the following bindings in the Pages project settings:

| Type | Variable name | Value |
| --- | --- | --- |
| D1 database | `DB` | Select the D1 database |
| R2 bucket | `ASSET_BUCKET` | Select the R2 bucket |
| Secret | `OWNER_PASSWORD` | Owner password with at least 8 characters |
| Secret | `IP_HASH_SECRET` | Random string with at least 32 characters (used for login rate limiting and music resolve token signing) |
| Secret | `CHKSZ_API_KEY` | ChKSz NetEase Music API key |

Use the Secret type for `OWNER_PASSWORD`, `IP_HASH_SECRET`, and `CHKSZ_API_KEY`, and never add a `VITE_` prefix. Sign in to [ChKSz API](https://api.chksz.com/) to get `CHKSZ_API_KEY`. Add `SESSION_TTL_DAYS` (default `30`, range `1–90`), `QWEATHER_API_KEY`, `QWEATHER_API_HOST` (per-account QWeather API host), and `WALLHAVEN_API_KEY` only when needed.

### 4. Initialize the site once

Install Node.js 24+ and pnpm 11+, open the repository directory, copy the remote D1 config template, and fill in your D1 Database ID:

```bash
pnpm install --frozen-lockfile
cp wrangler.remote.example.jsonc wrangler.remote.jsonc
# Edit wrangler.remote.jsonc and replace REPLACE_WITH_YOUR_D1_DATABASE_ID with your actual D1 Database ID
pnpm exec wrangler login
pnpm db:migrate:remote
pnpm db:seed:generate
pnpm db:seed:remote
```

Run these initialization commands only once on a brand-new database (for future schema updates, only run `pnpm db:migrate:remote`). Refresh the site afterward, sign in with `OWNER_PASSWORD`, and customize the site from the owner dashboard.

Never commit real passwords, tokens, `.dev.vars`, `wrangler.remote.jsonc`, or `.site-content.seed.json`.

## Local maintenance

```bash
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars
pnpm db:migrate:local
pnpm db:seed:generate
pnpm db:seed:local
pnpm dev:cf
```

Set the local `OWNER_PASSWORD`, `IP_HASH_SECRET`, and `CHKSZ_API_KEY` in `.dev.vars`, then open `http://localhost:3000`. Use `pnpm dev:web` when only working on frontend pages.

`wrangler.local.jsonc` is used only for local D1 and R2 resources, and `wrangler.remote.jsonc` is used only when running remote D1 migrations/seeds from your local CLI. Neither is used by the production Cloudflare Pages deployment.

Initial content comes from `scripts/site-content.seed.example.json`. After deployment, profile data, default behavior, music, wallpapers, and Hitokoto can be managed from the owner dashboard. The repository address is used by the About page to check for updates.

## Data and offline behavior

- D1 stores site configuration, devices, sessions, and audit records.
- R2 stores server-validated custom wallpapers and site icons; wallpapers are limited to 50MB and site icons to 512KB, with scripts, style blocks, SMIL animations, and external resource references rejected in SVG icons.
- Favicons selected by the owner are deduplicated by content hash in R2, so public pages no longer depend on live third-party favicon requests.
- IndexedDB stores owner drafts and queued mutations, which re-verify the owner session and submit automatically after connectivity returns.
- The PWA caches the application shell, local fonts, recent configuration, and limited sets of wallpapers and site icons. Uncached music is not guaranteed to play offline.

## External services

- [nuoxian's Music API](https://docs.nxvav.cn/doc/music.html)
- [ChKSz NetEase Music API](https://api.chksz.com/docs/163_music.html)
- [NetEase Cloud Music public playlists & word-synced lyrics](https://music.163.com/)
- [nuoxian's Bing Wallpaper API](https://docs.nxvav.cn/doc/bing.html)
- [Wallhaven API](https://wallhaven.cc/help/api)
- [Open-Meteo](https://open-meteo.com/), [MET Norway](https://api.met.no/), and optional [QWeather Alerts API](https://dev.qweather.com/)
- [Hitokoto](https://hitokoto.cn/)
- [GitHub REST API](https://docs.github.com/rest) (used only by the owner About page to check updates)

## Credits

Thanks to the original author imsyy and everyone who has contributed maintenance, feedback, or testing.

- [imsyy](https://github.com/imsyy/)
- [NanoRocky](https://github.com/NanoRocky/home)
