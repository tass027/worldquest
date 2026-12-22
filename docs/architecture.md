# Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (Vite + TypeScript)"]
    UI["ui/screens<br/>hash router, i18next (en/fr/it/ar, RTL)"]
    Scenes["scenes<br/>Three.js globe, painted Warfront battle<br/>Canvas2D 2D map"]
    Game["game + minigames<br/>pure TS rules, opponents, quiz, progression"]
    Store["core/store<br/>localStorage save"]
    API["core/api<br/>REST + WebSocket client"]
    UI --> Scenes
    UI --> Game
    Game --> Store
    Store --> API
  end
  subgraph Server["Docker Compose"]
    Nginx["nginx<br/>static SPA + reverse proxy"]
    Daphne["Django 5 + DRF + Channels<br/>(Daphne ASGI)"]
    PG[("PostgreSQL")]
    Redis[("Redis<br/>channel layer")]
    Nginx -->|/api, /admin| Daphne
    Nginx -->|/ws upgrade| Daphne
    Daphne --> PG
    Daphne --> Redis
  end
  Shared["shared/*.json<br/>countries + questions"] -.->|imported at build| Game
  Shared -.->|manage.py seed| PG
  API -->|HTTPS / WSS| Nginx
  Browser -.->|weather| Meteo["Open-Meteo"]
```

## Key decisions

- **Offline-first.** The full campaign runs from `localStorage`; an account only adds cloud save,
  leaderboard and duels. The server validates saves (`game/services.py`) and clamps scores.
- **One RNG on both sides.** `mulberry32` + FNV-1a seeds in `core/rng.ts` and `backend/game/rng.py`
  produce identical sequences, so daily challenges are the same for everyone and verifiable server-side.
- **Pure logic, thin views.** Engines emit events; scenes and screens only render them. That keeps
  ~60 unit tests fast and DOM-free.
- **Quality tiers.** `core/quality.ts` detects low/medium/high once; every expensive effect reads its budget.
- **Duels.** `game/consumers.py`: a room of two players, 5 rounds × 20 s, each player receives the question
  in their own language, points for correctness plus speed. JWT in the WebSocket query string.

## Data flow of a conquest

```mermaid
sequenceDiagram
  participant P as Player
  participant F as flow.ts
  participant B as Battle
  participant Q as Quiz
  participant M as Mini-game
  P->>F: select unlocked country
  F->>B: battle (painted Warfront)
  B-->>F: win
  F->>Q: quiz (country questions, player language)
  Q-->>F: pass mark reached
  F->>M: signature mini-game
  M-->>F: win
  F->>F: conquer, rewards, achievements, unlock next
  F-->>P: toast + cloud sync if signed in
```
