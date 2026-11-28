import { Stopwatch, formatTime } from "../timer";

describe("Lucky Patch timer", () => {
  describe("formatTime", () => {
    it("formats milliseconds as mm:ss.cc", () => {
      expect(formatTime(0)).toBe("00:00.00");
      expect(formatTime(12470)).toBe("00:12.47");
      expect(formatTime(61005)).toBe("01:01.00");
    });

    it("truncates instead of rounding up", () => {
      expect(formatTime(999)).toBe("00:00.99");
    });

    it("clamps negatives to zero and minutes to 99", () => {
      expect(formatTime(-500)).toBe("00:00.00");
      expect(formatTime(100 * 60 * 1000)).toBe("99:00.00");
    });
  });

  describe("Stopwatch", () => {
    let now = 0;
    beforeEach(() => {
      now = 1000;
      jest.spyOn(performance, "now").mockImplementation(() => now);
    });
    afterEach(() => jest.restoreAllMocks());

    it("reports 0 before starting", () => {
      const sw = new Stopwatch();
      expect(sw.elapsed()).toBe(0);
      expect(sw.isRunning).toBe(false);
    });

    it("measures time while running and freezes it on stop", () => {
      const sw = new Stopwatch();
      sw.start();
      now += 250;
      expect(sw.isRunning).toBe(true);
      expect(sw.elapsed()).toBe(250);
      now += 750;
      expect(sw.stop()).toBe(1000);
      now += 5000;
      expect(sw.elapsed()).toBe(1000);
      expect(sw.stop()).toBe(1000);
    });

    it("resets to zero", () => {
      const sw = new Stopwatch();
      sw.start();
      now += 100;
      sw.stop();
      sw.reset();
      expect(sw.elapsed()).toBe(0);
      expect(sw.isRunning).toBe(false);
    });
  });
});
