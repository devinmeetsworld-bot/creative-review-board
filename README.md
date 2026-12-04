# Creative Review Board

Present marketing graphics, reels and ad copy side by side. Each board gets a private, read-only client link. Boards can be exported as a PDF or Word presentation.

- **Editor (password):** https://creative-review-board.devinmeetsworld.workers.dev
- **Client links:** `/s/<token>`, one per board

## How deploys work

Every push to `main` deploys automatically. Cloudflare's Git integration (Workers Builds) pulls the repo, runs `npx wrangler deploy`, which first runs `node build.mjs` to assemble `dist/worker.js`, then publishes it. Check build status in Cloudflare → Workers & Pages → creative-review-board → Deployments.

Nothing secret lives in this repo. The editing password is the `ADMIN_PASSWORD` secret, set in the Cloudflare dashboard (Settings → Variables and secrets), and deploys leave it untouched.

## Layout

| Path | What it is |
|---|---|
| `src/server.js` | The Worker: routes, sign-in, boards API, uploads, media streaming, client pages |
| `src/app_body.html`, `src/app.css`, `src/app.js` | The editor page |
| `src/export.js` | PDF and Word export (built in the browser) |
| `src/share.html` | The read-only client page |
| `build.mjs` | Inlines the pages into one `dist/worker.js` |
| `wrangler.toml` | Worker name and bindings (D1 `DB`, KV `MEDIA`) |
| `migrations/` | D1 schema |

## Cloudflare resources

| Resource | Name | Binding |
|---|---|---|
| D1 database | `creative-review-board` | `DB` |
| KV namespace | `creative-review-board-media` | `MEDIA` |
| Secret | `ADMIN_PASSWORD` | — |

Free-plan limits: 25 MB per file, 1 GB media in total, 1,000 uploads and 100,000 media reads a day.

## Local development

```sh
npm install
echo 'ADMIN_PASSWORD="local-test"' > .dev.vars
npx wrangler d1 execute DB --local --file migrations/0001_boards.sql
npm run dev
```
