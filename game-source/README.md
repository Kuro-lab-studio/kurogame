# KURO GAME STUDIO Source Archive

This directory is synchronized from Cloudflare D1 by the GitHub Actions workflow.

## Published games

- Published games are stored as readable source files in `published/<slug>--<id>/`.
- Each published game contains `index.html`, `shared.js`, `extra.js`, and `metadata.json`.
- The public game player reads the published source archive from GitHub.

## Unpublished Studio projects

- Unpublished projects are backed up under `studio-projects/<owner-hash>/<project-id>.json`.
- These files contain AES-GCM encrypted project payloads. Project source, title, and user identifiers are not stored in plaintext in this archive.
- The encryption key is held only by the Cloudflare Worker as the `KURO_STUDIO_PROJECT_KEY` secret-key binding. Never commit or export this key.
- Studio loads and saves the owner's project through the authenticated Cloudflare D1 API. GitHub is the encrypted recovery/backup copy.
- The scheduled workflow mirrors the active project set from Cloudflare D1 every five minutes and removes deleted projects from the current GitHub tree. Older encrypted copies remain in Git history.

Do not edit generated files in either archive manually. Make changes through KURO GAME STUDIO.
