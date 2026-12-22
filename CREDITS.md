# Credits

Everything not listed here (code, shaders, procedural textures, mini-game graphics, synthesised sound effects and music, UI) is original work made for WorldQuest (MIT).

## Data

| What | Source | License |
|---|---|---|
| Country borders (`frontend/public/geo/countries.json`) | [Natural Earth](https://www.naturalearthdata.com/) 1:50m admin-0 v5, UN-adjusted by `scripts/build_geodata.py` | Public domain |
| Battlefield elevation (`frontend/public/terrain/*.png`) | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen Terrarium; sources incl. SRTM, GMTED, ETOPO1) | Open data, attribution: "Mapzen, AWS Open Data, and their sources" |
| Live weather on the globe (runtime only) | [Open-Meteo](https://open-meteo.com/) | CC BY 4.0 |
| Quiz questions and country facts (`shared/`) | Written for WorldQuest from general knowledge | MIT |

## Imagery

| What | Source | License |
|---|---|---|
| Earth day map (`earth-day-*.jpg`) | NASA Visible Earth — Blue Marble | Public domain (NASA) |
| City lights (`earth-night-*.jpg`) | NASA Earth Observatory — Black Marble | Public domain (NASA) |
| Relief and water masks (`earth-topology.jpg`, `earth-water.jpg`) | NASA-derived maps, distributed with the [three-globe](https://github.com/vasturiano/three-globe) examples | Public domain imagery; package MIT |

## Fonts (SIL Open Font License 1.1, via Fontsource)

- **Inter** — Rasmus Andersson
- **Rajdhani** — Indian Type Foundry
- **Tajawal** — Boutros Fonts (Arabic)
- **Cinzel** — Natanael Gama (display titles)
- **Cairo** — Mohamed Gaber, Accademia di Belle Arti di Urbino (Arabic display)

## Illustrations

Heroes, units, cards, backdrops, objects and interface art in `assets/` were supplied by the project owner
for WorldQuest. Some of the hero figures and backdrops were created with Canva and are used under Canva's terms.

## Software

- [three.js](https://threejs.org/) — MIT
- [i18next](https://www.i18next.com/) — MIT
- [earcut](https://github.com/mapbox/earcut) — ISC
- [Vite](https://vite.dev/), [Vitest](https://vitest.dev/), [ESLint](https://eslint.org/), TypeScript — MIT / Apache-2.0
- [Django](https://www.djangoproject.com/), [Django REST framework](https://www.django-rest-framework.org/), [Channels](https://channels.readthedocs.io/), Daphne — BSD
- [SimpleJWT](https://github.com/jazzband/djangorestframework-simplejwt), dj-database-url, django-cors-headers, WhiteNoise — MIT / BSD
- psycopg — LGPL-3.0 (used unmodified as a library)
- PostgreSQL (PostgreSQL License), Redis (BSD/RSAL; image used as an unmodified service), nginx (BSD-2)

## Traditional games

Chkoba, Scopa, Shogi, Senet (Kendall's reconstructed rules), pétanque and dominoes are traditional games
in the public domain. "Blocks", "Memory" and "Penalty" are original designs inspired by their genres.
No interface, character or sound was copied from any existing video game.
