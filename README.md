# KURO Games

This repository is the independent source for KURO Games.

- Static game portal and play runtime: `games/`, `game/`
- Game Studio and saved projects: `game-studio/`, `game-source/`
- Store and Studio UI: `games/store/`, `shop-studio/`
- Game online, rankings, activity, AI matchmaking, and D1/Supabase modules: root game modules, `kuro-ai/`, `supabase/`, `migrations/`
- Shared KURO account/profile UI is retained for compatibility with KURO Lab.
- Supabase Auth is the shared identity provider. `public.profiles` and `public.account_suspensions` are the canonical account/profile records; D1 copies are projections only. Game scores, saves, rooms, balances, and other game-domain data remain in the dedicated KURO Games D1 databases.

Supabase Auth remains the shared identity provider, and `public.profiles` remains the canonical profile source. Game D1, economy, online-room, username-auth gate, storage relay, and migration diagnostic APIs are routed to `https://api.kurogame.cc.cd`; multiplayer WebSocket rooms use `https://realtime.kurogame.cc.cd`. The 3D World realtime relay has been retired; saved world/block persistence is retained in D1. Only one scheduled Supabase-profile-to-D1 projection is kept for the local profile joins needed by game services. Game scores, saves, rooms, matchmaking, and game-domain state are D1-authoritative; there is no continuous game-state mirroring.


## Cloudflare source backup setup

The scheduled Game Studio/D1 source backup workflow uses the repository Actions secret `CF_API_TOKEN`. The target account ID and D1 database IDs are pinned to the `kurogame` Cloudflare account in the workflow and sync scripts. The `CF_API_TOKEN` value must be a Cloudflare API token with D1 read access to that account; update it in repository Settings → Secrets and variables → Actions. The GitHub connector cannot read or replace Actions secret values. The Pages middleware sends game D1, economy, online-room, auth-gate, storage-relay, and migration calls to the new `kurogame` account. The following paths still remain on the KURO Lab gateway until their required secrets are provisioned in `kurogame`: `/api/kuro-d1/push`, `/api/kuro-d1/studio`, `/api/turnstile/verify`, `/api/web-search`, and `/api/kuro-sns-notifications`. `/api/kuro-market` remains on KURO Lab temporarily because its live market dataset (including 10,000 bot accounts and active market state) has not yet been copied and verified in the new `kuro-backend-data` D1. Shared account/SNS and other non-game APIs remain on KURO Lab. The old KURO Lab account is not retired while these shared services and market data remain there.

## Deployment

The production site is deployed from the `main` branch through Cloudflare Pages in the `kurogame` account. Custom domains: `kurogame.cc.cd` and `www.kurogame.cc.cd`. The canonical homepage is `https://kurogame.cc.cd/`; the old `/games/` homepage path redirects to `/`.

## License

Original materials in this repository for which KUROLAB owns or controls the necessary rights are subject to the [KUROLAB Proprietary License (KPL-1.0)](LICENSE). Third-party components and materials remain subject to their respective owners' terms and licenses. See `LICENSE` for details.
