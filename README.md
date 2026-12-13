# KURO Games

This repository is the independent source for KURO Games.

- Static game portal and play runtime: `games/`, `game/`
- Game Studio and saved projects: `game-studio/`, `game-source/`
- Store and Studio UI: `games/store/`, `shop-studio/`
- Game online, rankings, activity, AI matchmaking, and D1/Supabase modules: root game modules, `kuro-ai/`, `supabase/`, `migrations/`
- Shared KURO account/profile UI is retained for compatibility with KURO Lab.

The KURO Lab account and shared API gateway remain the current identity/API origin during the staged migration. No production database or Supabase migration is executed by this repository sync.
