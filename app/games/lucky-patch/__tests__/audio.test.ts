import { Bgm, BGM_SRC } from "../audio";

describe("Lucky Patch background music", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("loads the track from the game's public folder", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: false, status: 404 });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    jest.spyOn(console, "info").mockImplementation(() => {});

    new Bgm(false);
    expect(fetchMock).toHaveBeenCalledWith(BGM_SRC);
    expect(BGM_SRC).toBe("/games/lucky-patch/audio/bgm.mp3");
  });

  it("keeps the game running without sound when the track or Web Audio is unavailable", async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error("offline")) as unknown as typeof fetch;
    const info = jest.spyOn(console, "info").mockImplementation(() => {});

    const bgm = new Bgm(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(info).toHaveBeenCalled();
    expect(() => bgm.playFromStart()).not.toThrow();
    expect(() => bgm.stop()).not.toThrow();
    expect(() => bgm.dispose()).not.toThrow();
  });

  it("remembers the mute state", () => {
    globalThis.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 }) as unknown as typeof fetch;
    jest.spyOn(console, "info").mockImplementation(() => {});

    const bgm = new Bgm(true);
    expect(bgm.muted).toBe(true);
    bgm.muted = false;
    expect(bgm.muted).toBe(false);
  });
});
