# KURO Games

This repository is the independent source for KURO Games.

- Static game portal and play runtime: `games/`, `game/`
- Game Studio and saved projects: `game-studio/`, `game-source/`
- Store and Studio UI: `games/store/`, `shop-studio/`
- Game online, rankings, activity, AI matchmaking, and D1/Supabase modules: root game modules, `kuro-ai/`, `supabase/`, `migrations/`
- Shared KURO account/profile UI is retained for compatibility with KURO Lab.
- Supabase Auth is the shared identity provider. `public.profiles` and `public.account_suspensions` are the canonical account/profile records; D1 copies are projections only. Game scores, saves, rooms, balances, and other game-domain data remain in the dedicated KURO Games D1 databases.

The KURO Lab account remains the shared identity provider during the staged migration. Game D1 APIs are routed to `https://api.kurogame.cc.cd`, and the Durable Object realtime endpoint is `https://realtime.kurogame.cc.cd`. Non-game `/api/*` routes remain on the legacy KURO Lab gateway until its secret bindings and service dependencies have been provisioned in the `kurogame` account.


## Cloudflare source backup setup

The scheduled Game Studio/D1 source backup workflow uses the repository Actions secret `CF_API_TOKEN`. The target account ID and D1 database IDs are pinned to the `kurogame` Cloudflare account in the workflow and sync scripts. The `CF_API_TOKEN` value must be a Cloudflare API token with D1 read access to that account; update it in repository Settings → Secrets and variables → Actions. The GitHub connector cannot read or replace Actions secret values. The current Pages middleware sends game D1 API calls to the new account and keeps other `/api/*` routes on the legacy KURO Lab gateway until their dependencies are migrated.

## Deployment

The production site is deployed from the `main` branch through Cloudflare Pages in the `kurogame` account. Custom domains: `kurogame.cc.cd` and `www.kurogame.cc.cd`. The canonical homepage is `https://kurogame.cc.cd/`; the old `/games/` homepage path redirects to `/`.
