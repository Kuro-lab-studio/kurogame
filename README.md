# KURO Games

This repository is the independent source for KURO Games.

- Static game portal and play runtime: `games/`, `game/`
- Game Studio and saved projects: `game-studio/`, `game-source/`
- Store and Studio UI: `games/store/`, `shop-studio/`
- Game online, rankings, activity, AI matchmaking, and D1/Supabase modules: root game modules, `kuro-ai/`, `supabase/`, `migrations/`
- Shared KURO account/profile UI is retained for compatibility with KURO Lab.
- Supabase Auth is the shared identity provider. `public.profiles` and `public.account_suspensions` are the canonical account/profile records; D1 copies are projections only. Game scores, saves, rooms, balances, and other game-domain data remain in the dedicated KURO Games D1 databases.

Supabase Auth remains the shared identity provider, and `public.profiles` remains the canonical profile source. Game D1 APIs, economy APIs, and the online-room proxy are routed to `https://api.kurogame.cc.cd`; the game Durable Object endpoint is `https://realtime.kurogame.cc.cd`. Only non-game `/api/*` routes remain on the KURO Lab gateway. The 3D World realtime relay has been retired; saved world and block data are retained in D1.


## Cloudflare source backup setup

The scheduled Game Studio/D1 source backup workflow uses the repository Actions secret `CF_API_TOKEN`. The target account ID and D1 database IDs are pinned to the `kurogame` Cloudflare account in the workflow and sync scripts. The `CF_API_TOKEN` value must be a Cloudflare API token with D1 read access to that account; update it in repository Settings → Secrets and variables → Actions. The GitHub connector cannot read or replace Actions secret values. The Pages middleware sends game D1, economy, and online-room calls to the new `kurogame` account; shared account/SNS API routes remain on the KURO Lab gateway. The single profile projection job is retained because D1 APIs use local profile joins.

## Deployment

The production site is deployed from the `main` branch through Cloudflare Pages in the `kurogame` account. Custom domains: `kurogame.cc.cd` and `www.kurogame.cc.cd`. The canonical homepage is `https://kurogame.cc.cd/`; the old `/games/` homepage path redirects to `/`.
