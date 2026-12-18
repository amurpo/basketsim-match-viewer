# Basketsim match viewer

The animated court of [Basketsim](https://basketsim.net), a browser
basketball management game: it takes a match the game's engine has already
played, event by event, and draws it as a small pixel-art broadcast, with the
score, the clock, the commentary and the box score beside it.

The engine decides every outcome (who shoots, who scores, who fouls); it
keeps no positions. Everything on the court (where the players stand, how
they move, where a two goes up from) is this viewer's invention, built so
that it never contradicts the play-by-play.

This repository is where the viewer is developed. The game copies a fixed
version of `static/` from here.

## Running it

It is plain JavaScript modules with no build step and no dependencies. Serve
the repository's root with any static server and open it:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/ or http://localhost:8000/?match=165
```

It has to be the root: the modules ask for `/static/...` the way the game
serves them.

## Tests

```sh
node --test tools/match-viewer.test.mjs
```

Node 20 or later. One test fails today and is known: it expects 41 engine
event types and the event table has 43.

## Layout

| path | what |
|---|---|
| `static/match/viewer.js` | the entry point: reads the match, wires the controls, plays |
| `static/match/director.js` | turns events into clips: who goes where and when |
| `static/match/agents.js` | the players' movement between the director's orders |
| `static/match/render/pixel.js` | the renderer: court, arena, crowd, players, camera |
| `static/match/art/` | the sprites and the arena's decoration, drawn in code |
| `static/match/families.js` | the engine's event types and the commentary lines that place a shot |
| `static/faces.js`, `static/facesjs/` | the players' portraits |
| `demo/` | this repository's page: loads a sample match and starts the viewer |
| `data/matches/<id>.json` | sample matches, listed in `data/index.json` |
| `data/logos/` | the sample clubs' logos |
| `tools/match-viewer.test.mjs` | the tests |

## The data

Each `data/matches/<id>.json` is exactly what the game hands the viewer: an
object with `replay` (the match) and `labels` (the interface's words, in
English here). In `replay`:

- `home`, `away`: each team's `id`, `name`, `logo` and `jersey` colours;
- `lineup`, `tactics`: the starters and bench of each side, and the offensive
  and defensive tactic they played;
- `players`: each player's `name`, `position`, `shirt` number, `age` and
  `face` (a [facesjs](https://github.com/zengm-games/facesjs) face, which also
  gives the sprite its skin and hair), by id;
- `events`: the play-by-play in order. Each has its engine `type`, the
  `quarter`, the players involved (`p1`, `p2`) and their sides, the score
  after it, the `minute` and `clock`, `desc` (which commentary line the
  engine chose: it tells a lay-up from a jumper), the commentary itself as
  `html`, and the box-score `credits` it gives.

The sample matches were played on a test copy of the game. The clubs' names,
arenas and logos were replaced by invented ones (the logos are in
`data/logos/`); the shirts, the faces and the players' names are the game's
own. As in the game, a club run by the computer, or by a manager who is not
a supporter, plays in white.

## License

The viewer is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option)
any later version (SPDX: `AGPL-3.0-or-later`). See `LICENSE`.

It includes parts that come with their own terms:

- `static/facesjs/` is [facesjs](https://github.com/zengm-games/facesjs),
  under the Apache License 2.0 (`static/facesjs/LICENSE`).
- The sounds in `static/sounds/`, the icons in `static/img/` and the
  commentary lines come from the original Basketsim, under the GNU General
  Public License version 3.
