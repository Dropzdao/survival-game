// Ember Isle — main.js
// The game loop and glue: start screen, day/night clock, input dispatch,
// survival ticks, wolf nights, storms, and game over / restart.

import { DAY_LENGTH, DAY_START, PLAYER, RECIPES, WOLF, TILE, WORLD_W, WORLD_H, T } from './config.js';
import { generateWorld, updateWorld, nearestNode, nearestBuilding, placeBuilding, tileAt } from './world.js';
import { createPlayer, movePlayer, survivalTick, tryGather, tryAttack, eatBestFood, cookMeat, nearestFire, inShelter, addItem } from './player.js';
import { spawnNightWolves, updateWolf, createStorm, updateStorm } from './enemies.js';
import { startCraft, finishPlacement } from './crafting.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer, drawWorld, updateHud, pushLog, showToast, daylight } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const sfx = createAudio();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');

const world = generateWorld(seed);
const start = findStartSpot(world);
const player = createPlayer(start.x, start.y);

const game = {
  world, player, seed,
  wolves: [],
  day: 1,
  timeOfDay: DAY_START,
  storm: createStorm(Math.random),
  placing: null,
  started: false,
  over: false,
  hint: '',
  mouseWorld: { x: player.x, y: player.y },
  camera: { x: 0, y: 0 },
  nightSpawned: false,
  rng: Math.random,
  logLines: [],
};

// A first campfire near the landing spot, so the opening frame already shows
// something built — the player still gathers and builds the rest.
placeBuilding(world, 'campfire', start.x + 90, start.y + 40);

function findStartSpot(world) {
  // A grass clearing with open land all around it (never a sand spit ringed
  // by water): score every grass/forest tile by its walkable neighbourhood.
  let best = null, bestScore = -1;
  for (let y = 6; y < WORLD_H - 6; y++) {
    for (let x = 6; x < WORLD_W - 6; x++) {
      const t = world.tiles[y * WORLD_W + x];
      if (t !== T.GRASS && t !== T.FOREST) continue;
      let score = 0;
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const nt = world.tiles[(y + dy) * WORLD_W + (x + dx)];
          if (nt !== T.WATER) score++;
        }
      }
      // Prefer the western half, so the first walk heads into the island.
      if (x < WORLD_W / 2) score += 4;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  if (!best) return { x: 36 * TILE, y: 36 * TILE };
  return { x: (best.x + 0.5) * TILE, y: (best.y + 0.5) * TILE };
}

// Resize the canvas to the window.
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Craft buttons in the HUD.
for (const [id, recipe] of Object.entries(RECIPES)) {
  const btn = document.getElementById(`craft-${id}`);
  if (btn) btn.addEventListener('click', () => onCraft(id));
}
const eatBtn = document.getElementById('btn-eat');
if (eatBtn) eatBtn.addEventListener('click', () => onEat());
const cookBtn = document.getElementById('btn-cook');
if (cookBtn) cookBtn.addEventListener('click', () => onCook());
const startBtn = document.getElementById('start-btn');
if (startBtn) startBtn.addEventListener('click', startGame);
const againBtn = document.getElementById('again-btn');
if (againBtn) againBtn.addEventListener('click', () => location.reload());

function startGame() {
  sfx.start();
  game.started = true;
  document.getElementById('title').classList.add('hidden');
  pushLog(game, 'You wash up on Ember Isle. Gather wood and stone before dark.');
  showToast('Gather wood, stone and berries — wolves come at night!');
}

// Deterministic screenshot states (?shot=day|night|gather|build) skip the
// title screen and stage a real moment of the game. See shots.js.
if (shotName) {
  game.started = true;
  document.getElementById('title').classList.add('hidden');
  applyShot(game, shotName, sfx);
}

function onCraft(id) {
  if (!game.started || game.over) return;
  if (game.placing === id) { game.placing = null; return; }
  const res = startCraft(player, id, sfx);
  if (res.placing) {
    game.placing = res.placing;
  } else {
    game.placing = null;
  }
  if (res.message) {
    pushLog(game, res.message);
    if (!res.ok) showToast(res.message);
  }
}

function onEat() {
  if (!game.started || game.over) return;
  const msg = eatBestFood(player, sfx);
  if (msg) pushLog(game, msg);
}

function onCook() {
  if (!game.started || game.over) return;
  const msg = cookMeat(player, world, sfx);
  if (msg) pushLog(game, msg);
}

