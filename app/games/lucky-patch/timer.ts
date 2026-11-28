/** Stopwatch based on performance.now() */
export class Stopwatch {
  private startedAt = 0;
  private stoppedAt: number | null = null;
  private running = false;

  start(): void {
    this.startedAt = performance.now();
    this.stoppedAt = null;
    this.running = true;
  }

  /** Stops and returns elapsed time (ms) */
  stop(): number {
    if (this.running) {
      this.stoppedAt = performance.now();
      this.running = false;
    }
    return this.elapsed();
  }

  reset(): void {
    this.startedAt = 0;
    this.stoppedAt = null;
    this.running = false;
  }

  elapsed(): number {
    if (this.running) return performance.now() - this.startedAt;
    if (this.stoppedAt !== null) return this.stoppedAt - this.startedAt;
    return 0;
  }

  get isRunning(): boolean {
    return this.running;
  }
}

/** 12470 → "00:12.47" (mm:ss.cc) */
export function formatTime(ms: number): string {
  const totalCs = Math.floor(Math.max(0, ms) / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.min(99, Math.floor(totalSec / 60));
  return `${pad(min)}:${pad(sec)}.${pad(cs)}`;
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}
