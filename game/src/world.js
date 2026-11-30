// Ember Isle — world.js
// The island itself: tile terrain, resource nodes, placed buildings, and the
// queries the game needs (walkable? what's under the cursor? nearest node?).

import { TILE, WORLD_W, WORLD_H, T, NODE } from './config.js';
import { makeRng, hash2, range } from './random.js';

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const cx = WORLD_W / 2, cy = WORLD_H / 2;

  // Island shape: radial falloff with wobbly edges, plus a pond or two.
  const ponds = [];
  for (let i = 0; i < 2; i++) {
    ponds.push({ x: range(rng, 12, WORLD_W - 12), y: range(rng, 12, WORLD_H - 12), r: range(rng, 4, 6.5) });
  }
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const dx = (x - cx) / (WORLD_W / 2), dy = (y - cy) / (WORLD_H / 2);
      const d = Math.sqrt(dx * dx + dy * dy);
      const wobble = 0.10 * Math.sin(x * 0.55 + seed) + 0.08 * Math.cos(y * 0.7 + seed * 2);
      let t = T.GRASS;
      if (d + wobble > 0.98) t = T.WATER;
      else if (d + wobble > 0.86) t = T.SAND;
      else if (hash2(x, y) < 0.30) t = T.FOREST;
      else if (hash2(x + 40, y + 40) < 0.05) t = T.ROCK;
      for (const p of ponds) {
        const pd = Math.hypot(x - p.x, y - p.y);
        if (pd < p.r) t = T.WATER;
        else if (pd < p.r + 1.2 && t !== T.WATER) t = T.SAND;
      }
      tiles[y * WORLD_W + x] = t;
    }
  }

  // Resource nodes on land.
  const nodes = [];
  const tryPlace = (kind, count, terrainOk) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = Math.floor(range(rng, 3, WORLD_W - 3));
      const y = Math.floor(range(rng, 3, WORLD_H - 3));
      const t = tiles[y * WORLD_W + x];
      if (!terrainOk.includes(t)) continue;
      if (nodes.some((n) => Math.hypot(n.tx - x, n.ty - y) < 1.6)) continue;
      nodes.push({
        kind, tx: x, ty: y,
        x: (x + 0.5) * TILE, y: (y + 0.5) * TILE,
        hits: NODE[kind].hits, maxHits: NODE[kind].hits,
        shake: 0, regrowIn: 0, gone: false,
        variant: hash2(x * 3, y * 7),
      });
      placed++;
    }
  };
  tryPlace('tree', 90, [T.FOREST, T.GRASS]);
  tryPlace('rock', 46, [T.GRASS, T.ROCK, T.FOREST]);
  tryPlace('bush', 34, [T.GRASS, T.FOREST]);
  tryPlace('fibre', 44, [T.GRASS, T.SAND]);

  return {
    seed, tiles, nodes,
    buildings: [], // {kind:'campfire'|'shelter', x, y, lit}
    // A campfire the player starts near is placed by main.js, not here.
  };
}

export function tileAt(world, px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return T.WATER;
  return world.tiles[ty * WORLD_W + tx];
}

export function isWalkable(world, px, py) {
  return tileAt(world, px, py) !== T.WATER;
}

// True when a circle of radius r at (px,py) touches no water tile.
export function circleWalkable(world, px, py, r) {
  for (const [ox, oy] of [[-r, 0], [r, 0], [0, -r], [0, r], [-r * 0.7, -r * 0.7], [r * 0.7, r * 0.7]]) {
    if (!isWalkable(world, px + ox, py + oy)) return false;
  }
  return true;
}

export function nearestNode(world, px, py, maxDist) {
  let best = null, bestD = maxDist;
  for (const n of world.nodes) {
    if (n.gone) continue;
    const d = Math.hypot(n.x - px, n.y - py);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

export function nearestBuilding(world, px, py, maxDist, kind) {
  let best = null, bestD = maxDist;
  for (const b of world.buildings) {
    if (kind && b.kind !== kind) continue;
    const d = Math.hypot(b.x - px, b.y - py);
    if (d < bestD) { best = b; bestD = d; }
  }
  return best;
}

export function placeBuilding(world, kind, px, py) {
  const b = { kind, x: px, y: py, lit: kind === 'campfire', born: performance.now() };
  world.buildings.push(b);
  return b;
}

// Regrow bushes and fibre grass over time.
export function updateWorld(world, dt) {
  for (const n of world.nodes) {
    if (n.gone && NODE[n.kind].regrow) {
      n.regrowIn -= dt;
      if (n.regrowIn <= 0) {
        n.gone = false;
        n.hits = n.maxHits;
      }
    }
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt * 6);
  }
}
