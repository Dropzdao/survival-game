// Ember Isle — player.js
// The castaway: position, movement, health / hunger / warmth, inventory,
// and the actions the player can do (gather, attack, eat, cook, rest).

import { PLAYER, NODE, FOOD, RECIPES, WOLF, T } from './config.js';
import { circleWalkable, nearestNode, nearestBuilding, tileAt } from './world.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    face: 1, // -1 left, 1 right
    moving: false,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    inv: { wood: 0, stone: 0, fibre: 0, berry: 0, meat: 0, cooked: 0, axe: 0, spear: 0 },
    attackTimer: 0,
    gatherTimer: 0,
    swing: 0, // swing animation 0..1
    swingKind: 'chop',
    hurtFlash: 0,
    dead: false,
    daysSurvived: 0,
    kills: 0,
  };
}

export function movePlayer(player, world, input, dt) {
  if (player.dead) return;
  let dx = 0, dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  const len = Math.hypot(dx, dy);
  player.moving = len > 0;
  if (len > 0) {
    dx /= len; dy /= len;
    if (dx !== 0) player.face = dx > 0 ? 1 : -1;
    const nx = player.x + dx * PLAYER.speed * dt;
    const ny = player.y + dy * PLAYER.speed * dt;
    if (circleWalkable(world, nx, player.y, PLAYER.radius)) player.x = nx;
    if (circleWalkable(world, player.x, ny, PLAYER.radius)) player.y = ny;
  }
  player.attackTimer = Math.max(0, player.attackTimer - dt);
  player.gatherTimer = Math.max(0, player.gatherTimer - dt);
  player.swing = Math.max(0, player.swing - dt * 3.2);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt * 3);
}

// One survival tick: hunger, warmth, health. Returns event strings for the log.
export function survivalTick(player, world, isNight, isRaining, nearFire, inShelter, dt) {
  const events = [];
  if (player.dead) return events;
  player.hunger -= (isNight ? PLAYER.hungerDrainNight : PLAYER.hungerDrain) * dt;
  if (player.hunger < 0) player.hunger = 0;

  if (nearFire) {
    player.warmth += PLAYER.warmthRegenFire * dt;
  } else {
    let drain = 0;
    if (isNight) drain += PLAYER.warmthDrainNight;
    if (isRaining && !inShelter) drain += PLAYER.warmthDrainRain;
    player.warmth -= drain * dt;
  }
  if (player.warmth > PLAYER.maxWarmth) player.warmth = PLAYER.maxWarmth;
  if (player.warmth < 0) player.warmth = 0;

  if (player.hunger <= 0) {
    player.health -= PLAYER.starveDrain * dt;
    if (Math.random() < dt * 0.25) events.push('starving');
  }
  if (player.warmth <= 0) {
    player.health -= PLAYER.freezeDrain * dt;
    if (Math.random() < dt * 0.25) events.push('freezing');
  }
  if (player.hunger > 55 && player.warmth > 55 && player.health > 0 && player.health < PLAYER.maxHealth) {
    player.health += PLAYER.regenRate * dt;
  }
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
    events.push('died');
  }
  return events;
}

export function addItem(player, id, n) {
  player.inv[id] = (player.inv[id] || 0) + n;
}

export function hasCost(player, cost) {
  return Object.entries(cost).every(([id, n]) => (player.inv[id] || 0) >= n);
}

export function spendCost(player, cost) {
  for (const [id, n] of Object.entries(cost)) player.inv[id] -= n;
}

// Gather the nearest node in range. Returns a log line or null.
export function tryGather(player, world, sfx) {
  if (player.gatherTimer > 0 || player.attackTimer > 0 || player.dead) return null;
  const node = nearestNode(world, player.x, player.y, PLAYER.interactRange);
  if (!node) return null;
  player.gatherTimer = PLAYER.gatherCooldown / (player.inv.axe > 0 ? 2 : 1);
  player.swing = 1;
  player.swingKind = node.kind === 'rock' ? 'mine' : node.kind === 'tree' ? 'chop' : 'pick';
  node.shake = 1;
  node.hits -= 1;
  if (node.kind === 'tree') sfx.chop();
  else if (node.kind === 'rock') sfx.mine();
  else sfx.pick();
  if (node.hits > 0) return null;
  // Node exhausted: pay out its yield, then hide it (bushes/fibre regrow).
  const def = NODE[node.kind];
  for (const [id, n] of Object.entries(def.yield)) addItem(player, id, n);
  node.gone = true;
  node.regrowIn = def.regrow || 0;
  if (!def.regrow) node.hits = node.maxHits;
  const got = Object.entries(def.yield).map(([id, n]) => `+${n} ${id}`).join(', ');
  return `${def.name}: ${got}`;
}

// Attack the nearest wolf in range (mouse click). Returns 'hit' / 'kill' / null.
export function tryAttack(player, wolves, sfx) {
  if (player.attackTimer > 0 || player.dead) return null;
  let best = null, bestD = PLAYER.attackRange + (player.inv.spear > 0 ? 26 : 0);
  for (const w of wolves) {
    const d = Math.hypot(w.x - player.x, w.y - player.y);
    if (d < bestD) { best = w; bestD = d; }
  }
  if (!best) return null;
  player.attackTimer = PLAYER.attackCooldown;
  player.swing = 1;
  player.swingKind = 'swing';
  const dmg = player.inv.spear > 0 ? 22 : 12;
  best.health -= dmg;
  best.hurtFlash = 1;
  best.x += ((best.x - player.x) / (bestD || 1)) * 14;
  best.y += ((best.y - player.y) / (bestD || 1)) * 14;
  sfx.hit();
  if (best.health <= 0) {
    best.dead = true;
    player.kills += 1;
    addItem(player, 'meat', WOLF.meatDrop);
    return 'kill';
  }
  return 'hit';
}

export function eatBestFood(player, sfx) {
  if (player.dead) return null;
  const order = ['cooked', 'berry', 'meat'];
  for (const id of order) {
    if ((player.inv[id] || 0) > 0) {
      player.inv[id] -= 1;
      const f = FOOD[id];
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + f.hunger);
      player.health = Math.min(PLAYER.maxHealth, player.health + f.health);
      sfx.eat();
      return `Ate ${f.label} (+${f.hunger} hunger)`;
    }
  }
  return 'Nothing to eat — gather berries or hunt.';
}

export function cookMeat(player, world, sfx) {
  if (player.dead) return null;
  const fire = nearestBuilding(world, player.x, player.y, PLAYER.fireRadius, 'campfire');
  if (!fire) return 'No campfire nearby — build one first (key 1).';
  if ((player.inv.meat || 0) <= 0) return 'No raw meat to cook — hunt a wolf at night.';
  player.inv.meat -= 1;
  addItem(player, 'cooked', 1);
  sfx.cook();
  return 'Cooked a roast over the campfire (+34 hunger).';
}

export function nearestFire(player, world) {
  return nearestBuilding(world, player.x, player.y, PLAYER.fireRadius, 'campfire');
}

export function inShelter(player, world) {
  return !!nearestBuilding(world, player.x, player.y, 60, 'shelter');
}
