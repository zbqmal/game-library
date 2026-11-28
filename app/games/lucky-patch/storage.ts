/** localStorage wrapper. The game must keep working when storage is blocked (e.g. Safari private mode). */
const BEST_KEY = 'lucky-patch:best-ms';
const MUTED_KEY = 'lucky-patch:muted';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: ignore */
  }
}

export function loadBest(): number | null {
  const raw = read(BEST_KEY);
  const n = raw === null ? NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Saves and returns true if `ms` is a new best. */
export function saveBestIfBetter(ms: number): boolean {
  const best = loadBest();
  if (best !== null && best <= ms) return false;
  write(BEST_KEY, String(Math.round(ms)));
  return true;
}

export function loadMuted(): boolean {
  return read(MUTED_KEY) === '1';
}

export function saveMuted(muted: boolean): void {
  write(MUTED_KEY, muted ? '1' : '0');
}
