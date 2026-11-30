// Ember Isle — crafting.js
// Recipes and building: what a recipe costs, whether the player can afford
// it, and placing a campfire or shelter on a nearby tile.

import { RECIPES, TILE, T } from './config.js';
import { hasCost, spendCost, addItem } from './player.js';
import { placeBuilding, tileAt } from './world.js';

export const PLACEABLE = ['campfire', 'shelter'];

// Try to start crafting `id`. Tools are instant; buildings enter "place"
// mode and the game waits for the player to click a nearby tile.
// Returns { ok, message, placing } — placing is the recipe id while aiming.
export function startCraft(player, id, sfx) {
  const recipe = RECIPES[id];
  if (!recipe) return { ok: false, message: 'Unknown recipe.' };
  if ((id === 'axe' || id === 'spear') && (player.inv[id] || 0) > 0) {
    return { ok: false, message: `You already carry a ${recipe.label}.` };
  }
  if (!hasCost(player, recipe.cost)) {
    const need = Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ');
    return { ok: false, message: `Need ${need} for a ${recipe.label}.` };
  }
  if (PLACEABLE.includes(id)) {
    sfx.craft();
    return { ok: true, placing: id, message: `Click a spot nearby to place the ${recipe.label}.` };
  }
  spendCost(player, recipe.cost);
  addItem(player, id, 1);
  sfx.craft();
  return { ok: true, message: `Crafted a ${recipe.label}! ${recipe.desc}` };
}

// Finish placing a building at world coordinates (wx, wy).
export function finishPlacement(world, player, placing, wx, wy, sfx) {
  const recipe = RECIPES[placing];
  const dx = wx - player.x, dy = wy - player.y;
  if (Math.hypot(dx, dy) > 150) return { ok: false, message: 'Too far away — place it closer to you.' };
  if (tileAt(world, wx, wy) === T.WATER) return { ok: false, message: 'Cannot build on water.' };
  if (world.buildings.some((b) => Math.hypot(b.x - wx, b.y - wy) < TILE * 1.4)) {
    return { ok: false, message: 'Too close to another building.' };
  }
  spendCost(player, recipe.cost);
  placeBuilding(world, placing, wx, wy);
  sfx.build();
  return { ok: true, message: `${recipe.label} built! ${recipe.desc}` };
}
