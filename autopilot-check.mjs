// Headless proof that Emberwild can be won: the same autopilot that steers the
// screenshot scenes plays the real rules in Node, seed by seed, and prints the
// win numbers. Run: `node autopilot-check.mjs [seeds...]` (default: seeds 1-5).
// Exits non-zero when any seed fails to win, so a failing game cannot ship.

import { createHash } from 'node:crypto';
import { STEP } from './game/src/config.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './game/src/world.js';
import { autopilot } from './game/src/autopilot.js';

const seeds = process.argv.slice(2).map(Number).filter(Number.isInteger);
if (seeds.length === 0) seeds.push(1, 2, 3, 4, 5);

const MAX_SECONDS = 400;
let failed = false;

for (const seed of seeds) {
  const world = createWorld(seed);
  let events = 0;
  let steps = 0;
  const digest = createHash('sha256');
  for (steps = 0; steps < Math.floor(MAX_SECONDS / STEP); steps += 1) {
    const input = autopilot(world.state);
    events = world.step(STEP, input, false);
    digest.update(JSON.stringify([
      Math.round(world.state.player.x * 1000),
      Math.round(world.state.player.y * 1000),
      Math.round(world.state.player.health * 100),
      Math.round(world.state.player.hunger * 100),
      world.state.inventory.wood, world.state.inventory.stone, world.state.inventory.berry,
      world.state.wolves.length,
    ]));
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  const s = world.state;
  const won = Boolean(events & EVENT_WIN) || s.won;
  const line = [
    `seed=${seed}`,
    won ? 'WON' : 'LOST',
    `time=${s.time.toFixed(1)}s`,
    `days=${s.day - 1}`,
    `health=${s.player.health.toFixed(0)}`,
    `hunger=${s.player.hunger.toFixed(0)}`,
    `gathered wood=${s.gathered.wood} stone=${s.gathered.stone} berry=${s.gathered.berry}`,
    `built campfire=${s.built.campfire} wall=${s.built.wall} torch=${s.built.torch}`,
    `wolves slain=${s.wolvesSlain} driven-off=${s.wolvesDrivenOff}`,
    `eaten=${s.eaten}`,
    `steps=${steps}`,
    `digest=${digest.digest('hex').slice(0, 16)}`,
  ].join(' ');
  console.log(line);
  if (!won) failed = true;
}

if (failed) {
  console.error('autopilot-check: at least one seed did not win');
  process.exitCode = 1;
} else {
  console.log(`autopilot-check: all ${seeds.length} seeds won`);
}
