# Contributing

Rules of the project:

1. **No hard-coded text.** Every user-facing string uses `t('key')` and exists in
   `frontend/src/locales/en.json`, `fr.json`, `it.json` and `ar.json` (a test fails if the keys drift).
2. **RTL-safe CSS**: logical properties only (`margin-inline-start`, `inset-inline-end`, `text-align: start`).
3. **Pure game logic**: rules, opponents and engines in `frontend/src/game` and the `minigames/*.ts` rule files
   import no DOM or Three.js, and get unit tests.
4. **Content**: fictional empire, no real armies, conflicts or political figures, no gore (13+).
5. **Assets**: original or openly licensed, listed in `CREDITS.md`.

## Workflow

- Branch from `main`, use conventional commits (`feat(scope): …`, `fix(scope): …`, `docs: …`).
- Before pushing: `npm run lint && npm run typecheck && npm test` in `frontend/`,
  `ruff check . && pytest` in `backend/`. CI runs the same checks.
- Adding a country: add it to `shared/countries.json`, questions to `shared/questions.json`
  (en/fr/it/ar), a terrain tile to `frontend/public/terrain/`, then `python manage.py seed`.
- Adding a mini-game: rules in `minigames/<name>.ts` (pure, tested), view in `minigames/<name>-view.ts`
  using `canvas-kit.ts`, register it in `minigames/framework.ts`, add locale keys.
