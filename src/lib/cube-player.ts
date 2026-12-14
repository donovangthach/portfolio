import { makeRandom, place, planSolve, readMove, turn, type Cube, type Plan } from "./cube";
import type { Stage } from "./stages";

const rotations = ["rotateX", "rotateY", "rotateZ"];
const directions = [-1, 1, -1];

export function tilesOf(scene: Element) {
  return [...scene.querySelectorAll<HTMLElement>(".tile")];
}

export function show(tiles: HTMLElement[], cube: Cube, which = cube.stickers.map((_, i) => i)) {
  for (const i of which) {
    const { face, transform, corner } = place(cube.stickers[i], cube.size);
    tiles[i].style.transform = transform;
    tiles[i].dataset.face = face;
    tiles[i].dataset.corner = corner;
  }
}

const caps = ["rotateY(90deg)", "rotateX(90deg)", "rotateY(0deg)"];

function addCap(cube: HTMLElement, axis: number, cut: number) {
  const cap = document.createElement("span");
  cap.className = "cap";
  cap.style.transform = `${caps[axis]} translateZ(calc(var(--cell) * ${cut}))`;
  cube.append(cap);
  return cap;
}

export async function animateTurn(tiles: HTMLElement[], cube: Cube, move: string, ms: number) {
  const { axis, levels, quarters } = readMove(move, cube.size);
  const angle = (quarters === 3 ? -1 : quarters) * 90 * directions[axis];
  const rotate = rotations[axis];
  const box = tiles[0].parentElement!;

  const cuts: number[] = [];
  for (const level of levels) {
    for (const next of [level - 2, level + 2]) {
      if (Math.abs(next) < cube.size && !levels.includes(next)) cuts.push((level + next) / 4);
    }
  }
  const still = cuts.map((cut) => addCap(box, axis, cut));
  const turning = cuts.map((cut) => addCap(box, axis, cut));
  box.classList.add("turning");

  const moving = cube.stickers.flatMap((sticker, i) => (levels.includes(sticker.spot[axis]) ? [i] : []));
  const animations = [...moving.map((i) => tiles[i]), ...turning].map((element) => {
    const start = getComputedStyle(element).transform;
    return element.animate(
      [{ transform: `${rotate}(0deg) ${start}` }, { transform: `${rotate}(${angle}deg) ${start}` }],
      { duration: ms, easing: "ease-in-out", fill: "forwards" },
    );
  });

  await Promise.all(animations.map((animation) => animation.finished));
  turn(cube, move);
  show(tiles, cube, moving);
  animations.forEach((animation) => animation.cancel());
  [...still, ...turning].forEach((cap) => cap.remove());
  box.classList.remove("turning");
}

function visitSeed() {
  try {
    const saved = sessionStorage.getItem("cube-visit");
    if (saved) return saved;
    const fresh = String(Math.random());
    sessionStorage.setItem("cube-visit", fresh);
    return fresh;
  } catch {
    return String(Math.random());
  }
}

const visit = visitSeed();

export function planFor(scene: HTMLElement) {
  const size = Number(scene.dataset.size);
  const stage = scene.dataset.stage as Stage;
  return planSolve(size, stage, makeRandom(scene.dataset.seed + visit));
}

export const stillMotion = matchMedia("(prefers-reduced-motion: reduce)");

export type View = { tiles: HTMLElement[]; cube: Cube };
export type Control = { paused: boolean; stopped: boolean; wake?: () => void };

const seconds: Record<string, number> = {
  Scrambling: 1.5,
  Cross: 1.6,
  "First layer": 1.6,
  F2L: 4,
  OLL: 1.6,
  PLL: 1.8,
};

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function play(views: View[], plan: Plan, control: Control, pace = 1, onStep?: (name: string) => void) {
  for (const step of plan.steps) {
    onStep?.(step.name);
    const moves = step.moves.split(" ").filter(Boolean);
    const ms = Math.min(250, Math.max(50, (seconds[step.name] * 1000 * pace) / moves.length));
    for (const move of moves) {
      while (control.paused && !control.stopped) {
        await new Promise<void>((wake) => (control.wake = wake));
      }
      if (control.stopped) return;
      await Promise.all(views.map((view) => animateTurn(view.tiles, view.cube, move, ms)));
    }
    await wait(300 * pace);
  }
}
