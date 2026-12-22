<div align="center">

<img src="docs/readme/banner.svg" alt="WorldQuest" width="100%">

<br>

![TypeScript](https://img.shields.io/badge/TypeScript-Strict-7c3aed?style=flat-square&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-WebGL-a855f7?style=flat-square&logo=threedotjs&logoColor=white)
![Django](https://img.shields.io/badge/Django-5-d946ef?style=flat-square&logo=django&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-ec4899?style=flat-square)

**A strategy and culture game in the browser: win a battle, a quiz and a traditional game to conquer each country.**

[Overview](#overview) · [Features](#features) · [Screenshots](#screenshots) · [Countries](#countries-and-mini-games) · [How it works](#how-it-works) · [Getting started](#getting-started) · [Roadmap](#roadmap) · [Author](#author)

[Play the game](https://worldquest-game.vercel.app) · [Report a bug](https://github.com/tass027/worldquest/issues)

</div>

---

## Overview

WorldQuest is a web game where the player leads a hero across twelve real countries. Each country has its own battlefield, its own questions and its own traditional game. The game is available in English, French, Italian and Arabic, on computers and phones.

**Problem.** Geography and world culture are often taught as lists to memorize, which makes them easy to forget.

**Solution.** Turn discovery into a campaign: to conquer a country, players learn about it, answer questions and play one of its games.

<div align="center">

<img src="docs/readme/metrics.svg" alt="Project at a glance" width="100%">

<br><br>

<img src="docs/screenshots/home.jpg" alt="Home screen" width="100%">

</div>

## Features

<div align="center">

<img src="docs/readme/features.svg" alt="Main features" width="100%">

</div>

| Feature | Description |
|---|---|
| World map | 3D globe with real borders, day and night, clouds and live weather. A 2D map replaces it on phones and simple devices. |
| Battles | Turn-based combat with six unit types, weapons, abilities and formations. Terrain, weather, distance and morale change the result. |
| Quizzes | 240 questions, 20 per country, with a timer, streaks and three lifelines. Missed questions come back in review mode. |
| Mini-games | Twelve games, one per country, and a hall to play them again. |
| Heroes | Thirteen heroes with levels, outfits, colors and a special perk for each one. |
| Story | Dialogue scenes before and after each country, and a final battle against the Shadow Regent. |
| Rewards | Country cards, research tree, badges, daily and weekly challenges, gem shop. Nothing is sold for real money. |
| Online | Optional account with cloud save, seasonal leaderboard and live duels between friends (needs the backend, not part of the public demo yet). |
| Accessibility | Text size, high contrast, color-blind mode, reduced motion, and right-to-left layout in Arabic. |

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/world-map.jpg" alt="World map"><br><sub>World map: choose the next country on the globe</sub></td>
    <td width="50%" valign="top"><img src="docs/screenshots/heroes.jpg" alt="Hero selection"><br><sub>Heroes: choose a leader and customize their appearance</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/prebattle.jpg" alt="Battle preparation"><br><sub>Preparation: army, weapons, abilities and formation</sub></td>
    <td width="50%" valign="top"><img src="docs/screenshots/battle.jpg" alt="Battle"><br><sub>Battle: attack, defend, advance or retreat each turn</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/quiz.jpg" alt="Quiz about Japan"><br><sub>Quiz: five questions about the country</sub></td>
    <td width="50%" valign="top"><img src="docs/screenshots/minigame-shogi.jpg" alt="Shogi mini-game"><br><sub>Mini-game: shogi in Japan</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/minigame-scopa.jpg" alt="Scopa mini-game"><br><sub>Mini-game: scopa in Italy</sub></td>
    <td width="50%" valign="top"><img src="docs/screenshots/collection.jpg" alt="Card collection"><br><sub>Collection: one card for each conquered country</sub></td>
  </tr>
</table>

<div align="center">

**On a phone**

<img src="docs/screenshots/phone-home.jpg" width="28%" alt="Home on a phone">
<img src="docs/screenshots/phone-country.jpg" width="28%" alt="Country screen on a phone">
<img src="docs/screenshots/phone-quiz.jpg" width="28%" alt="Quiz on a phone">

</div>

## Countries and mini-games

| Region | Country | Mini-game |
|---|---|---|
| Mediterranean | Tunisia | Chkobba |
| Mediterranean | Italy | Scopa |
| Mediterranean | France | Pétanque |
| Mediterranean | Spain | Dominoes |
| Mediterranean | Egypt | Senet |
| Far East | Japan | Shogi |
| Eurasia | Russia | Blocks |
| Americas | Brazil | Penalty shootout |
| Americas | Mexico | Flag lottery |
| Americas | Argentina | Frog toss |
| Crossroads | India | Memory |
| Crossroads | Morocco | Mancala |

## How it works

<div align="center">

<img src="docs/readme/architecture.svg" alt="Game architecture" width="100%">

</div>

1. The player picks an unlocked country on the **world map**.
2. The **battle** opens first, then the **quiz**, then the **mini-game**. A test that is passed stays passed.
3. When the three tests are won, the country is conquered, its card joins the collection and the next countries unlock.
4. Progress is saved in the **browser**. With an account, it is also saved on the server.
5. **Friend duels** run over WebSockets: five questions, the same for both players, each in their own language.

More details: [architecture](docs/architecture.md) and [battle rules](docs/battle-rules.md).

### Tech stack

| Area | Technologies |
|---|---|
| Frontend | TypeScript (strict mode), Vite, Three.js, Canvas 2D, i18next |
| Backend | Python, Django 5, Django REST Framework, Channels, JWT |
| Data | PostgreSQL, Redis, shared JSON files |
| Tests | Vitest, pytest, ESLint, Ruff |
| Tools | Docker Compose, GitHub Actions |

## Getting started

**Prerequisites**

- Node.js 22 or newer
- Docker, only for the full version with accounts, leaderboard and duels

```bash
# Clone the repository
git clone https://github.com/tass027/worldquest.git
cd worldquest/frontend

# Install dependencies
npm install

# Start the game
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173). The whole campaign works this way, without the backend.

### Full version

```bash
# From the root of the repository
cp .env.example .env
docker compose up --build
```

Then open [http://localhost:8080](http://localhost:8080). Change the passwords and the secret key in `.env` before putting it online.

### Useful commands

| Command | Description |
|---|---|
| `npm run dev` | Run the development server |
| `npm run build` | Create a production build in `dist/` |
| `npm test` | Run the unit tests |
| `npm run lint` | Check the code style |
| `pytest` | Run the backend tests, from `backend/` |

## Project structure

```
worldquest/
├── frontend/
│   └── src/
│       ├── core/              # save, languages, router, audio
│       ├── game/              # progression, battle rules, quiz, story
│       ├── minigames/         # rules and views of the 12 mini-games
│       ├── scenes/            # 3D globe and battlefield
│       ├── ui/                # screens and components
│       └── locales/           # en, fr, it, ar
├── backend/                   # REST API, accounts, leaderboard, duels
├── shared/                    # countries and questions (JSON)
├── assets/                    # heroes, units, cards, backdrops
├── docs/                      # documentation and screenshots
└── docker-compose.yml
```

## Borders and content

Borders come from Natural Earth (public domain) and follow United Nations General Assembly positions where the two differ. They do not express a political position. The empire, the characters and the armies of the game are fictional.

## Roadmap

- [ ] Installable version for phones
- [ ] Travel passport with a stamp for each country
- [ ] New countries and mini-games
- [ ] Recorded music

## Contributing

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push the branch: `git push origin feature/your-feature`
5. Open a Pull Request.

The project rules are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Distributed under the MIT License. See the [LICENSE](LICENSE) file. Third-party data, fonts and libraries are listed in [CREDITS.md](CREDITS.md).

## Author

**Tasnim Elmehrabi** · [GitHub](https://github.com/tass027)
