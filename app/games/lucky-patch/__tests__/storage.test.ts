import { loadBest, loadMuted, saveBestIfBetter, saveMuted } from "../storage";

describe("Lucky Patch storage", () => {
  afterEach(() => jest.restoreAllMocks());

  it("has no best time by default", () => {
    expect(loadBest()).toBeNull();
  });

  it("saves only faster times as the best", () => {
    expect(saveBestIfBetter(12345.6)).toBe(true);
    expect(loadBest()).toBe(12346);
    expect(saveBestIfBetter(20000)).toBe(false);
    expect(loadBest()).toBe(12346);
    expect(saveBestIfBetter(9000)).toBe(true);
    expect(loadBest()).toBe(9000);
  });

  it("ignores invalid stored values", () => {
    localStorage.setItem("lucky-patch:best-ms", "not-a-number");
    expect(loadBest()).toBeNull();
    localStorage.setItem("lucky-patch:best-ms", "0");
    expect(loadBest()).toBeNull();
  });

  it("remembers the mute setting", () => {
    expect(loadMuted()).toBe(false);
    saveMuted(true);
    expect(loadMuted()).toBe(true);
    saveMuted(false);
    expect(loadMuted()).toBe(false);
  });

  it("keeps working when storage is blocked", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadBest()).toBeNull();
    expect(loadMuted()).toBe(false);
    expect(() => saveBestIfBetter(1000)).not.toThrow();
    expect(() => saveMuted(true)).not.toThrow();
  });
});
