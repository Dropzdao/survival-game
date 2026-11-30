// Ember Isle — enemies.js
// The night threat: shadow wolves that hunt the player after dark, and the
// storm that rolls in with cold rain and lightning.

import { WOLF, STORM, TILE, WORLD_W, WORLD_H } from './config.js';
import { makeRng, range } from './random.js';
import { isWalkable } from './world.js';

export function createWolf(x, y) {
  return {
    x, y, vx: 0, vy: 0, face: 1,
    health: WOLF.health, maxHealth: WOLF.health,
    attackTimer: 0, hurtFlash: 0, dead: false,
    growled: false,
    phase: Math.random() * Math.PI * 2,
  };
}

export function spawnNightWolves(world, player, night, rng) {
  const count = WOLF.countForNight(night);
  const wolves = [];
  for (let i = 0; i < count; i++) {
    // Spawn off-screen-ish, on land, away from the player.
    let x = 0, y = 0, guard = 0;
    do {
      const ang = rng() * Math.PI * 2;
      const dist = range(rng, 420, 620);
      x = player.x + Math.cos(ang) * dist;
      y = player.y + Math.sin(ang) * dist;
      guard++;
    } while (guard < 30 && (!isWalkable(world, x, y) || Math.hypot(x - player.x, y - player.y) < 380));
    wolves.push(createWolf(x, y));
  }
  return wolves;
}

// One wolf step: stalk the player, keep out of campfire light, bite in range.
// Returns 'bite' when it lands a hit.
export function updateWolf(wolf, player, world, dt, sfx) {
  if (wolf.dead) return null;
  wolf.attackTimer = Math.max(0, wolf.attackTimer - dt);
  wolf.hurtFlash = Math.max(0, wolf.hurtFlash - dt * 4);
  const dx = player.x - wolf.x, dy = player.y - wolf.y;
  const d = Math.hypot(dx, dy) || 1;

  // Fire keeps them at bay: circle the fire's edge instead of closing in.
  let fireNear = null;
  for (const b of world.buildings) {
    if (b.kind === 'campfire' && b.lit && Math.hypot(b.x - wolf.x, b.y - wolf.y) < WOLF.fireKeepOut) {
      fireNear = b;
      break;
    }
  }
  let mx = dx / d, my = dy / d;
  if (fireNear) {
    const fx = wolf.x - fireNear.x, fy = wolf.y - fireNear.y;
    const fd = Math.hypot(fx, fy) || 1;
    // Strafe around the fire while still shadowing the player.
    mx = (dx / d) * 0.25 + (fx / fd) * 0.9;
    my = (dy / d) * 0.25 + (fy / fd) * 0.9;
    const ml = Math.hypot(mx, my) || 1;
    mx /= ml; my /= ml;
  }
  if (d < 260 && !wolf.growled) {
    wolf.growled = true;
    sfx.growl();
  }
  const speed = WOLF.speed * (d > 200 ? 1.15 : 1);
  const nx = wolf.x + mx * speed * dt;
  const ny = wolf.y + my * speed * dt;
  if (isWalkable(world, nx, wolf.y)) wolf.x = nx;
  if (isWalkable(world, wolf.x, ny)) wolf.y = ny;
  if (mx !== 0) wolf.face = mx > 0 ? 1 : -1;

  if (d < WOLF.attackRange + 8 && wolf.attackTimer <= 0 && !player.dead) {
    wolf.attackTimer = WOLF.attackCooldown;
    player.health -= WOLF.damage;
    player.hurtFlash = 1;
    sfx.bite();
    return 'bite';
  }
  return null;
}

// ---- Storms ----

export function createStorm(rng) {
  return {
    active: false,
    timer: range(rng, 40, 90), // seconds until the next storm
    duration: 0,
    flash: 0, // lightning flash 0..1
    flashTimer: 0,
  };
}

export function updateStorm(storm, dt, rng) {
  if (!storm.active) {
    storm.timer -= dt;
    if (storm.timer <= 0) {
      storm.active = true;
      storm.duration = range(rng, STORM.minDuration, STORM.maxDuration);
      storm.flashTimer = 2;
      return 'storm-start';
    }
    return null;
  }
  storm.duration -= dt;
  storm.flashTimer -= dt;
  if (storm.flashTimer <= 0) {
    storm.flash = 1;
    storm.flashTimer = range(rng, 4, 9);
  }
  storm.flash = Math.max(0, storm.flash - dt * 2.2);
  if (storm.duration <= 0) {
    storm.active = false;
    storm.timer = range(rng, 55, 110);
    return 'storm-end';
  }
  return null;
}
