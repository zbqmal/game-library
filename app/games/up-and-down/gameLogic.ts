export interface GameState {
  secretNumber: number;
  remainingAttempts: number;
  gameStatus: 'playing' | 'won' | 'lost';
  lastGuess: number | null;
  lastResult: 'higher' | 'lower' | 'correct' | null;
}

export interface GameConfig {
  minNumber: number;
  maxNumber: number;
  maxAttempts: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  minNumber: 1,
  maxNumber: 100,
  maxAttempts: 5,
};

export const SAFE_LIMITS = {
  maxNumber: 10000,
  maxAttempts: 100,
};

/**
 * Parse a text input as a whole number. Returns NaN for empty input,
 * decimals ("50.7"), signs or anything else that is not plain digits.
 */
export function parseWholeNumber(value: string): number {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}

export interface ConfigInputErrors {
  minNumber: boolean;
  maxNumber: boolean;
  maxAttempts: boolean;
}

/**
 * Validate the three setup inputs together. `config` is set only when every
 * field is valid, so the game always starts with exactly what the player sees.
 */
export function parseConfigInputs(
  minInput: string,
  maxInput: string,
  attemptsInput: string,
): { config: GameConfig | null; errors: ConfigInputErrors } {
  const minNumber = parseWholeNumber(minInput);
  const maxNumber = parseWholeNumber(maxInput);
  const maxAttempts = parseWholeNumber(attemptsInput);

  const minValid =
    !isNaN(minNumber) && minNumber >= 1 && minNumber <= SAFE_LIMITS.maxNumber - 1;
  const lowestMax = minValid ? minNumber + 1 : 2;
  const maxValid =
    !isNaN(maxNumber) &&
    maxNumber >= lowestMax &&
    maxNumber <= SAFE_LIMITS.maxNumber;
  const attemptsValid =
    !isNaN(maxAttempts) &&
    maxAttempts >= 1 &&
    maxAttempts <= SAFE_LIMITS.maxAttempts;

  const errors = {
    minNumber: !minValid,
    maxNumber: !maxValid,
    maxAttempts: !attemptsValid,
  };
  const config =
    minValid && maxValid && attemptsValid
      ? { minNumber, maxNumber, maxAttempts }
      : null;
  return { config, errors };
}

export function generateSecretNumber(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function initializeGame(config: GameConfig = DEFAULT_CONFIG): GameState {
  return {
    secretNumber: generateSecretNumber(config.minNumber, config.maxNumber),
    remainingAttempts: config.maxAttempts,
    gameStatus: 'playing',
    lastGuess: null,
    lastResult: null,
  };
}

export function processGuess(
  state: GameState,
  guess: number,
  config: GameConfig = DEFAULT_CONFIG
): GameState {
  // Validate input
  if (guess < config.minNumber || guess > config.maxNumber) {
    return state; // Invalid guess, don't change state
  }

  if (state.gameStatus !== 'playing') {
    return state; // Game is over
  }

  const newRemainingAttempts = state.remainingAttempts - 1;

  if (guess === state.secretNumber) {
    return {
      ...state,
      lastGuess: guess,
      lastResult: 'correct',
      gameStatus: 'won',
      remainingAttempts: newRemainingAttempts,
    };
  }

  const result = guess < state.secretNumber ? 'higher' : 'lower';
  const gameStatus = newRemainingAttempts === 0 ? 'lost' : 'playing';

  return {
    ...state,
    lastGuess: guess,
    lastResult: result,
    remainingAttempts: newRemainingAttempts,
    gameStatus,
  };
}
