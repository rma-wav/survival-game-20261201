// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Every sprite is drawn from code — circles, arcs and
// polygons — never a downloaded image. The sky, the ground and the dark are
// blended from the day/night clock, so dawn, dusk and night each read at a glance.

import {
  CAMPFIRE, DAY_LENGTH, DAYS_TO_WIN, FIELD, FONT, NIGHT_LENGTH, NODE,
  PALETTE, TORCH, WALL, WOLF,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 620, top: 150, line: 32, bottom: 76 };
const CYCLE = DAY_LENGTH + NIGHT_LENGTH;

function hexToRgb(color) {
  // Accepts '#rrggbb' and the 'rgb(r, g, b)' strings mix() returns, so nested
  // mixes stay valid: an invalid fillStyle is silently ignored by canvas, and
  // the previous colour would paint instead.
  const rgb = color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16),
  ];
}

function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

/**
 * 0 is high noon, 1 is deep night. The last and first 5 seconds of each half
 * are the dawn/dusk blend.
 */
function nightFactor(time) {
  const t = time % CYCLE;
  if (t < DAY_LENGTH - 5) return 0;
  if (t < DAY_LENGTH) return (t - (DAY_LENGTH - 5)) / 5;
  if (t < CYCLE - 5) return 1;
  return 1 - (t - (CYCLE - 5)) / 5;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const dayLabel = cachedLabel('Day ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, color, label) {
    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.fillRect(x - 2, y - 2, width + 4, height + 4);
    context.fillStyle = '#20242c';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, width * Math.min(1, Math.max(0, fraction))), height);
    text(label, x, y + height + 16, 13, PALETTE.text, 'left');
  }

  function drawSkyAndGround(state) {
    const night = nightFactor(state.time);
    const day = state.time % CYCLE < DAY_LENGTH;
    const dusk = day
      ? mix(PALETTE.skyDay, PALETTE.skyDusk, Math.max(0, ((state.time % CYCLE) - (DAY_LENGTH - 5)) / 5))
      : mix(PALETTE.skyDusk, PALETTE.skyNight, Math.min(1, ((state.time % CYCLE) - DAY_LENGTH) / 5));
    context.fillStyle = dusk;
    context.fillRect(0, 0, FIELD.width, 74);
    context.fillStyle = mix(mix(PALETTE.groundDay, PALETTE.groundDusk, night * 0.6), PALETTE.groundNight, night * 0.85);
    context.fillRect(0, 74, FIELD.width, FIELD.height - 74);
    // Stars come out at night; the sun and moon ride the same arc.
    const cycleT = (state.time % CYCLE) / CYCLE;
    const sunX = 90 + cycleT * (FIELD.width - 180);
    const sunY = 46 - Math.sin(cycleT * Math.PI) * 26;
    if (night < 0.5) {
      context.fillStyle = '#ffdf6b';
      context.beginPath();
      context.arc(sunX, sunY, 20, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = '#e8ecf4';
      context.beginPath();
      context.arc(sunX, sunY, 16, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.skyNight;
      context.beginPath();
      context.arc(sunX + 7, sunY - 4, 14, 0, Math.PI * 2);
      context.fill();
      for (let i = 0; i < 24; i += 1) {
        const sx = (i * 173 + 41) % FIELD.width;
        const sy = 8 + ((i * 97 + 13) % 52);
        context.fillStyle = `rgba(232, 236, 244, ${0.35 + ((i * 7) % 10) / 18})`;
        context.fillRect(sx, sy, 2, 2);
      }
    }
    // Ground edge and seeded decoration.
    context.fillStyle = PALETTE.groundEdge;
    context.fillRect(0, 74, FIELD.width, 4);
    for (let i = 0; i < state.decor.length; i += 1) {
      const d = state.decor[i];
      context.fillStyle = d.kind === 0 ? 'rgba(0, 0, 0, 0.16)' : 'rgba(255, 255, 255, 0.10)';
      context.fillRect(d.x, d.y, d.size, d.size);
    }
  }

  function drawNodes(state) {
    const night = nightFactor(state.time);
    for (let i = 0; i < state.nodes.length; i += 1) {
      const node = state.nodes[i];
      if (node.kind === NODE.TREE) {
        if (node.stock <= 0) {
          // A spent stump, waiting to regrow.
          context.fillStyle = PALETTE.treeTrunk;
          context.fillRect(node.x - 7, node.y - 6, 14, 12);
          continue;
        }
        context.fillStyle = PALETTE.treeTrunk;
        context.fillRect(node.x - 5, node.y - 4, 10, 22);
        context.fillStyle = night > 0.5 ? PALETTE.treeCanopyDark : PALETTE.treeCanopy;
        context.beginPath();
        context.arc(node.x, node.y - 14, 26, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.arc(node.x - 16, node.y - 4, 16, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.arc(node.x + 16, node.y - 4, 16, 0, Math.PI * 2);
        context.fill();
      } else if (node.kind === NODE.ROCK) {
        if (node.stock <= 0) continue;
        context.fillStyle = PALETTE.rockDark;
        context.beginPath();
        context.moveTo(node.x - 22, node.y + 10);
        context.lineTo(node.x - 8, node.y - 14);
        context.lineTo(node.x + 12, node.y - 12);
        context.lineTo(node.x + 22, node.y + 10);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.rock;
        context.beginPath();
        context.moveTo(node.x - 16, node.y + 8);
        context.lineTo(node.x - 6, node.y - 10);
        context.lineTo(node.x + 10, node.y - 8);
        context.lineTo(node.x + 16, node.y + 8);
        context.closePath();
        context.fill();
      } else {
        if (node.stock <= 0) {
          context.fillStyle = PALETTE.bush;
          context.beginPath();
          context.arc(node.x, node.y, 14, 0, Math.PI * 2);
          context.fill();
          continue;
        }
        context.fillStyle = PALETTE.bush;
        context.beginPath();
        context.arc(node.x, node.y, 20, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.berry;
        for (let b = 0; b < node.stock; b += 1) {
          const bx = node.x - 10 + b * 10;
          const by = node.y - 6 + (b % 2) * 10;
          context.beginPath();
          context.arc(bx, by, 4, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
  }

  function drawCampfire(fire, time) {
    context.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      context.beginPath();
      context.arc(fire.x + Math.cos(angle) * 20, fire.y + Math.sin(angle) * 14, 5, 0, Math.PI * 2);
      context.fill();
    }
    // Flame flicker from the tick count alone, so a staged frame is repeatable.
    const flicker = Math.sin(time * 9) * 0.5 + Math.sin(time * 23 + 1.7) * 0.5;
    const height = 26 + flicker * 4;
    context.fillStyle = PALETTE.fireEdge;
    context.beginPath();
    context.moveTo(fire.x - 12, fire.y);
    context.quadraticCurveTo(fire.x - 6, fire.y - height, fire.x, fire.y - height - 6);
    context.quadraticCurveTo(fire.x + 6, fire.y - height, fire.x + 12, fire.y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(fire.x - 7, fire.y);
    context.quadraticCurveTo(fire.x - 3, fire.y - height * 0.6, fire.x, fire.y - height * 0.6 - 4);
    context.quadraticCurveTo(fire.x + 3, fire.y - height * 0.6, fire.x + 7, fire.y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.arc(fire.x, fire.y - 4, 5, 0, Math.PI * 2);
    context.fill();
  }

  function drawWalls(state) {
    for (let i = 0; i < state.walls.length; i += 1) {
      const w = state.walls[i];
      const half = WALL.size / 2;
      context.fillStyle = PALETTE.wallDark;
      context.fillRect(w.x - half, w.y - half, WALL.size, WALL.size);
      context.fillStyle = PALETTE.wall;
      context.fillRect(w.x - half + 4, w.y - half + 4, WALL.size - 8, WALL.size - 8);
      context.strokeStyle = PALETTE.wallDark;
      context.lineWidth = 2;
      for (let p = 1; p < 3; p += 1) {
        context.beginPath();
        context.moveTo(w.x - half + 4, w.y - half + p * 16);
        context.lineTo(w.x + half - 4, w.y - half + p * 16);
        context.stroke();
      }
    }
  }

  function drawPlayer(state) {
    const player = state.player;
    const blink = player.attackCooldown > 0.28;
    // Torch glow ring is painted in the night pass; the torch itself is a stick in hand.
    context.fillStyle = PALETTE.playerDark;
    context.beginPath();
    context.arc(player.x, player.y + 2, player.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(player.x, player.y, player.radius - 2, 0, Math.PI * 2);
    context.fill();
    // Face and a wide-brim hat, the survivor's silhouette.
    context.fillStyle = '#3a2c1c';
    context.beginPath();
    context.arc(player.x + player.facing * 5, player.y - 2, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#5d4037';
    context.beginPath();
    context.ellipse(player.x, player.y - 12, 15, 5, 0, 0, Math.PI * 2);
    context.fill();
    if (state.torch) {
      context.strokeStyle = '#6b4423';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(player.x + player.facing * 14, player.y + 4);
      context.lineTo(player.x + player.facing * 22, player.y - 8);
      context.stroke();
      context.fillStyle = PALETTE.fireMid;
      context.beginPath();
      context.arc(player.x + player.facing * 23, player.y - 11, 5, 0, Math.PI * 2);
      context.fill();
    }
    if (blink) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(player.x, player.y, player.radius + 4, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawWolves(state) {
    for (let i = 0; i < state.wolves.length; i += 1) {
      const wolf = state.wolves[i];
      context.fillStyle = PALETTE.wolfDark;
      context.beginPath();
      context.ellipse(wolf.x, wolf.y + 2, wolf.radius + 4, wolf.radius - 2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.wolf;
      context.beginPath();
      context.ellipse(wolf.x, wolf.y, wolf.radius + 2, wolf.radius - 3, 0, 0, Math.PI * 2);
      context.fill();
      // Head, ears and the eyes that give it away in the dark.
      const facing = playerIsLeft(state, wolf) ? -1 : 1;
      context.fillStyle = PALETTE.wolf;
      context.beginPath();
      context.arc(wolf.x + facing * 14, wolf.y - 6, 9, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(wolf.x + facing * 8, wolf.y - 12);
      context.lineTo(wolf.x + facing * 12, wolf.y - 20);
      context.lineTo(wolf.x + facing * 16, wolf.y - 12);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.wolfEye;
      context.beginPath();
      context.arc(wolf.x + facing * 17, wolf.y - 8, 2, 0, Math.PI * 2);
      context.fill();
      // A tail that says which way it is moving.
      context.strokeStyle = PALETTE.wolfDark;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(wolf.x - facing * 16, wolf.y);
      context.lineTo(wolf.x - facing * 26, wolf.y - 6);
      context.stroke();
    }
  }

  function playerIsLeft(state, wolf) {
    return state.player.x < wolf.x;
  }

  /** Night darkness, with a hole of light around every campfire and the player.
   * The dark is painted on an offscreen canvas first, the light cut out of it,
   * and the result drawn over the world: painting the light over the dark
   * directly would only darken it further. */
  const darkCanvas = document.createElement('canvas');
  darkCanvas.width = FIELD.width;
  darkCanvas.height = FIELD.height;
  const dark = darkCanvas.getContext('2d');

  function drawNight(state) {
    const night = nightFactor(state.time);
    if (night <= 0) return;
    const lights = [];
    for (let i = 0; i < state.campfires.length; i += 1) {
      lights.push({ x: state.campfires[i].x, y: state.campfires[i].y, r: CAMPFIRE.lightRadius });
    }
    if (state.torch) lights.push({ x: state.player.x, y: state.player.y, r: TORCH.lightRadius });
    dark.setTransform(1, 0, 0, 1, 0, 0);
    dark.globalCompositeOperation = 'source-over';
    dark.clearRect(0, 0, FIELD.width, FIELD.height);
    dark.fillStyle = `rgba(5, 8, 24, ${0.72 * night})`;
    dark.fillRect(0, 0, FIELD.width, FIELD.height);
    dark.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < lights.length; i += 1) {
      const light = lights[i];
      const gradient = dark.createRadialGradient(light.x, light.y, 10, light.x, light.y, light.r);
      gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
      gradient.addColorStop(0.7, 'rgba(0, 0, 0, 0.75)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      dark.fillStyle = gradient;
      dark.fillRect(light.x - light.r, light.y - light.r, light.r * 2, light.r * 2);
    }
    context.drawImage(darkCanvas, 0, 0);
  }

  function drawHud(state, screen) {
    const player = state.player;
    const inv = state.inventory;
    context.textBaseline = 'top';
    // Top-left: health and hunger.
    bar(24, 84, 220, 16, player.health / 100, PALETTE.health, 'HEALTH');
    bar(24, 128, 220, 16, player.hunger / 100, PALETTE.hunger, 'HUNGER');
    // Top-centre: the day and the time of day.
    const cycleT = (state.time % CYCLE) / CYCLE;
    const label = state.isNight ? 'NIGHT' : 'DAY';
    text(`${dayLabel(state.day)}  ·  ${label}`, FIELD.width / 2, 84, 24, PALETTE.text, 'center');
    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.fillRect(FIELD.width / 2 - 110, 116, 220, 8);
    context.fillStyle = state.isNight ? '#cdd6f4' : '#ffdf6b';
    context.fillRect(FIELD.width / 2 - 110 + cycleT * 214, 116, 6, 8);
    text(state.isNight ? 'Wolves hunt at night — stay by the fire' : 'Gather by day — night is coming', FIELD.width / 2, 132, 14, PALETTE.muted, 'center');
    // Top-right: inventory.
    let ix = FIELD.width - 24;
    const slots = [
      { label: 'WOOD', value: inv.wood, color: '#a9743f' },
      { label: 'STONE', value: inv.stone, color: '#8d99a6' },
      { label: 'BERRY', value: inv.berry, color: '#e53935' },
    ];
    for (let i = slots.length - 1; i >= 0; i -= 1) {
      const slot = slots[i];
      context.fillStyle = 'rgba(0, 0, 0, 0.45)';
      context.fillRect(ix - 92, 84, 92, 34);
      context.fillStyle = slot.color;
      context.fillRect(ix - 86, 92, 18, 18);
      text(`${slot.label} ${slot.value}`, ix - 62, 92, 18, PALETTE.text, 'left');
      ix -= 100;
    }
    // Bottom: controls and crafting, always visible so a new player can play.
    context.textBaseline = 'alphabetic';
    const hints = state.torch
      ? 'WASD move · E gather · SPACE swing axe · F eat berry · 1 campfire (5 wood 3 stone) · 2 wall (4 wood)'
      : 'WASD move · E gather · SPACE swing axe · F eat berry · 1 campfire (5 wood 3 stone) · 2 wall (4 wood) · 3 torch (2 wood)';
    text(hints, FIELD.width / 2, FIELD.height - 16, 15, PALETTE.muted, 'center');
    if (screen === SCREEN_PLAY && state.campfires.length === 0 && inv.wood + inv.stone < 8) {
      text('Chop trees for wood, break rocks for stone — build a campfire before dark', FIELD.width / 2, FIELD.height - 40, 16, PALETTE.fireCore, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const shown = lines.filter((line) => line !== '');
    const height = PANEL.top + shown.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < shown.length; index += 1) {
      text(shown[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.fireCore, 'center');
  }

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, message) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSkyAndGround(state);
    drawNodes(state);
    drawWalls(state);
    for (let i = 0; i < state.campfires.length; i += 1) drawCampfire(state.campfires[i], state.time);
    drawWolves(state);
    drawPlayer(state);
    drawNight(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('EMBERWILD', [
        'Gather by day. Build by dusk. Survive the night.',
        'Chop wood, break stone, pick berries —',
        'raise a campfire before the wolves come.',
        'Live to the dawn of Day 4 and the wild is yours.',
        best > 0 ? `Best so far: ${best} dawns survived` : '',
      ], 'Press Space or click to play');
      return;
    }
    drawHud(state, screen);
    if (message) {
      context.textBaseline = 'alphabetic';
      text(message, FIELD.width / 2, 168, 17, PALETTE.fireCore, 'center');
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The wolves will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel('The wild took you', [
        `You survived ${state.day - 1} dawn${state.day - 1 === 1 ? '' : 's'} — ${Math.floor(state.time)} seconds in the wild.`,
        `Gathered ${state.gathered.wood} wood, ${state.gathered.stone} stone, ${state.gathered.berry} berries.`,
        `Built ${state.built.campfire} campfire${state.built.campfire === 1 ? '' : 's'}, ${state.built.wall} wall${state.built.wall === 1 ? '' : 's'}. Wolves slain: ${state.wolvesSlain}.`,
        best > 0 ? `Best so far: ${best} dawns survived` : '',
      ], 'Press Space or click to try again');
    } else if (screen === SCREEN_WIN) {
      drawPanel('DAWN OF DAY 4 — YOU SURVIVED', [
        `Three nights by the fire, ${Math.floor(state.time)} seconds in the wild.`,
        `Gathered ${state.gathered.wood} wood, ${state.gathered.stone} stone, ${state.gathered.berry} berries.`,
        `Built ${state.built.campfire} campfire${state.built.campfire === 1 ? '' : 's'}, ${state.built.wall} wall${state.built.wall === 1 ? '' : 's'}, ${state.built.torch} torch.`,
        `Wolves slain: ${state.wolvesSlain} · driven off at dawn: ${state.wolvesDrivenOff}.`,
      ], 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
