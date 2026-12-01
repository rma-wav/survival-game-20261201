// Emberwild's rules and state, with no drawing and no browser in it: the player,
// the gatherable nodes, the campfires and walls the player builds, the wolves,
// the day/night clock, health and hunger. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.
//
// Win: live to the dawn of Day 4 (DAYS_TO_WIN full day/night cycles).
// Lose: health reaches 0.

import {
  BERRY_FOOD, BUILD, CAMPFIRE, DAY_LENGTH, DAYS_TO_WIN, FIELD, NIGHT_LENGTH,
  NODE, PLAYER, STEP, TORCH, WALL, WOLF,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_EAT = 4;
export const EVENT_HIT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_DAWN = 32;
export const EVENT_NIGHTFALL = 64;
export const EVENT_WIN = 128;
export const EVENT_OVER = 256;

const CYCLE = DAY_LENGTH + NIGHT_LENGTH;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

/** True when (x, y) sits inside any campfire's light. */
function inFirelight(state, x, y) {
  for (let i = 0; i < state.campfires.length; i += 1) {
    const fire = state.campfires[i];
    if (distance(x, y, fire.x, fire.y) < CAMPFIRE.lightRadius) return true;
  }
  return false;
}

/** Push a circle out of a wall's square, axis by axis. Returns the corrected position. */
function pushOutOfWalls(state, x, y, radius) {
  let px = x;
  let py = y;
  for (let i = 0; i < state.walls.length; i += 1) {
    const w = state.walls[i];
    const half = WALL.size / 2;
    const nearestX = clamp(px, w.x - half, w.x + half);
    const nearestY = clamp(py, w.y - half, w.y + half);
    const dx = px - nearestX;
    const dy = py - nearestY;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius) continue;
    if (d2 === 0) {
      py = w.y - half - radius;
      continue;
    }
    const d = Math.sqrt(d2);
    px = nearestX + (dx / d) * radius;
    py = nearestY + (dy / d) * radius;
  }
  return { x: px, y: py };
}

/**
 * The world for one seed. reset() re-seeds the generator, so the same seed
 * always builds the same world — in the browser, in the headless check, on a
 * restart after game over — and a staged screenshot is the world the check won.
 */
