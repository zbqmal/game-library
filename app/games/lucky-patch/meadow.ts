/**
 * Meadow (clover layout) generation and hit-testing.
 *
 * - A jittered grid plus extra random clovers covers the meadow with no gaps.
 * - Draw order is shuffled.
 * - Exactly one four-leaf clover, re-placed (position/draw order) until enough of it is visible.
 * - Hit-testing walks from the top clover down using Path2D + isPointInPath.
 */
import { createClover, LEAF_FILLS, STEMS, type Clover } from './clover';

export interface Meadow {
  width: number;
  height: number;
  /** In draw order (earlier = lower) */
  clovers: Clover[];
  /** Index of the four-leaf clover in `clovers`, or -1 (decorative pre-game meadow) */
  luckyIndex: number;
  /** Visible fraction of the four-leaf clover (for debugging/tuning) */
  luckyExposure: number;
}

export interface MeadowOptions {
  width: number;
  height: number;
  withLucky: boolean;
  rand?: () => number;
}

/** Clover count range (rule: 400–900) */
const MIN_COUNT = 400;
const MAX_COUNT = 900;
/** Target ratio of total leaf area to meadow area. Higher = more overlap. */
const COVERAGE = 2.6;
/** Approximate area of three leaves relative to the 60×60 box */
const LEAF_AREA_RATIO = 0.42;
/** Four-leaf visibility thresholds: whole clover / each single leaf */
const MIN_TOTAL_EXPOSURE = 0.5;
const MIN_LEAF_EXPOSURE = 0.3;
const MAX_LUCKY_ATTEMPTS = 60;

let hitCtx: CanvasRenderingContext2D | null = null;
/** Hit-test-only context whose transform is always identity */
function getHitCtx(): CanvasRenderingContext2D {
  if (!hitCtx) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available.');
    hitCtx = ctx;
  }
  return hitCtx;
}

function pick<T>(arr: readonly T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)];
}

function shuffle<T>(arr: T[], rand: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

export function generateMeadow(opts: MeadowOptions): Meadow {
  const { width, height, withLucky } = opts;
  const rand = opts.rand ?? Math.random;
  const area = width * height;

  const count = MIN_COUNT + Math.floor(rand() * (MAX_COUNT - MIN_COUNT + 1));
  // Derive the average size from count and area so the meadow is always densely covered
  const baseSize = clamp(Math.sqrt((area * COVERAGE) / (count * LEAF_AREA_RATIO)), 22, 120);
  const randomSize = () => baseSize * (0.7 + rand() * 0.6);

  // 1) Jittered grid (about 60% of all clovers)
  const gridTarget = Math.round(count * 0.6);
  const cell = Math.sqrt(area / gridTarget);
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const cw = width / cols;
  const ch = height / rows;
  const spots: Array<[number, number]> = [];
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      spots.push([(gx + 0.1 + rand() * 0.8) * cw, (gy + 0.1 + rand() * 0.8) * ch]);
    }
  }
  // 2) The rest fully random (bleeding slightly past the edges so they never look empty)
  const bleed = baseSize * 0.3;
  while (spots.length < count) {
    spots.push([-bleed + rand() * (width + bleed * 2), -bleed + rand() * (height + bleed * 2)]);
  }
  // 3) Shuffle draw order
  shuffle(spots, rand);

  const clovers: Clover[] = spots.slice(0, count).map(([x, y]) =>
    createClover({
      x,
      y,
      size: randomSize(),
      rotation: rand() * Math.PI * 2,
      isLucky: false,
      fill: pick(LEAF_FILLS, rand),
      stroke: pick(STEMS, rand),
      rand,
    }),
  );

  if (!withLucky) {
    return { width, height, clovers, luckyIndex: -1, luckyExposure: 0 };
  }

  // 4) Insert one four-leaf clover and re-place it until it is visible enough
  let placed: { lucky: Clover; index: number; exposure: number } | null = null;
  let lastLucky: Clover | null = null;
  for (let attempt = 0; attempt < MAX_LUCKY_ATTEMPTS && !placed; attempt++) {
    const size = baseSize * (0.85 + rand() * 0.3);
    const margin = size * 0.55; // keep leaves from being clipped by the meadow edge
    const lucky = createClover({
      x: margin + rand() * (width - margin * 2),
      y: margin + rand() * (height - margin * 2),
      size,
      rotation: rand() * Math.PI * 2,
      isLucky: true,
      fill: pick(LEAF_FILLS, rand),
      stroke: pick(STEMS, rand),
      rand,
    });
    lastLucky = lucky;
    // Insert in the lower-middle to upper part of the draw order; move higher after each failed attempt.
    const lift = attempt / MAX_LUCKY_ATTEMPTS;
    const lo = 0.2 + 0.65 * lift;
    const index = Math.floor(count * (lo + rand() * (0.97 - lo)));
    const { total, minLeaf } = measureExposure(lucky, clovers.slice(index));
    if (total >= MIN_TOTAL_EXPOSURE && minLeaf >= MIN_LEAF_EXPOSURE) {
      placed = { lucky, index, exposure: total };
    }
  }
  // Last resort: put it on top (almost never happens)
  const { lucky, index, exposure } = placed ?? { lucky: lastLucky!, index: clovers.length, exposure: 1 };
  clovers.splice(index, 0, lucky);
  return { width, height, clovers, luckyIndex: index, luckyExposure: exposure };
}

