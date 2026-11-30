// Ember Isle — config.js
// Every tunable number of the game in one place: world size, day length,
// drain rates, gather yields and crafting recipes.

export const TILE = 32;
export const WORLD_W = 72;
export const WORLD_H = 72;

// One full day (dawn to dawn) in seconds of real time.
export const DAY_LENGTH = 150;
export const DAY_START = 0.30; // time-of-day the game opens at (0..1, 0 = dawn)

// Terrain ids.
export const T = { WATER: 0, SAND: 1, GRASS: 2, FOREST: 3, ROCK: 4 };

// Player stats.
export const PLAYER = {
  speed: 148,
  radius: 13,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  // Hunger drains this much per second (faster at night).
  hungerDrain: 0.55,
  hungerDrainNight: 0.95,
  // Warmth drains at night and in rain, regained near a lit campfire.
  warmthDrainNight: 1.6,
  warmthDrainRain: 1.1,
  warmthRegenFire: 6.0,
  fireRadius: 170,
  // Health drains when starving or freezing, regens slowly when fed + warm.
  starveDrain: 2.2,
  freezeDrain: 2.6,
  regenRate: 1.4,
  interactRange: 78,
  attackRange: 62,
  attackCooldown: 0.42,
  gatherCooldown: 0.38,
};

// Resource nodes.
export const NODE = {
  tree: { hits: 3, yield: { wood: 2 }, name: 'Ember Pine' },
  rock: { hits: 4, yield: { stone: 2 }, name: 'Grey Rock' },
  bush: { hits: 1, yield: { berry: 3 }, name: 'Glowberry Bush', regrow: 45 },
  fibre: { hits: 1, yield: { fibre: 2 }, name: 'Fibre Grass', regrow: 30 },
};

// Crafting recipes. cost is spent from the inventory; buildings are placed
// by clicking a nearby tile, tools are crafted instantly into the inventory.
export const RECIPES = {
  campfire: {
    label: 'Campfire', key: '1',
    cost: { wood: 5, stone: 3 },
    desc: 'Light, warmth, cooks meat. Wolves keep their distance.',
  },
  shelter: {
    label: 'Shelter', key: '2',
    cost: { wood: 8, fibre: 4 },
    desc: 'Rest here at night: slow heal, blocks the rain.',
  },
  axe: {
    label: 'Axe', key: '3',
    cost: { wood: 2, stone: 2 },
    desc: 'Gather twice as fast. One axe is enough.',
  },
  spear: {
    label: 'Spear', key: '4',
    cost: { wood: 3, stone: 1 },
    desc: 'Hit harder and further. One spear is enough.',
  },
};

// Food values: hunger restored when eaten.
export const FOOD = {
  berry: { hunger: 14, health: 2, label: 'Glowberry' },
  meat: { hunger: 10, health: 0, label: 'Raw Meat', cookable: true },
  cooked: { hunger: 34, health: 8, label: 'Roast Meat' },
};

// Wolves: the night threat.
export const WOLF = {
  speed: 108,
  radius: 13,
  health: 30,
  damage: 9,
  attackCooldown: 1.1,
  attackRange: 30,
  // How many wolves at once, by night number.
  countForNight: (night) => Math.min(2 + night, 6),
  // Wolves will not come closer than this to a lit campfire.
  fireKeepOut: 150,
  meatDrop: 2,
};

// Weather: a storm rolls in now and then.
export const STORM = {
  chancePerSecond: 0.004,
  minDuration: 25,
  maxDuration: 50,
  // Rain also cools you; see PLAYER.warmthDrainRain.
};

// Inventory display order and labels.
export const ITEMS = [
  { id: 'wood', label: 'Wood' },
  { id: 'stone', label: 'Stone' },
  { id: 'fibre', label: 'Fibre' },
  { id: 'berry', label: 'Berries' },
  { id: 'meat', label: 'Raw Meat' },
  { id: 'cooked', label: 'Roast' },
  { id: 'axe', label: 'Axe' },
  { id: 'spear', label: 'Spear' },
];
