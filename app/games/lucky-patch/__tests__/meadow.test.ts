import { generateMeadow, hitTest, type Meadow } from "../meadow";

/**
 * jsdom has no Canvas 2D, Path2D or DOMMatrix, so minimal stand-ins are installed here.
 * `pointInPath` decides what isPointInPath answers; real geometry is covered by e2e tests.
 */
class FakeMatrix {
  translateSelf() {
    return this;
  }
  rotateSelf() {
    return this;
  }
  scaleSelf() {
    return this;
  }
  rotate() {
    return new FakeMatrix();
  }
}
class FakePath2D {
  addPath() {}
}

let pointInPath: (path: unknown, x: number, y: number) => boolean = () => false;

beforeAll(() => {
  Object.assign(globalThis, { DOMMatrix: FakeMatrix, Path2D: FakePath2D });
  jest
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(
      () =>
        ({
          isPointInPath: (path: unknown, x: number, y: number) =>
            pointInPath(path, x, y),
        }) as unknown as CanvasRenderingContext2D,
    );
});

afterAll(() => jest.restoreAllMocks());

/** Deterministic PRNG (mulberry32) so generated meadows are reproducible. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Lucky Patch meadow", () => {
  beforeEach(() => {
    pointInPath = () => false;
  });

  describe("generateMeadow", () => {
    it.each([1, 2, 3])("places 400–900 clovers plus exactly one four-leaf clover (seed %i)", (seed) => {
      const m = generateMeadow({ width: 800, height: 600, withLucky: true, rand: seeded(seed) });
      const lucky = m.clovers.filter((c) => c.isLucky);
      expect(lucky).toHaveLength(1);
      expect(m.clovers.length - 1).toBeGreaterThanOrEqual(400);
      expect(m.clovers.length - 1).toBeLessThanOrEqual(900);
      expect(m.clovers[m.luckyIndex].isLucky).toBe(true);
      expect(m.clovers[m.luckyIndex].leafAngles).toHaveLength(4);
    });

    it("keeps the four-leaf clover fully inside the meadow", () => {
      const m = generateMeadow({ width: 400, height: 700, withLucky: true, rand: seeded(7) });
      const lucky = m.clovers[m.luckyIndex];
      expect(lucky.x - lucky.size * 0.5).toBeGreaterThanOrEqual(0);
      expect(lucky.y - lucky.size * 0.5).toBeGreaterThanOrEqual(0);
      expect(lucky.x + lucky.size * 0.5).toBeLessThanOrEqual(400);
      expect(lucky.y + lucky.size * 0.5).toBeLessThanOrEqual(700);
    });

    it("has no four-leaf clover in the decorative pre-game meadow", () => {
      const m = generateMeadow({ width: 800, height: 600, withLucky: false, rand: seeded(4) });
      expect(m.luckyIndex).toBe(-1);
      expect(m.clovers.every((c) => !c.isLucky && c.leafAngles.length === 3)).toBe(true);
    });

    it("is reproducible for the same random source", () => {
      const a = generateMeadow({ width: 500, height: 500, withLucky: true, rand: seeded(42) });
      const b = generateMeadow({ width: 500, height: 500, withLucky: true, rand: seeded(42) });
      expect(b.luckyIndex).toBe(a.luckyIndex);
      expect(b.clovers.map((c) => [c.x, c.y])).toEqual(a.clovers.map((c) => [c.x, c.y]));
    });
  });

  describe("hitTest", () => {
    const meadow = () => generateMeadow({ width: 300, height: 300, withLucky: true, rand: seeded(11) });
    const contains = (c: Meadow["clovers"][number], x: number, y: number) =>
      c.bbox.minX <= x && c.bbox.maxX >= x && c.bbox.minY <= y && c.bbox.maxY >= y;

    it("returns -1 when the point is on bare ground or a stem", () => {
      expect(hitTest(meadow(), 150, 150)).toBe(-1);
    });

    it("returns the four-leaf clover's index when its leaves contain the point", () => {
      const m = meadow();
      const lucky = m.clovers[m.luckyIndex];
      pointInPath = (path) => path === lucky.path;
      expect(hitTest(m, lucky.x, lucky.y)).toBe(m.luckyIndex);
    });

    it("returns the topmost of overlapping clovers", () => {
      const m = meadow();
      const lower = m.clovers[0];
      const upper = m.clovers.findIndex((c, i) => i > 0 && contains(c, lower.x, lower.y));
      expect(upper).toBeGreaterThan(0);
      const paths = new Set([lower.path, m.clovers[upper].path]);
      pointInPath = (path) => paths.has(path as Path2D);
      expect(hitTest(m, lower.x, lower.y)).toBe(upper);
    });

    it("skips clovers whose bounding box does not contain the point", () => {
      pointInPath = () => true;
      expect(hitTest(meadow(), -10_000, -10_000)).toBe(-1);
    });
  });
});