/**
 * Estimate, by sampling, how much of the four-leaf clover is not covered by clovers above it.
 * @param above clovers drawn on top of the four-leaf clover
 */
export function measureExposure(lucky: Clover, above: Clover[]): { total: number; minLeaf: number } {
  const ctx = getHitCtx();
  const { minX, minY, maxX, maxY } = lucky.bbox;
  const blockers = above.filter((c) => overlaps(c.bbox, lucky.bbox));
  const N = 28;
  const dx = (maxX - minX) / N;
  const dy = (maxY - minY) / N;
  const inside = new Array<number>(lucky.leafPaths.length).fill(0);
  const visible = new Array<number>(lucky.leafPaths.length).fill(0);

  for (let iy = 0; iy < N; iy++) {
    const py = minY + (iy + 0.5) * dy;
    for (let ix = 0; ix < N; ix++) {
      const px = minX + (ix + 0.5) * dx;
      const leaf = lucky.leafPaths.findIndex((p) => ctx.isPointInPath(p, px, py));
      if (leaf < 0) continue;
      inside[leaf]++;
      let covered = false;
      for (const b of blockers) {
        if (px < b.bbox.minX || px > b.bbox.maxX || py < b.bbox.minY || py > b.bbox.maxY) continue;
        if (ctx.isPointInPath(b.path, px, py)) {
          covered = true;
          break;
        }
      }
      if (!covered) visible[leaf]++;
    }
  }

  const insideSum = inside.reduce((a, b) => a + b, 0);
  const visibleSum = visible.reduce((a, b) => a + b, 0);
  const minLeaf = Math.min(...inside.map((n, i) => (n ? visible[i] / n : 0)));
  return { total: insideSum ? visibleSum / insideSum : 0, minLeaf };
}

/**
 * Index of the topmost clover whose leaves contain (x, y), or -1 for stems/bare ground.
 * Coordinates are meadow logical px.
 */
export function hitTest(meadow: Meadow, x: number, y: number): number {
  const ctx = getHitCtx();
  for (let i = meadow.clovers.length - 1; i >= 0; i--) {
    const c = meadow.clovers[i];
    if (x < c.bbox.minX || x > c.bbox.maxX || y < c.bbox.minY || y > c.bbox.maxY) continue;
    if (ctx.isPointInPath(c.path, x, y)) return i;
  }
  return -1;
}

function overlaps(a: Clover['bbox'], b: Clover['bbox']): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
