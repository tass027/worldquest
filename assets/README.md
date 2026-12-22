# Drop-in art

Put original or openly licensed images here. They are picked up automatically, with no code change
(see `frontend/vite/assets-plugin.ts`): in dev the page reloads when a file is added; in Docker/production
they are copied into the build at `/assets/...`.

The key of a file is its path without extension: `assets/heroes/aria/body.png` → `heroes/aria/body`.
Anything missing falls back to a procedural placeholder. Credit every third-party file in `CREDITS.md`.

Folders: `heroes/<id>/`, `outfits/`, `units/<type>/`, `backdrops/<theme>/`, `emblems/`, `ornaments/`, `icons/`.