export function createWorld(seed) {
  let random = createRandom(seed);
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, radius: PLAYER.radius,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    attackCooldown: 0, eatCooldown: 0, facing: 1,
  };
  const inventory = { wood: 0, stone: 0, berry: 0 };
  const nodes = [];
  const campfires = [];
  const walls = [];
  const wolves = [];
  // Seeded decoration: grass tufts and pebbles the renderer draws, fixed per seed.
  const decor = [];
  const state = {
    player, inventory, nodes, campfires, walls, wolves, decor,
    time: 0, day: 1, isNight: false, won: false, over: false,
    gathered: { wood: 0, stone: 0, berry: 0 },
    built: { campfire: 0, wall: 0, torch: 0 },
    wolvesDrivenOff: 0, wolvesSlain: 0, eaten: 0,
    torch: false,
  };

  function scatter(kind, count, margin) {
    for (let i = 0; i < count; i += 1) {
      const node = {
        kind,
        x: margin + random() * (FIELD.width - margin * 2),
        y: 90 + random() * (FIELD.height - 90 - margin),
        stock: NODE.stock[kind],
        regrow: 0,
      };
      // Keep the spawn clearing free so the player never starts inside a tree.
      if (distance(node.x, node.y, FIELD.width / 2, FIELD.height / 2) < 90) {
        node.x = clamp(node.x + 140, margin, FIELD.width - margin);
      }
      nodes.push(node);
    }
  }

  function reset() {
    random = createRandom(seed);
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.attackCooldown = 0;
    player.eatCooldown = 0;
    player.facing = 1;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berry = 0;
    nodes.length = 0;
    campfires.length = 0;
    walls.length = 0;
    wolves.length = 0;
    decor.length = 0;
    state.time = 0;
    state.day = 1;
    state.isNight = false;
    state.won = false;
    state.over = false;
    state.gathered.wood = 0;
    state.gathered.stone = 0;
    state.gathered.berry = 0;
    state.built.campfire = 0;
    state.built.wall = 0;
    state.built.torch = 0;
    state.wolvesDrivenOff = 0;
    state.wolvesSlain = 0;
    state.eaten = 0;
    state.torch = false;
    scatter(NODE.TREE, NODE.counts[NODE.TREE], 60);
    scatter(NODE.ROCK, NODE.counts[NODE.ROCK], 60);
    scatter(NODE.BUSH, NODE.counts[NODE.BUSH], 60);
    for (let i = 0; i < 90; i += 1) {
      decor.push({
        x: random() * FIELD.width,
        y: 70 + random() * (FIELD.height - 70),
        kind: random() < 0.7 ? 0 : 1,
        size: 2 + random() * 3,
      });
    }
  }

  function nearestNode(maxReach) {
    let best = null;
    let bestDistance = maxReach;
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (node.stock <= 0) continue;
      const d = distance(player.x, player.y, node.x, node.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = node;
      }
    }
    return best;
  }

  function gather() {
    const node = nearestNode(PLAYER.gatherReach);
    if (node === null) return 0;
    node.stock -= 1;
    if (node.stock === 0) node.regrow = NODE.regrowSeconds;
    const gain = NODE.yield[node.kind];
    if (gain.wood) { inventory.wood += gain.wood; state.gathered.wood += gain.wood; }
    if (gain.stone) { inventory.stone += gain.stone; state.gathered.stone += gain.stone; }
    if (gain.berry) { inventory.berry += gain.berry; state.gathered.berry += gain.berry; }
    return EVENT_GATHER;
  }

  function canAfford(cost) {
    return inventory.wood >= (cost.wood ?? 0)
      && inventory.stone >= (cost.stone ?? 0)
      && inventory.berry >= (cost.berry ?? 0);
  }

  function pay(cost) {
    inventory.wood -= cost.wood ?? 0;
    inventory.stone -= cost.stone ?? 0;
    inventory.berry -= cost.berry ?? 0;
  }

  /** Build kind: 'campfire' | 'wall' | 'torch'. Campfire and wall go at the player's feet. */
  function build(kind) {
    if (kind === 'campfire') {
      if (!canAfford(BUILD.CAMPFIRE)) return 0;
      pay(BUILD.CAMPFIRE);
      campfires.push({ x: player.x, y: player.y + 30 });
      state.built.campfire += 1;
      return EVENT_BUILD;
    }
    if (kind === 'wall') {
      if (!canAfford(BUILD.WALL)) return 0;
      pay(BUILD.WALL);
      walls.push({ x: player.x, y: player.y + 34 });
      state.built.wall += 1;
      return EVENT_BUILD;
    }
    if (kind === 'torch') {
      if (state.torch || !canAfford(BUILD.TORCH)) return 0;
      pay(BUILD.TORCH);
      state.torch = true;
      state.built.torch += 1;
      return EVENT_BUILD;
    }
    return 0;
  }

  function eat() {
    if (player.eatCooldown > 0 || inventory.berry <= 0) return 0;
    if (player.hunger >= PLAYER.maxHunger) return 0;
    inventory.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + BERRY_FOOD);
    player.eatCooldown = PLAYER.eatCooldown;
    state.eaten += 1;
    return EVENT_EAT;
  }

  function attack() {
    if (player.attackCooldown > 0) return 0;
    player.attackCooldown = PLAYER.attackCooldown;
    let events = 0;
    for (let i = 0; i < wolves.length; i += 1) {
      const wolf = wolves[i];
      if (wolf.health <= 0) continue;
      if (distance(player.x, player.y, wolf.x, wolf.y) < PLAYER.attackReach + wolf.radius) {
        wolf.health -= PLAYER.attackDamage;
        if (wolf.health <= 0) {
          state.wolvesSlain += 1;
          events |= EVENT_WOLF_DOWN;
        }
      }
    }
    return events;
  }

  function spawnWolves() {
    const count = WOLF.baseSpawn + state.day;
    for (let i = 0; i < count; i += 1) {
      const edge = Math.floor(random() * 4);
      let x = 0;
      let y = 0;
      if (edge === 0) { x = random() * FIELD.width; y = 40; }
      else if (edge === 1) { x = random() * FIELD.width; y = FIELD.height - 40; }
      else if (edge === 2) { x = 40; y = random() * FIELD.height; }
      else { x = FIELD.width - 40; y = random() * FIELD.height; }
      wolves.push({
        x, y, radius: WOLF.radius, health: WOLF.maxHealth,
        state: 'prowl', biteCooldown: 0, targetX: x, targetY: y, retarget: 0,
      });
    }
  }

  function stepWolf(wolf, dt) {
    if (wolf.health <= 0) return;
    if (wolf.biteCooldown > 0) wolf.biteCooldown -= dt;
    const dPlayer = distance(wolf.x, wolf.y, player.x, player.y);
    const playerLit = inFirelight(state, player.x, player.y);
    // A wolf never steps into campfire light, and a lit player is not prey it can reach.
    // A torch only holds wolves off within its own small ring of light.
    const repelled = inFirelight(state, wolf.x, wolf.y)
      || (dPlayer < CAMPFIRE.lightRadius && inFirelight(state, player.x, player.y))
      || (state.torch && dPlayer < TORCH.lightRadius);
    let tx = wolf.x;
    let ty = wolf.y;
    if (repelled) {
      wolf.state = 'flee';
      // Run from the nearest fire.
      let fx = player.x;
      let fy = player.y;
      let nearest = Infinity;
      for (let i = 0; i < campfires.length; i += 1) {
        const d = distance(wolf.x, wolf.y, campfires[i].x, campfires[i].y);
        if (d < nearest) { nearest = d; fx = campfires[i].x; fy = campfires[i].y; }
      }
      const away = distance(wolf.x, wolf.y, fx, fy) || 1;
      tx = wolf.x + ((wolf.x - fx) / away) * 120;
      ty = wolf.y + ((wolf.y - fy) / away) * 120;
    } else if (state.isNight && dPlayer < WOLF.chaseRadius && !playerLit) {
      wolf.state = 'chase';
      tx = player.x;
      ty = player.y;
    } else {
      wolf.state = 'prowl';
      wolf.retarget -= dt;
      if (wolf.retarget <= 0) {
        // Wolves hunt: each new prowl target is near the player, so they close
        // in over the night and end up circling the firelight, not wandering off.
        wolf.retarget = 2 + random() * 3;
        wolf.targetX = clamp(player.x + (random() - 0.5) * 520, 30, FIELD.width - 30);
        wolf.targetY = clamp(player.y + (random() - 0.5) * 520, 60, FIELD.height - 30);
      }
      tx = wolf.targetX;
      ty = wolf.targetY;
    }
    const dx = tx - wolf.x;
    const dy = ty - wolf.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1) {
      const speed = wolf.state === 'chase' ? WOLF.speed : WOLF.speed * 0.45;
      const nx = wolf.x + (dx / d) * speed * dt;
      const ny = wolf.y + (dy / d) * speed * dt;
      const fixed = pushOutOfWalls(state, nx, ny, wolf.radius);
      wolf.x = clamp(fixed.x, wolf.radius, FIELD.width - wolf.radius);
      wolf.y = clamp(fixed.y, wolf.radius, FIELD.height - wolf.radius);
    }
    if (wolf.state === 'chase' && dPlayer < WOLF.biteRadius + player.radius && wolf.biteCooldown <= 0) {
      wolf.biteCooldown = WOLF.biteCooldown;
      player.health -= WOLF.biteDamage;
      return EVENT_HIT;
    }
    return 0;
  }

  /**
   * One fixed step. `input` is { dx, dy, gather, attack, build, eat } where
   * dx/dy is a -1..1 move vector, gather/attack/eat are edge flags and build is
   * 'campfire' | 'wall' | 'torch' | null. `harmless` (title backdrop) runs the
   * clock and the world but nothing touches the player.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.won || state.over) return events;
    const wasNight = state.isNight;
    state.time += dt;
    const cycleTime = state.time % CYCLE;
    state.isNight = cycleTime >= DAY_LENGTH;
    const dayNumber = 1 + Math.floor(state.time / CYCLE);
    if (dayNumber !== state.day) {
      state.day = dayNumber;
      if (dayNumber > DAYS_TO_WIN) {
        state.won = true;
        return EVENT_WIN;
      }
      events |= EVENT_DAWN;
    }
    if (state.isNight && !wasNight) {
      events |= EVENT_NIGHTFALL;
      if (!harmless) spawnWolves();
    }
    if (!state.isNight && wasNight) {
      // Dawn drives the wolves off.
      let fled = 0;
      for (let i = wolves.length - 1; i >= 0; i -= 1) {
        if (wolves[i].health > 0) fled += 1;
        wolves.splice(i, 1);
      }
      state.wolvesDrivenOff += fled;
    }

    // Player movement, blocked by walls and the field edge.
    const moving = input.dx !== 0 || input.dy !== 0;
    if (moving) {
      const len = Math.sqrt(input.dx * input.dx + input.dy * input.dy);
      const nx = player.x + (input.dx / len) * PLAYER.speed * dt;
      const ny = player.y + (input.dy / len) * PLAYER.speed * dt;
      const fixed = pushOutOfWalls(state, nx, ny, player.radius);
      player.x = clamp(fixed.x, player.radius, FIELD.width - player.radius);
      player.y = clamp(fixed.y, 60 + player.radius, FIELD.height - player.radius);
      player.facing = input.dx !== 0 ? Math.sign(input.dx) : player.facing;
    }
    if (player.attackCooldown > 0) player.attackCooldown -= dt;
    if (player.eatCooldown > 0) player.eatCooldown -= dt;

    if (!harmless) {
      if (input.gather) events |= gather();
      if (input.build) events |= build(input.build);
      if (input.eat) events |= eat();
      if (input.attack) events |= attack();
    }

    // Hunger and starvation; warmth beside a campfire heals.
    player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
    if (player.hunger <= 0) player.health -= PLAYER.starveDamage * dt;
    else if (inFirelight(state, player.x, player.y) && player.health < PLAYER.maxHealth) {
      player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.warmthHeal * dt);
    }

    // Nodes regrow.
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (node.stock === 0 && node.regrow > 0) {
        node.regrow -= dt;
        if (node.regrow <= 0) node.stock = NODE.stock[node.kind];
      }
    }

    // Wolves act; dead ones leave.
    if (!harmless) {
      for (let i = wolves.length - 1; i >= 0; i -= 1) {
        const wolf = wolves[i];
        const hit = stepWolf(wolf, dt);
        if (hit) events |= hit;
        if (wolf.health <= 0) wolves.splice(i, 1);
        if (player.health <= 0) break;
      }
    }

    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step, inFirelight };
}

export { STEP };
