// Emberwild's autopilot: a deterministic player that plays the real rules headless.
// The screenshot scenes and the Node verification run both steer with this one
// function, so a staged frame is what a real game looks like and the win it
// proves is a win the rules allow. No randomness here: same state, same input.
//
// Strategy: by day gather wood and stone, build a campfire, then walls and a
// torch, and keep berries stocked; by night stay inside the campfire's light,
// swing the axe at any wolf that comes close, and eat when hungry.

import { BUILD, CAMPFIRE, FIELD, NODE, PLAYER, WOLF } from './config.js';

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

/** The nearest node of `kind` that still has stock, or null. */
function nearestNodeOf(state, kind) {
  const player = state.player;
  let best = null;
  let bestDistance = Infinity;
  for (let i = 0; i < state.nodes.length; i += 1) {
    const node = state.nodes[i];
    if (node.kind !== kind || node.stock <= 0) continue;
    const d = distance(player.x, player.y, node.x, node.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = node;
    }
  }
  return best;
}

function steerToward(state, tx, ty) {
  const player = state.player;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 4) return { dx: 0, dy: 0 };
  return { dx: dx / d, dy: dy / d };
}

/**
 * One tick of decisions for `state`. Returns the input object world.step takes:
 * { dx, dy, gather, attack, build, eat }.
 */
export function autopilot(state) {
  const player = state.player;
  const inv = state.inventory;
  const input = { dx: 0, dy: 0, gather: false, attack: false, build: null, eat: false };
  const fire = state.campfires[0] ?? null;

  // Eat before anything else when hungry and food is on hand.
  if (inv.berry > 0 && player.hunger < 55) input.eat = true;

  // A wolf in axe range gets swung at, day or night.
  let nearWolf = null;
  let nearWolfDistance = Infinity;
  for (let i = 0; i < state.wolves.length; i += 1) {
    const wolf = state.wolves[i];
    const d = distance(player.x, player.y, wolf.x, wolf.y);
    if (d < nearWolfDistance) {
      nearWolfDistance = d;
      nearWolf = wolf;
    }
  }
  if (nearWolf !== null && nearWolfDistance < PLAYER.attackReach + WOLF.radius + 6) {
    input.attack = true;
    return input;
  }

  if (state.isNight) {
    // Night: hold the firelight. Drift to the fire's centre, and keep gathering
    // only if a bush is already within arm's reach.
    if (fire !== null) {
      const dFire = distance(player.x, player.y, fire.x, fire.y);
      if (dFire > CAMPFIRE.lightRadius * 0.55) {
        const move = steerToward(state, fire.x, fire.y);
        input.dx = move.dx;
        input.dy = move.dy;
        return input;
      }
    }
    const bush = nearestNodeOf(state, NODE.BUSH);
    if (bush !== null && distance(player.x, player.y, bush.x, bush.y) < PLAYER.gatherReach) {
      input.gather = true;
    }
    return input;
  }

  // Day: build the campfire first, then walls and a torch, then stock berries.
  if (fire === null) {
    if (inv.wood >= BUILD.CAMPFIRE.wood && inv.stone >= BUILD.CAMPFIRE.stone) {
      // Build it near the middle of the field, where the wolves come from every side.
      const dCentre = distance(player.x, player.y, FIELD.width / 2, FIELD.height / 2);
      if (dCentre > 60) {
        const move = steerToward(state, FIELD.width / 2, FIELD.height / 2);
        input.dx = move.dx;
        input.dy = move.dy;
        return input;
      }
      input.build = 'campfire';
      return input;
    }
    const needWood = inv.wood < BUILD.CAMPFIRE.wood;
    const target = nearestNodeOf(state, needWood ? NODE.TREE : NODE.ROCK);
    if (target !== null) {
      const d = distance(player.x, player.y, target.x, target.y);
      if (d < PLAYER.gatherReach - 6) input.gather = true;
      else {
        const move = steerToward(state, target.x, target.y);
        input.dx = move.dx;
        input.dy = move.dy;
      }
      return input;
    }
    return input;
  }

  // Campfire lit: two walls on its flanks, then a torch, then berries.
  if (state.built.wall < 2 && inv.wood >= BUILD.WALL.wood) {
    const side = state.built.wall === 0 ? -1 : 1;
    const wx = fire.x + side * 70;
    const wy = fire.y;
    const d = distance(player.x, player.y, wx, wy);
    if (d > 20) {
      const move = steerToward(state, wx, wy);
      input.dx = move.dx;
      input.dy = move.dy;
      return input;
    }
    input.build = 'wall';
    return input;
  }
  if (!state.torch && inv.wood >= BUILD.TORCH.wood) {
    input.build = 'torch';
    return input;
  }
  if (inv.wood < BUILD.WALL.wood + BUILD.TORCH.wood && state.built.wall < 2) {
    const tree = nearestNodeOf(state, NODE.TREE);
    if (tree !== null) {
      const d = distance(player.x, player.y, tree.x, tree.y);
      if (d < PLAYER.gatherReach - 6) input.gather = true;
      else {
        const move = steerToward(state, tree.x, tree.y);
        input.dx = move.dx;
        input.dy = move.dy;
      }
      return input;
    }
  }
  if (inv.berry < 8) {
    const bush = nearestNodeOf(state, NODE.BUSH);
    if (bush !== null) {
      const d = distance(player.x, player.y, bush.x, bush.y);
      if (d < PLAYER.gatherReach - 6) input.gather = true;
      else {
        const move = steerToward(state, bush.x, bush.y);
        input.dx = move.dx;
        input.dy = move.dy;
      }
      return input;
    }
  }
  // Stocked and built: wait by the fire for nightfall.
  const move = steerToward(state, fire.x, fire.y - 40);
  input.dx = move.dx;
  input.dy = move.dy;
  return input;
}
