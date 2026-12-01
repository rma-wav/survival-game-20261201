// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, paused,
// game over and win.
//
// ?seed=N fixes the world. ?shot=start|play|night|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import {
  createWorld, EVENT_BUILD, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_OVER,
  EVENT_WIN, EVENT_WOLF_DOWN,
} from './world.js';
import {
  ACTION_ATTACK, ACTION_BUILD_CAMPFIRE, ACTION_BUILD_TORCH, ACTION_BUILD_WALL,
  ACTION_CONFIRM, ACTION_EAT, ACTION_GATHER, ACTION_PAUSE, createInput,
} from './input.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.message ?? '');
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let message = '';
  let messageUntil = 0;
  // The step input for the next fixed step: the held vector stays live while the
  // one-shot edges (gather, attack, eat, build) are consumed by the first step.
  let pending = { dx: 0, dy: 0, gather: false, attack: false, eat: false, build: null };

  function announce(text) {
    status.textContent = text;
  }

  function flash(text) {
    message = text;
    messageUntil = performance.now() + 2600;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    message = '';
    pending = { dx: 0, dy: 0, gather: false, attack: false, eat: false, build: null };
    screen = SCREEN_PLAY;
    announce('Playing Emberwild. Survive to the dawn of Day 4.');
  }

  function endGame(won) {
    const dawns = world.state.day - 1;
    if (dawns > best) {
      best = dawns;
      saveBest(best);
    }
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    announce(won
      ? `You survived. Dawn of Day 4, ${Math.floor(world.state.time)} seconds in the wild.`
      : `Game over. You survived ${dawns} dawns.`);
  }

  /** Read this frame's presses: transitions now, gameplay edges into pending. */
  function readInput() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const vector = input.vector();
    pending.dx = vector.dx;
    pending.dy = vector.dy;
    if (actions & ACTION_GATHER) pending.gather = true;
    if (actions & ACTION_ATTACK) pending.attack = true;
    if (actions & ACTION_EAT) pending.eat = true;
    if (actions & ACTION_BUILD_CAMPFIRE) pending.build = 'campfire';
    else if (actions & ACTION_BUILD_WALL) pending.build = 'wall';
    else if (actions & ACTION_BUILD_TORCH) pending.build = 'torch';
  }

  function react(events) {
    if (events & EVENT_GATHER) flash('Gathered — the wild provides.');
    if (events & EVENT_BUILD) flash('Built. The wild is a little less wild now.');
    if (events & EVENT_EAT) flash('Ate a berry. Hunger fades.');
    if (events & EVENT_WOLF_DOWN) flash('Wolf down. The night backs off.');
    if (events & EVENT_HIT) announce('A wolf bit you.');
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    readInput();
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
      if (screen === SCREEN_TITLE) {
        world.step(STEP, { dx: 0, dy: 0, gather: false, attack: false, build: null, eat: false }, true);
      } else {
        const events = world.step(STEP, pending, false);
        pending.gather = false;
        pending.attack = false;
        pending.eat = false;
        pending.build = null;
        react(events);
      }
      accumulator -= STEP;
    }
    if (screen !== SCREEN_TITLE && screen !== SCREEN_PLAY) accumulator = 0;
    if (message && now > messageUntil) message = '';
    renderer.draw(world.state, screen, best, message);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwild. Press Space or click to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
