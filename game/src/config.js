// Emberwild — tuning numbers and palette in one place.
// A top-down survival game on a fixed 1280x720 field: gather by day, build a
// campfire before dark, keep the wolves out, survive to the dawn of Day 4.
// The renderer scales the field to the window, so no rule depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day (light) plus one full night (dark), in seconds. */
export const DAY_LENGTH = 45;
export const NIGHT_LENGTH = 30;
/** Survive this many full day/night cycles: dawn of Day 4 is the win. */
export const DAYS_TO_WIN = 3;

export const PLAYER = {
  radius: 16,
  speed: 205,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second; at 0 hunger the player starves. */
  hungerDrain: 0.5,
  /** Health lost per second while starving. */
  starveDamage: 2,
  /** Health regained per second while warm beside a lit campfire. */
  warmthHeal: 1.5,
  /** Reach for gathering a node. */
  gatherReach: 72,
  /** Reach of one axe swing. */
  attackReach: 62,
  attackDamage: 10,
  attackCooldown: 0.4,
  eatCooldown: 0.5,
};

export const NODE = {
  TREE: 0,
  ROCK: 1,
  BUSH: 2,
  /** Harvests a node holds before it is spent (it regrows after REGROW seconds). */
  stock: { 0: 3, 1: 2, 2: 3 },
  /** What one harvest yields. */
  yield: {
    0: { wood: 3 },
    1: { stone: 2 },
    2: { berry: 2 },
  },
  regrowSeconds: 45,
  /** How many of each node the world starts with. */
  counts: { 0: 9, 1: 7, 2: 8 },
};

/** Building costs, in inventory units. */
export const BUILD = {
  CAMPFIRE: { wood: 5, stone: 3 },
  WALL: { wood: 4 },
  TORCH: { wood: 2 },
};

export const CAMPFIRE = {
  lightRadius: 190,
  /** Wolves never step inside a campfire's light. */
  size: 26,
};

export const TORCH = { lightRadius: 130 };

export const WALL = { size: 48 };

export const WOLF = {
  radius: 15,
  speed: 148,
  maxHealth: 20,
  biteDamage: 8,
  biteCooldown: 1.2,
  /** Distance at which a wolf starts chasing the player. */
  chaseRadius: 300,
  /** Distance at which a wolf bites. */
  biteRadius: 30,
  /** Wolves spawned at each nightfall: 1 + the day number. */
  baseSpawn: 1,
};

export const BERRY_FOOD = 30;

export const PALETTE = {
  backdrop: '#0d1420',
  skyDay: '#8ec9ee',
  skyDusk: '#e8915a',
  skyNight: '#0b1026',
  groundDay: '#5da24a',
  groundDusk: '#6b7a3f',
  groundNight: '#1d2b22',
  groundEdge: '#3d6b34',
  treeTrunk: '#6b4423',
  treeCanopy: '#2e7d32',
  treeCanopyDark: '#1b4d22',
  rock: '#8d99a6',
  rockDark: '#5c6670',
  bush: '#388e3c',
  berry: '#e53935',
  player: '#f2c94c',
  playerDark: '#c98f2b',
  wolf: '#7a8288',
  wolfDark: '#4a4f54',
  wolfEye: '#ff5252',
  fireCore: '#ffdf6b',
  fireMid: '#ff8f2b',
  fireEdge: '#e53935',
  wall: '#8d6e3f',
  wallDark: '#6d5430',
  panel: 'rgba(16, 22, 34, 0.88)',
  text: '#f4f1e6',
  muted: '#b9c2cc',
  health: '#e5534b',
  hunger: '#f2a03d',
  night: 'rgba(5, 8, 24, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberwild.best';