function handleClick(click) {
  if (!game.started || game.over) return;
  const wx = click.cx + game.camera.x;
  const wy = click.cy + game.camera.y;
  if (game.placing) {
    const res = finishPlacement(world, player, game.placing, wx, wy, sfx);
    if (res.ok) game.placing = null;
    pushLog(game, res.message);
    if (!res.ok) showToast(res.message);
    return;
  }
  // Attack first if a wolf is in range, else gather the nearest node.
  const atk = tryAttack(player, game.wolves, sfx);
  if (atk === 'kill') {
    pushLog(game, `Wolf down! +${WOLF.meatDrop} raw meat. Cook it at the campfire (F).`);
    return;
  }
  if (atk === 'hit') return;
  const got = tryGather(player, world, sfx);
  if (got) pushLog(game, got);
}

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // Mouse position in world coordinates (for the placement ghost).
  game.mouseWorld = {
    x: input.mouseX + game.camera.x,
    y: input.mouseY + game.camera.y,
  };

  if (game.started && !game.over) {
    // Keyboard actions.
    for (const code of input.consumeKeys()) {
      if (code === 'KeyE') {
        const atk = tryAttack(player, game.wolves, sfx);
        if (atk === 'kill') pushLog(game, `Wolf down! +${WOLF.meatDrop} raw meat. Cook it at the campfire (F).`);
        else if (!atk) {
          const got = tryGather(player, world, sfx);
          if (got) pushLog(game, got);
        }
      } else if (code === 'KeyQ') onEat();
      else if (code === 'KeyF') onCook();
      else if (code === 'Digit1') onCraft('campfire');
      else if (code === 'Digit2') onCraft('shelter');
      else if (code === 'Digit3') onCraft('axe');
      else if (code === 'Digit4') onCraft('spear');
      else if (code === 'Escape') game.placing = null;
      else if (code === 'KeyR' && player.dead) location.reload();
    }
    const click = input.consumeClick();
    if (click) handleClick(click);

    movePlayer(player, world, input, dt);

    // Clock.
    game.timeOfDay += dt / DAY_LENGTH;
    if (game.timeOfDay >= 1) {
      game.timeOfDay -= 1;
      game.day += 1;
      game.nightSpawned = false;
      player.daysSurvived = game.day - 1;
      pushLog(game, `Dawn of day ${game.day}. You survived the night.`);
      sfx.dawn();
    }
    const { isNight } = daylight(game.timeOfDay, game.storm.active);
    sfx.setNight(isNight);

    // Night: wolves arrive once, shortly after dusk.
    if (isNight && !game.nightSpawned && game.timeOfDay > 0.52) {
      game.nightSpawned = true;
      game.wolves = spawnNightWolves(world, player, game.day, Math.random);
      pushLog(game, `Night ${game.day}: shadow wolves are hunting! Stay near the fire!`);
      showToast('🐺 Wolves are hunting — stay near the campfire!');
      sfx.dusk();
    }
    // Dawn: surviving wolves slip away.
    if (!isNight && game.wolves.length > 0) {
      game.wolves = [];
      pushLog(game, 'The wolves melt back into the forest.');
    }
    for (const w of game.wolves) {
      const hit = updateWolf(w, player, world, dt, sfx);
      if (hit === 'bite') {
        pushLog(game, 'A wolf bites you! (-9 health)');
        sfx.hurt();
      }
    }
    game.wolves = game.wolves.filter((w) => !w.dead);

    // Storms.
    const stormEvent = updateStorm(game.storm, dt, Math.random);
    if (stormEvent === 'storm-start') {
      pushLog(game, 'A storm rolls in — cold rain, find shelter!');
      showToast('⛈ Storm! Warmth drains in the rain.');
      sfx.thunder();
    } else if (stormEvent === 'storm-end') {
      pushLog(game, 'The storm passes. The island steams in the sun.');
    }

    // Survival.
    const fire = nearestFire(player, world);
    const shelter = inShelter(player, world);
    const events = survivalTick(player, world, isNight, game.storm.active, !!fire, shelter, dt);
    for (const ev of events) {
      if (ev === 'starving') pushLog(game, 'You are starving! Eat something (Q).');
      if (ev === 'freezing') pushLog(game, 'You are freezing! Get to a campfire!');
      if (ev === 'died') {
        game.over = true;
        sfx.gameOver();
        document.getElementById('over-days').textContent = `${game.day - 1}`;
        document.getElementById('over-kills').textContent = `${player.kills}`;
        document.getElementById('gameover').classList.remove('hidden');
      }
    }
    // Resting in a shelter at night heals slowly.
    if (shelter && isNight && player.health > 0 && player.health < 100) {
      player.health = Math.min(100, player.health + 1.2 * dt);
    }

    updateWorld(world, dt);
  } else if (!game.started) {
    // Title screen: gentle idle pan over the island.
    game.timeOfDay = DAY_START;
  }

  drawWorld(renderer, game, now);
  updateHud(game);
  requestAnimationFrame(frame);
}

// Expose a small handle for automated play-testing (not part of the game).
window.__ember = { game, player, world, input, startGame };
requestAnimationFrame(frame);
