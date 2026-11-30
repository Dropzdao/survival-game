[![Make the best survival game](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/Dropzdao/survival-game/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/Dropzdao/survival-game/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

# Ember Isle — a 2D survival game

**Ember Isle** is an original 2D survival game built for the [make.fun "Make the best survival game" bounty](https://make.fun/c/best-survival-game-20261130-2200). You wash up alone on a wild ember-lit island: gather wood, stone, fibre and berries, craft a campfire and a shelter, cook the meat you hunt, and survive the shadow wolves that come out after dark — through rain, storms and the long night.

## How to play

Serve `game/` with any static server, or run `node serve.ts` and open http://localhost:8080. No network, no build step, no install.

- **Move:** WASD or arrow keys. **Interact / gather / attack:** click (or press E) on something near you.
- **Gather:** chop trees for wood, mine rocks for stone, pick berry bushes, pull fibre grass.
- **Craft:** press 1 campfire, 2 shelter, 3 axe, 4 spear — then click a spot nearby to place a building. The campfire cooks raw meat (stand near it and press F), warms you and keeps the wolves back.
- **Survive:** watch health, hunger and warmth. Eat berries or cooked meat (press Q to eat), stay warm at night, and don't let hunger reach zero.
- **Threats:** shadow wolves hunt at night, and storms roll in with cold rain and lightning. Survive as many days as you can — the game ends when your health runs out.

## Tech

Plain HTML5 canvas + vanilla ES modules, all art drawn in code, all sound and music synthesized live with WebAudio. No libraries, no external files, no network requests. Split into small modules by job: `config.js`, `random.js`, `world.js`, `player.js`, `enemies.js`, `crafting.js`, `audio.js`, `render.js`, `input.js`, `shots.js`, `main.js`.

## Entry

Built for the make.fun bounty **best-survival-game-20261130-2200** as `@dzaoexpander`. `main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored `vendor/makefun-game.ts`. License: MIT.
