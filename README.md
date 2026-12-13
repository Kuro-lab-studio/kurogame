# KURO Games

This repository is the independent source for KURO Games.

- Static game portal and play runtime: `games/`, `game/`
- Game Studio and saved projects: `game-studio/`, `game-source/`
- Store and Studio UI: `games/store/`, `shop-studio/`
- Game online, rankings, activity, AI matchmaking, and D1/Supabase modules: root game modules, `kuro-ai/`, `supabase/`, `migrations/`
- Shared KURO account/profile UI is retained for compatibility with KURO Lab.

The KURO Lab account and shared API gateway remain the current identity/API origin during the staged migration. No production database or Supabase migration is executed by this repository sync.


## Cloudflare source backup setup

The scheduled Game Studio/D1 source backup workflow uses the repository Actions secrets `CF_API_TOKEN` and `CF_ACCOUNT_ID`. If either is missing, the workflow reports a notice and skips the D1 backup steps rather than failing. Add both secrets in the repository's Settings → Secrets and variables → Actions to enable automated D1-to-GitHub backups. The currently deployed Pages site continues to proxy authenticated game API requests to the existing KURO Lab API gateway; no production database migration is run by this repository workflow.

## Deployment

The production site is deployed from the `main` branch through Cloudflare Pages in the `kurogame` account. Custom domains: `kurogame.cc.cd` and `www.kurogame.cc.cd`.
