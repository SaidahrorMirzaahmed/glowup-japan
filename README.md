# GlowUp Japan

Shop website that fills itself from the public Telegram group [@japan_vitamins_uz1](https://t.me/japan_vitamins_uz1).
No dependencies; needs Node 20 or newer.

    npm start      # website + sync on http://localhost:3000
    npm test

The first start reads the whole group, which takes a few minutes. After that the data in `data/` is reused.

## How syncing works

- As a server it looks for new posts every 60 seconds; on GitHub Actions about every 5 minutes. Open pages update themselves too.
- Every 5 minutes (or on each Actions run) it re-reads the 60 newest posts and a rotating 120 older ones, so edited prices and deleted posts follow.
- Photos are saved to `data/img`, because Telegram's own photo links expire.
- Only the seller's posts are stored; members' messages, names and photos are not.
- If Telegram is unreachable, the catalogue stays as it was. `/api/status` shows the last check and any error.

## What the seller should know

A post becomes a product when the seller or the group itself writes it, it has a photo, and it has a price
(`25$`, `420 000 сўм`, `35$ / 420 000 so'm`). Members' messages are ignored.

- Old and new price: `Асл нархи 280 000 сўм` + `Скидкада 240 000 сўм`, or `30$ → 25$`.
- Best title format: `BRAND PRODUCT — short description` on its own line.
- Reposting a product replaces the older one. Deleting the post removes it from the site.
- A clear product post without a price shows "Narxini so'rang".

## Settings (environment variables)

| Name | Default | Meaning |
| --- | --- | --- |
| `PORT` | 3000 | Web port |
| `SITE_URL` | from request | Public address, e.g. `https://example.uz` (set this in production) |
| `DATA_DIR` | `./data` | Saved posts and photos; keep it on a persistent disk |
| `POLL_SECONDS` | 60 | How often to look for new posts |
| `TG_GROUP` | japan_vitamins_uz1 | Group to read |
| `ORDER_USER` | Salokhitdinova | Who receives orders |
| `SELLERS` | Salokhitdinova | Usernames whose posts become products, comma-separated |

## Hosting

A Cloudflare Worker, `glowup-japan-timer` (code in `timer/worker.js`, cron `*/5 * * * *`, secret `GITHUB_TOKEN`), starts
`.github/workflows/site.yml` every 5 minutes, because GitHub's own schedule is unreliable. The workflow reads new posts,
and if anything changed it builds `dist/`, deploys it to Cloudflare Pages and saves the new posts and photos in `data/`.
GitHub Pages is not used because its terms do not allow shops.

The repository needs:

- variable `SITE_URL`, e.g. `https://example.uz`
- secrets `CLOUDFLARE_API_TOKEN` (permission: Cloudflare Pages, Edit) and `CLOUDFLARE_ACCOUNT_ID`
- a Cloudflare Pages project named `glowup-japan`

Build by hand: `SITE_URL=https://example.uz npm run build`

It can also run as a normal server (`npm start` or the Dockerfile), which checks every minute.
