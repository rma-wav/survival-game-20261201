// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// the same autopilot the headless verification run uses, so the frame is what a
// real game looks like and the same seed always gives the same frame.

import { DAY_LENGTH, NIGHT_LENGTH, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { autopilot } from './autopilot.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const NIGHT_SECONDS = DAY_LENGTH + 22;
const END_LIMIT_SECONDS = 400;

function playFor(world, seconds, pilot) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const input = pilot ? autopilot(world.state) : { dx: 0, dy: 0, gather: false, attack: false, build: null, eat: false };
    events = world.step(STEP, input, false);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it, the best
 * score to show and a caption line for the frame.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    playFor(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best: 0, message: 'Day 1 — chop wood, break stone, pick berries' };
  }
  if (name === 'night') {
    playFor(world, NIGHT_SECONDS, true);
    return { screen: SCREEN_PLAY, best: 0, message: 'Night 1 — the wolves are out. Stay by the fire.' };
  }
  if (name === 'end') {
    const events = playFor(world, END_LIMIT_SECONDS, true);
    const won = Boolean(events & EVENT_WIN) || world.state.won;
    return {
      screen: won ? SCREEN_WIN : SCREEN_OVER,
      best: world.state.day - 1,
      message: won ? 'Dawn of Day 4 — you survived Emberwild' : 'The wild took you',
    };
  }
  // start (and any other name): the title over a living day world.
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    world.step(STEP, { dx: 0, dy: 0, gather: false, attack: false, build: null, eat: false }, true);
  }
  return { screen: SCREEN_TITLE, best: 0, message: '' };
}
