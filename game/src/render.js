// Ember Isle — render.js
// Drawing the island: tiles, trees, rocks, bushes, buildings, the castaway,
// the wolves, campfire light, day/night and rain. The HUD lives in the DOM
// (crisp bars and buttons); this module updates it from game state.

import { TILE, WORLD_W, WORLD_H, T, ITEMS, RECIPES, FOOD } from './config.js';
import { hash2 } from './random.js';

const TILE_COLORS = {
  [T.WATER]: ['#2a6f8e', '#2f7a9c'],
  [T.SAND]: ['#d9c48a', '#d2bd80'],
  [T.GRASS]: ['#5da24a', '#55a047'],
  [T.FOREST]: ['#3f7d3a', '#387233'],
  [T.ROCK]: ['#8a8d90', '#82868a'],
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

function shade(hex, f) {
  // Darken a #rrggbb colour by factor f (0..1).
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const m = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

// timeOfDay 0..1: 0 = dawn, 0.25 = noon, 0.5 = dusk, 0.75 = midnight.
// Returns { light: 0..1 (1 = full daylight), sky: overlay colour }.
export function daylight(timeOfDay, stormActive) {
  const t = timeOfDay;
  let light;
  if (t < 0.25) light = 0.45 + (t / 0.25) * 0.55; // dawn -> noon
  else if (t < 0.5) light = 1 - ((t - 0.25) / 0.25) * 0.45; // noon -> dusk
  else if (t < 0.75) light = 0.55 - ((t - 0.5) / 0.25) * 0.40; // dusk -> midnight
  else light = 0.15 + ((t - 0.75) / 0.25) * 0.30; // midnight -> dawn
  if (stormActive) light *= 0.62;
  return { light, isNight: t >= 0.5 && t < 0.92 };
}

export function drawWorld(r, game, now) {
  const { canvas, ctx } = r;
  const { world, player, wolves, timeOfDay, storm } = game;
  const { light, isNight } = daylight(timeOfDay, storm.active);

  const camX = Math.max(0, Math.min(worldWidthPx(world) - canvas.width, player.x - canvas.width / 2));
  const camY = Math.max(0, Math.min(worldHeightPx(world) - canvas.height, player.y - canvas.height / 2));
  game.camera = { x: camX, y: camY };
  ctx.save();
  ctx.translate(-camX, -camY);

  // Tiles.
  const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(WORLD_W - 1, Math.ceil((camX + canvas.width) / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(WORLD_H - 1, Math.ceil((camY + canvas.height) / TILE));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = world.tiles[ty * WORLD_W + tx];
      const v = hash2(tx, ty);
      const colors = TILE_COLORS[t];
      ctx.fillStyle = colors[v < 0.5 ? 0 : 1];
      ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
      if (t === T.WATER) {
        // Animated wave sparkles.
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        const wx = tx * TILE + ((v * 997 + now * 0.02) % 26);
        ctx.fillRect(wx, ty * TILE + 8 + v * 14, 8, 2);
      } else if (t === T.GRASS || t === T.FOREST) {
        // Grass tufts.
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        const gx = tx * TILE + 6 + v * 18, gy = ty * TILE + 8 + ((v * 7) % 1) * 14;
        ctx.fillRect(gx, gy, 2, 5);
        ctx.fillRect(gx + 4, gy + 1, 2, 5);
      } else if (t === T.ROCK) {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.beginPath();
        ctx.arc(tx * TILE + 10 + v * 12, ty * TILE + 12 + v * 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Buildings (shelter under trees, campfire glows).
  for (const b of world.buildings) drawBuilding(ctx, b, now);

  // Resource nodes.
  for (const n of world.nodes) {
    if (n.gone) continue;
    if (n.x < camX - 60 || n.x > camX + canvas.width + 60 || n.y < camY - 60 || n.y > camY + canvas.height + 60) continue;
    drawNode(ctx, n, now);
  }

  // Wolves.
  for (const w of wolves) {
    if (!w.dead) drawWolf(ctx, w, now);
  }

  // Player.
  drawPlayer(ctx, player, now);

  // Placement ghost while aiming a building.
  if (game.placing) {
    const wx = game.mouseWorld.x, wy = game.mouseWorld.y;
    ctx.globalAlpha = 0.55;
    drawBuilding(ctx, { kind: game.placing, x: wx, y: wy, lit: game.placing === 'campfire' }, now);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx, wy, 40, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // ---- Light & weather overlays (screen space) ----
  // Day/night tint.
  const dark = 1 - light;
  if (dark > 0.02) {
    const warm = timeOfDay >= 0.5 && timeOfDay < 0.75 ? '18,14,44' : '8,10,34';
    ctx.fillStyle = `rgba(${warm},${(dark * 0.62).toFixed(3)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  // Campfire light holes (destination-out on a dark overlay is simpler: draw
  // radial gradients with 'lighter' after the tint).
  if (dark > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of world.buildings) {
      if (b.kind !== 'campfire' || !b.lit) continue;
      const sx = b.x - camX, sy = b.y - camY;
      const flicker = 150 + Math.sin(now * 0.012 + b.x) * 14 + Math.sin(now * 0.03) * 8;
      const g = ctx.createRadialGradient(sx, sy, 10, sx, sy, flicker);
      g.addColorStop(0, 'rgba(255,166,66,0.34)');
      g.addColorStop(0.55, 'rgba(255,120,40,0.12)');
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - flicker, sy - flicker, flicker * 2, flicker * 2);
    }
    ctx.restore();
  }
  // Lightning flash.
  if (storm.flash > 0) {
    ctx.fillStyle = `rgba(230,235,255,${(storm.flash * 0.25).toFixed(3)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  // Rain streaks.
  if (storm.active) {
    ctx.strokeStyle = 'rgba(180,200,230,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = (i * 137 + now * 0.9) % (canvas.width + 40);
      const ry = (i * 89 + now * 1.7) % (canvas.height + 30);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 14);
    }
    ctx.stroke();
  }
}

function worldWidthPx() { return WORLD_W * TILE; }
function worldHeightPx() { return WORLD_H * TILE; }

function drawNode(ctx, n, now) {
  const shakeX = n.shake > 0 ? Math.sin(now * 0.09) * 3 * n.shake : 0;
  const x = n.x + shakeX, y = n.y;
  if (n.kind === 'tree') {
    const h = n.hits / n.maxHits;
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x - 4, y - 2, 8, 16);
    const canopy = h > 0.66 ? '#2e6b2a' : h > 0.33 ? '#3a7a33' : '#4a8a3f';
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.arc(x, y - 16, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#35702f';
    ctx.beginPath();
    ctx.arc(x - 9, y - 8, 10, 0, Math.PI * 2);
    ctx.arc(x + 9, y - 8, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath();
    ctx.arc(x + 6, y - 22, 2.5, 0, Math.PI * 2);
    ctx.arc(x - 8, y - 14, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (n.kind === 'rock') {
    ctx.fillStyle = '#9aa0a3';
    ctx.beginPath();
    ctx.moveTo(x - 15, y + 8);
    ctx.lineTo(x - 10, y - 12);
    ctx.lineTo(x + 4, y - 16);
    ctx.lineTo(x + 15, y - 2);
    ctx.lineTo(x + 10, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7d8387';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 12);
    ctx.lineTo(x + 4, y - 16);
    ctx.lineTo(x + 8, y - 4);
    ctx.lineTo(x - 6, y - 2);
    ctx.closePath();
    ctx.fill();
  } else if (n.kind === 'bush') {
    ctx.fillStyle = '#2f6b2e';
    ctx.beginPath();
    ctx.arc(x - 8, y + 2, 9, 0, Math.PI * 2);
    ctx.arc(x + 7, y, 10, 0, Math.PI * 2);
    ctx.arc(x, y - 7, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5d7a';
    for (const [bx, by] of [[-8, -2], [7, -4], [0, 4], [-2, -8]]) {
      ctx.beginPath();
      ctx.arc(x + bx, y + by, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (n.kind === 'fibre') {
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      const gx = x + i * 5;
      ctx.moveTo(gx, y + 8);
      ctx.quadraticCurveTo(gx + i * 2, y - 6, gx + i * 4, y - 12 - Math.abs(i));
    }
    ctx.stroke();
  }
}

function drawBuilding(ctx, b, now) {
  if (b.kind === 'campfire') {
    ctx.fillStyle = '#6f6f6f';
    ctx.beginPath();
    ctx.arc(b.x, b.y + 4, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a8d90';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 11, b.y + 4 + Math.sin(a) * 6, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.lit) {
      const f = 1 + Math.sin(now * 0.02 + b.x) * 0.15;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(b.x - 8 * f, b.y + 2);
      ctx.quadraticCurveTo(b.x - 6 * f, b.y - 16 * f, b.x, b.y - 20 * f);
      ctx.quadraticCurveTo(b.x + 6 * f, b.y - 16 * f, b.x + 8 * f, b.y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd23d';
      ctx.beginPath();
      ctx.moveTo(b.x - 4.5 * f, b.y + 2);
      ctx.quadraticCurveTo(b.x - 3 * f, b.y - 9 * f, b.x, b.y - 12 * f);
      ctx.quadraticCurveTo(b.x + 3 * f, b.y - 9 * f, b.x + 4.5 * f, b.y + 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (b.kind === 'shelter') {
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.moveTo(b.x - 26, b.y + 12);
    ctx.lineTo(b.x, b.y - 24);
    ctx.lineTo(b.x + 26, b.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8f6d42';
    ctx.beginPath();
    ctx.moveTo(b.x - 26, b.y + 12);
    ctx.lineTo(b.x, b.y - 24);
    ctx.lineTo(b.x + 8, b.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b1d12';
    ctx.beginPath();
    ctx.moveTo(b.x - 8, b.y + 12);
    ctx.lineTo(b.x, b.y - 6);
    ctx.lineTo(b.x + 8, b.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5d4426';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x - 26, b.y + 12);
    ctx.lineTo(b.x, b.y - 24);
    ctx.lineTo(b.x + 26, b.y + 12);
    ctx.stroke();
  }
}

function drawPlayer(ctx, p, now) {
  const bob = p.moving ? Math.sin(now * 0.025) * 2 : 0;
  const flash = p.hurtFlash > 0;
  ctx.save();
  if (flash) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(now * 0.1);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body (tunic).
  ctx.fillStyle = '#c96f2e';
  ctx.beginPath();
  ctx.arc(p.x, p.y + 2 + bob * 0.4, 11, 0, Math.PI * 2);
  ctx.fill();
  // Head.
  ctx.fillStyle = '#f0c08a';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 10 + bob * 0.4, 8, 0, Math.PI * 2);
  ctx.fill();
  // Straw hat.
  ctx.fillStyle = '#e0b84f';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 14 + bob * 0.4, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c99a2e';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 15 + bob * 0.4, 6, Math.PI, 0);
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(p.x - 3 + p.face * 1.5, p.y - 10 + bob * 0.4, 1.3, 0, Math.PI * 2);
  ctx.arc(p.x + 3 + p.face * 1.5, p.y - 10 + bob * 0.4, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // Tool in hand while swinging.
  if (p.swing > 0) {
    const ang = -0.9 + (1 - p.swing) * 1.9;
    const hx = p.x + p.face * 12, hy = p.y + 2;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(p.face * ang);
    ctx.strokeStyle = p.swingKind === 'mine' ? '#8a8d90' : '#7a5a34';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(p.face * 10, -14);
    ctx.stroke();
    ctx.fillStyle = p.swingKind === 'mine' ? '#b9bec2' : '#c9ccd0';
    ctx.beginPath();
    ctx.arc(p.face * 11, -15, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawWolf(ctx, w, now) {
  const bob = Math.sin(now * 0.03 + w.phase) * 1.5;
  ctx.save();
  if (w.hurtFlash > 0) ctx.globalAlpha = 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + 10, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = '#3a3f4a';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + bob * 0.3, 16, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head.
  const hx = w.x + w.face * 15;
  ctx.beginPath();
  ctx.arc(hx, w.y - 4 + bob * 0.3, 8, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.moveTo(hx - 5, w.y - 9);
  ctx.lineTo(hx - 7, w.y - 16);
  ctx.lineTo(hx - 1, w.y - 11);
  ctx.moveTo(hx + 5, w.y - 9);
  ctx.lineTo(hx + 7, w.y - 16);
  ctx.lineTo(hx + 1, w.y - 11);
  ctx.fill();
  // Snout.
  ctx.fillStyle = '#2c3038';
  ctx.beginPath();
  ctx.ellipse(hx + w.face * 7, w.y - 2, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Glowing eyes.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(hx + w.face * 3, w.y - 6, 1.8, 0, Math.PI * 2);
  ctx.arc(hx + w.face * 3, w.y - 2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w.x - w.face * 15, w.y);
  ctx.quadraticCurveTo(w.x - w.face * 24, w.y - 6, w.x - w.face * 20, w.y - 12);
  ctx.stroke();
  // Health bar when hurt.
  if (w.health < w.maxHealth) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w.x - 14, w.y - 24, 28, 4);
    ctx.fillStyle = '#ff5040';
    ctx.fillRect(w.x - 14, w.y - 24, 28 * (w.health / w.maxHealth), 4);
  }
  ctx.restore();
}

// ---- HUD (DOM) ----

export function updateHud(game) {
  const { player, day, timeOfDay, storm, placing } = game;
  const setBar = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.style.width = `${Math.max(0, Math.min(100, v))}%`;
  };
  setBar('bar-health', player.health);
  setBar('bar-hunger', player.hunger);
  setBar('bar-warmth', player.warmth);
  const setText = (id, t) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t;
  };
  setText('val-health', `${Math.ceil(player.health)}`);
  setText('val-hunger', `${Math.ceil(player.hunger)}`);
  setText('val-warmth', `${Math.ceil(player.warmth)}`);
  setText('hud-day', `Day ${day}`);
  const hours = Math.floor(((timeOfDay * 24) + 6) % 24);
  const mins = Math.floor((((timeOfDay * 24) + 6) % 1) * 60);
  setText('hud-clock', `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);
  const { isNight } = daylight(timeOfDay, storm.active);
  setText('hud-phase', storm.active ? '⛈ Storm' : isNight ? '☾ Night' : '☀ Day');
  setText('hud-wolves', game.wolves.length > 0 ? `🐺 ${game.wolves.filter((w) => !w.dead).length} wolves near` : '');
  setText('hud-hint', placing ? `Placing ${RECIPES[placing].label} — click a spot near you (Esc to cancel)` : game.hint || '');
  // Inventory slots.
  for (const item of ITEMS) {
    const n = player.inv[item.id] || 0;
    const el = document.getElementById(`inv-${item.id}`);
    if (el) {
      el.querySelector('.inv-count').textContent = n;
      el.classList.toggle('empty', n === 0);
    }
  }
  // Craft buttons: enabled when affordable.
  for (const [id, recipe] of Object.entries(RECIPES)) {
    const btn = document.getElementById(`craft-${id}`);
    if (!btn) continue;
    const afford = Object.entries(recipe.cost).every(([k, n]) => (player.inv[k] || 0) >= n);
    btn.classList.toggle('cant', !afford);
    btn.classList.toggle('active', placing === id);
  }
}

export function pushLog(game, text) {
  const log = document.getElementById('log');
  if (!log) return;
  const div = document.createElement('div');
  div.textContent = text;
  log.prepend(div);
  while (log.children.length > 6) log.removeChild(log.lastChild);
  game.logLines = (game.logLines || []).concat(text).slice(-20);
}

export function showToast(text) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  window.clearTimeout(el._t);
  el._t = window.setTimeout(() => el.classList.remove('show'), 2600);
}
