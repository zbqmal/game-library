/**
 * A single clover: shape, drawing, and the Path2D used for hit-testing.
 *
 * Local coordinates: center at (0,0); each leaf is a heart about 27 units long pointing up (-y).
 * The whole clover fits in roughly a 60×60 box and is scaled to `size` (CSS px).
 */

export const LOCAL_SIZE = 60;

/** One heart-shaped leaf (same curve as the mockup), pointing up (-y). */
const LEAF_D = 'M0 0 C -11 -6 -15 -21 -7 -25 C -3 -27 0 -23 0 -20 C 0 -23 3 -27 7 -25 C 15 -21 11 -6 0 0 Z';

let leafPath: Path2D | null = null;
function getLeafPath(): Path2D {
  return (leafPath ??= new Path2D(LEAF_D));
}

export interface Clover {
  /** Center (logical px) */
  x: number;
  y: number;
  /** Side length (logical px) */
  size: number;
  /** Rotation of the whole clover (rad) */
  rotation: number;
  /** Rotation of each leaf (deg, local) */
  leafAngles: number[];
  fill: string;
  stroke: string;
  isLucky: boolean;
  /** All leaves merged, for drawing and hit-testing (logical px) */
  path: Path2D;
  /** Per-leaf paths, used for per-leaf visibility checks of the four-leaf clover */
  leafPaths: Path2D[];
  /** Approximate bounding box */
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
}

export const LEAF_FILLS = ['#3E7D2C', '#4C9A35', '#5BAE3F', '#357026', '#66B846', '#478F30'];
export const STEMS = ['#2C5E1E', '#2A5419', '#336A22'];

export interface CloverInit {
  x: number;
  y: number;
  size: number;
  rotation: number;
  isLucky: boolean;
  fill: string;
  stroke: string;
  rand: () => number;
}

export function createClover(init: CloverInit): Clover {
  const { x, y, size, rotation, isLucky, fill, stroke, rand } = init;
  const count = isLucky ? 4 : 3;
  const base = isLucky ? 45 : 0;
  const step = 360 / count;
  // Keep four-leaf spacing more even so it reads as four leaves, not overlapping three-leaf clovers
  const jitter = isLucky ? 6 : 14;
  const leafAngles: number[] = [];
  for (let i = 0; i < count; i++) {
    leafAngles.push(base + step * i + (rand() - 0.5) * jitter);
  }

  const scale = size / LOCAL_SIZE;
  const cloverMatrix = new DOMMatrix().translateSelf(x, y).rotateSelf(0, 0, (rotation * 180) / Math.PI).scaleSelf(scale, scale);

  const path = new Path2D();
  const leafPaths: Path2D[] = [];
  const leaf = getLeafPath();
  for (const angle of leafAngles) {
    const m = cloverMatrix.rotate(0, 0, angle);
    const lp = new Path2D();
    lp.addPath(leaf, m);
    leafPaths.push(lp);
    path.addPath(leaf, m);
  }

  // Max radius to the leaf tips ≈ 27 units
  const r = 28 * scale;
  return {
    x,
    y,
    size,
    rotation,
    leafAngles,
    fill,
    stroke,
    isLucky,
    path,
    leafPaths,
    bbox: { minX: x - r, minY: y - r, maxX: x + r, maxY: y + r },
  };
}

/** `ctx` must already be transformed to logical px. */
export function drawClover(ctx: CanvasRenderingContext2D, c: Clover): void {
  const scale = c.size / LOCAL_SIZE;

  // Stem: a slightly curved line below the leaves (not part of hit-testing)
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.rotation);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.quadraticCurveTo(4, 14, 1, 28);
  ctx.strokeStyle = c.stroke;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // Leaves: fill and outline each leaf in turn, like the title logo. Each leaf
  // covers the outline of the one before it, so the seams between leaves stay
  // visible but no outline is drawn across another leaf's face.
  ctx.fillStyle = c.fill;
  ctx.strokeStyle = c.stroke;
  ctx.lineWidth = Math.max(0.6, scale);
  ctx.lineJoin = 'round';
  for (const leaf of c.leafPaths) {
    ctx.fill(leaf);
    ctx.stroke(leaf);
  }
}
