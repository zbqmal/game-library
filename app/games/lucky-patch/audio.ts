/**
 * Background music.
 * - Plays through the Web Audio API with a looping AudioBufferSourceNode, so the track
 *   loops seamlessly (an <audio loop> element leaves a short gap at the loop point).
 * - It plays only while a round is in progress: start it from the Start button click
 *   handler (mobile autoplay rules) and stop it when the round ends.
 * - If the file is missing, fails to decode, or Web Audio is unavailable, fail silently
 *   and keep the game running.
 * - Construct it on the client only (it fetches the file right away), and call
 *   `dispose()` when the game unmounts.
 */
export const BGM_SRC = "/games/lucky-patch/audio/bgm.mp3";
const VOLUME = 0.6;
/** Short fade so stopping or muting never clicks. */
const FADE_TIME_CONSTANT = 0.015;

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function logFailure(reason: unknown): void {
  console.info('[Lucky Patch] Could not load BGM (%s). Continuing without sound.', BGM_SRC, reason);
}

export class Bgm {
  private _muted: boolean;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private failed = false;
  /** Raw file bytes, fetched ahead of time so the first Start is fast. */
  private readonly bytes: Promise<ArrayBuffer | null>;
  private decoding: Promise<AudioBuffer | null> | null = null;
  private current: { source: AudioBufferSourceNode; fade: GainNode } | null = null;
  /** Bumped on every play/stop so a late decode never starts a stale round. */
  private playToken = 0;

  constructor(muted: boolean) {
    this._muted = muted;
    this.bytes = fetch(BGM_SRC)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .catch((err: unknown) => {
        this.failed = true;
        logFailure(err);
        return null;
      });
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(value: boolean) {
    this._muted = value;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(value ? 0 : VOLUME, this.ctx.currentTime, FADE_TIME_CONSTANT);
    }
  }

  /** Create the AudioContext lazily, inside a user gesture. */
  private ensureContext(): AudioContext | null {
    if (this.failed) return null;
    if (!this.ctx) {
      const Ctor = getAudioContextCtor();
      if (!Ctor) {
        this.failed = true;
        logFailure('Web Audio API not supported');
        return null;
      }
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = this._muted ? 0 : VOLUME;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
    }
    return this.ctx;
  }

  private decode(ctx: AudioContext): Promise<AudioBuffer | null> {
    if (!this.decoding) {
      this.decoding = this.bytes.then((bytes) => {
        if (!bytes) return null;
        // Callback form as well as the promise form, for older Safari.
        return new Promise<AudioBuffer>((resolve, reject) => {
          const p = ctx.decodeAudioData(bytes, resolve, reject);
          p?.catch(reject);
        })
          .then((buf) => (this.buffer = buf))
          .catch((err: unknown) => {
            this.failed = true;
            logFailure(err);
            return null;
          });
      });
    }
    return this.decoding;
  }

  /** Start the track from the beginning and loop it. Call from a user-gesture handler. */
  playFromStart(): void {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;
    // resume() must run synchronously inside the gesture for mobile browsers.
    ctx.resume().catch(() => {
      /* autoplay blocked: continue silently */
    });
    const token = this.playToken;
    if (this.buffer) {
      this.startSource(ctx, this.buffer);
      return;
    }
    void this.decode(ctx).then((buf) => {
      // Only start if the round that asked for music is still running.
      if (buf && token === this.playToken) this.startSource(ctx, buf);
    });
  }

  private startSource(ctx: AudioContext, buf: AudioBuffer): void {
    if (!this.master) return;
    const fade = ctx.createGain();
    fade.connect(this.master);
    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    source.connect(fade);
    source.start();
    this.current = { source, fade };
  }

  /** Stop the music (end of a round). */
  stop(): void {
    this.playToken++;
    const cur = this.current;
    this.current = null;
    if (!cur || !this.ctx) return;
    const t = this.ctx.currentTime;
    cur.fade.gain.setTargetAtTime(0, t, FADE_TIME_CONSTANT);
    try {
      cur.source.stop(t + FADE_TIME_CONSTANT * 6);
    } catch {
      /* already stopped */
    }
    cur.source.onended = () => cur.fade.disconnect();
  }

  /** Stop the music and release the AudioContext (component unmount). */
  dispose(): void {
    this.stop();
    this.failed = true;
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    void ctx?.close().catch(() => {
      /* already closed */
    });
  }
}
