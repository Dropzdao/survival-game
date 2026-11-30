// Ember Isle — shots.js
// Deterministic screenshot states (?shot=day|night|gather|build), the kit's
// own shots flow: each stages a real moment of the game — a live scene the
// game itself keeps running — so the screenshots show the game at its best.
// Nothing here is a mock: the same code, the same world, the same HUD.

import { TILE } from './config.js';
import { placeBuilding } from './world.js';
import { addItem } from './player.js';
import { createWolf } from './enemies.js';
import { pushLog } from './render.js';

function stockInventory(player) {
  addItem(player, 'wood', 12);
  addItem(player, 'stone', 8);
  addItem(player, 'fibre', 6);
  addItem(player, 'berry', 5);
  addItem(player, 'meat', 2);
  addItem(player, 'cooked', 1);
  addItem(player, 'axe', 1);
}

function settleCamp(game) {
  const { world, player } = game;
  // Player stands by the campfire that main.js placed near the landing spot.
  const fire = world.buildings.find((b) => b.kind === 'campfire');
  if (fire) {
    player.x = fire.x - 70;
    player.y = fire.y + 55;
    player.face = 1;
  }
  return fire;
}

export function applyShot(game, name, sfx) {
  const { world, player } = game;
  if (name === 'day') {
    // Mid-morning: campfire lit, shelter built, pack full of gathered goods.
    game.timeOfDay = 0.18;
    game.day = 2;
    const fire = settleCamp(game);
    if (fire) placeBuilding(world, 'shelter', fire.x + 130, fire.y - 60);
    stockInventory(player);
    pushLog(game, 'Ember Pine: +2 wood');
    pushLog(game, 'Grey Rock: +2 stone');
    pushLog(game, 'Glowberry Bush: +3 berry');
    pushLog(game, 'Shelter built! Rest here at night: slow heal, blocks the rain.');
    game.hint = 'WASD move · Click to gather · 1 campfire · 2 shelter · Q eat · F cook';
  } else if (name === 'night') {
    // Deep night: wolves closing in, campfire the only light.
    game.timeOfDay = 0.62;
    game.day = 2;
    const fire = settleCamp(game);
    if (fire) placeBuilding(world, 'shelter', fire.x + 130, fire.y - 60);
    stockInventory(player);
    player.health = 82;
    player.hunger = 61;
    player.warmth = 58;
    // Three wolves near enough to read on screen, kept out by the fire.
    const spots = [[-210, -120], [190, -160], [230, 90]];
    game.wolves = spots.map(([dx, dy]) => {
      const w = createWolf(player.x + dx, player.y + dy);
      w.growled = true;
      return w;
    });
    // Keep the staged wolves: stop the live night-spawn from replacing them.
    game.nightSpawned = true;
    pushLog(game, 'Night 2: shadow wolves are hunting! Stay near the fire!');
    pushLog(game, 'A wolf bites you! (-9 health)');
    game.hint = 'Wolves hunt at night — the campfire keeps them back. Click to fight!';
  } else if (name === 'gather') {
    // Mid-swing on the nearest ember pine, berries already in the pack.
    game.timeOfDay = 0.12;
    game.day = 1;
    let tree = null, bd = 1e9;
    for (const n of world.nodes) {
      if (n.kind !== 'tree' || n.gone) continue;
      const d = Math.hypot(n.x - player.x, n.y - player.y);
      if (d < bd) { tree = n; bd = d; }
    }
    if (tree) {
      player.x = tree.x - 55;
      player.y = tree.y + 30;
      player.face = 1;
      player.swing = 1;
      player.swingKind = 'chop';
      tree.shake = 1;
      tree.hits = 2;
    }
    addItem(player, 'wood', 6);
    addItem(player, 'stone', 4);
    addItem(player, 'fibre', 2);
    addItem(player, 'berry', 3);
    pushLog(game, 'Ember Pine: +2 wood');
    pushLog(game, 'Glowberry Bush: +3 berry');
    game.hint = 'Click a tree, rock or bush to gather it. E works too.';
  } else if (name === 'build') {
    // Afternoon: a fresh shelter beside the campfire, storm clouds gathering.
    game.timeOfDay = 0.38;
    game.day = 3;
    const fire = settleCamp(game);
    if (fire) placeBuilding(world, 'shelter', fire.x + 130, fire.y - 60);
    addItem(player, 'wood', 9);
    addItem(player, 'stone', 5);
    addItem(player, 'fibre', 3);
    addItem(player, 'berry', 4);
    addItem(player, 'cooked', 2);
    addItem(player, 'axe', 1);
    addItem(player, 'spear', 1);
    game.storm.timer = 6; // a storm is about to roll in
    pushLog(game, 'Shelter built! Rest here at night: slow heal, blocks the rain.');
    pushLog(game, 'Crafted a Spear! Hit harder and further.');
    pushLog(game, 'Cooked a roast over the campfire (+34 hunger).');
    game.hint = 'Shelter + campfire ready. Storm coming — warmth drains in the rain.';
  }
}
