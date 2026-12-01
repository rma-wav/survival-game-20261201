# survival-game-20261201

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/rma-wav/survival-game-20261201/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/rma-wav/survival-game-20261201/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberwild** — a top-down survival game for make.fun's "Make the best survival game" bounty. Plain static files, no network request, all art drawn from code: gather wood, stone and berries by day, raise a campfire before dark, build walls and a torch, and keep the wolves outside the firelight. Health and hunger, a small inventory, a day/night cycle that changes what is safe — survive to the dawn of Day 4 and the wild is yours.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

WASD/arrows move, E gathers, Space swings the axe, F eats a berry, 1 builds a campfire (5 wood, 3 stone), 2 builds a wall (4 wood), 3 builds a torch (2 wood), P pauses.

## Prove it headless

```sh
node autopilot-check.mjs 1 2 3 4 5
```

The autopilot plays the real rules in Node and prints the win numbers for each seed: time, resources gathered, what was built, wolves slain and driven off. All five seeds win in 225.0 seconds with full health.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
