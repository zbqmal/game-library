"use client";

import { useState } from "react";
import GameShell from "@/app/components/common/GameShell";
import { useGameLibraryTranslations } from "@/app/translation-engine";
import { interpolate } from "@/app/lib/utils";
import {
  initializeGame,
  processGuess,
  GameState,
  DEFAULT_CONFIG,
  GameConfig,
  SAFE_LIMITS,
  parseConfigInputs,
  parseWholeNumber,
} from "./gameLogic";

const errorTextClass = "mt-1 text-sm text-red-600";
const inputClass = (hasError: boolean) =>
  `w-full px-4 py-3 border-2 rounded-lg focus:outline-none text-lg text-center font-semibold text-black ${
    hasError
      ? "border-red-400 focus:border-red-500"
      : "border-purple-300 focus:border-purple-500"
  }`;

export default function NumberGuessPage() {
  const [isConfiguring, setIsConfiguring] = useState(true);
  const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [guessError, setGuessError] = useState("");
  const { texts } = useGameLibraryTranslations();
  const [minNumberInput, setMinNumberInput] = useState(
    String(DEFAULT_CONFIG.minNumber),
  );
  const [maxNumberInput, setMaxNumberInput] = useState(
    String(DEFAULT_CONFIG.maxNumber),
  );
  const [maxAttemptsInput, setMaxAttemptsInput] = useState(
    String(DEFAULT_CONFIG.maxAttempts),
  );

  // Validate what the player actually typed, so the game never starts with
  // values that differ from the ones on screen.
  const { config: parsedConfig, errors: configErrors } = parseConfigInputs(
    minNumberInput,
    maxNumberInput,
    maxAttemptsInput,
  );
  const parsedMin = parseWholeNumber(minNumberInput);
  const lowestMax = configErrors.minNumber ? 2 : parsedMin + 1;

  const handleStartGame = () => {
    if (!parsedConfig) return;
    setConfig(parsedConfig);
    setGameState(initializeGame(parsedConfig));
    setGuessError("");
    setIsConfiguring(false);
  };

  const handleGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameState) return;

    if (inputValue.trim() === "") return;

    const guess = parseWholeNumber(inputValue);

    if (
      isNaN(guess) ||
      guess < config.minNumber ||
      guess > config.maxNumber
    ) {
      // Keep the input so the player can fix it, and say why it was rejected
      setGuessError(
        interpolate(texts.upDownNumberRangeError, {
          min: config.minNumber,
          max: config.maxNumber,
        }),
      );
      return;
    }

    const newState = processGuess(gameState, guess, config);
    setGameState(newState);
    setInputValue("");
    setGuessError("");
  };

  const handleReset = () => {
    setIsConfiguring(true);
    setGameState(null);
    setInputValue("");
    setGuessError("");
  };

  const getMessage = () => {
    if (!gameState) return null;

    if (gameState.gameStatus === "won") {
      return (
        <div className="text-center py-6">
          <div className="text-6xl mb-4">🎉</div>
          <h2 className="text-3xl font-bold text-green-600 mb-2">
            {texts.upDownWinTitle}
          </h2>
          <p className="text-xl text-gray-700">
            {interpolate(texts.upDownWinMessage, {
              number: gameState.secretNumber,
            })}
          </p>
        </div>
      );
    }

    if (gameState.gameStatus === "lost") {
      return (
        <div className="text-center py-6">
          <div className="text-6xl mb-4">😢</div>
          <h2 className="text-3xl font-bold text-red-600 mb-2">
            {texts.upDownLoseTitle}
          </h2>
          <p className="text-xl text-gray-700">
            {interpolate(texts.upDownLoseMessage, {
              number: gameState.secretNumber,
            })}
          </p>
        </div>
      );
    }

    if (gameState.lastResult === "higher") {
      return (
        <div className="text-center py-4">
          <div className="text-5xl mb-2">⬆️</div>
          <p className="text-2xl font-bold text-blue-600">
            {texts.upDownHigherHint}
          </p>
        </div>
      );
    }

    if (gameState.lastResult === "lower") {
      return (
        <div className="text-center py-4">
          <div className="text-5xl mb-2">⬇️</div>
          <p className="text-2xl font-bold text-orange-600">
            {texts.upDownLowerHint}
          </p>
        </div>
      );
    }

    return (
      <div className="text-center py-4 text-gray-500">
        <p className="text-lg">{texts.upDownFirstGuess}</p>
      </div>
    );
  };

  return (
    <GameShell
      title={texts.upDownGameTitle}
      description={interpolate(texts.upDownLongDescription, {
        min: DEFAULT_CONFIG.minNumber,
        max: DEFAULT_CONFIG.maxNumber,
        attempts: DEFAULT_CONFIG.maxAttempts,
      })}
    >
      {isConfiguring ? (
        <div className="space-y-6">
          <div className="bg-purple-50 rounded-lg p-6">
            <h2 className="text-2xl font-bold text-purple-800 mb-4 text-center">
              {texts.upDownConfigTitle}
            </h2>
            <p className="text-center text-gray-800 mb-6">
              {texts.upDownConfigSubtitle}
            </p>

            <div className="space-y-4">
              {/* Min Number Input */}
              <div>
                <label
                  htmlFor="min-number"
                  className="block text-sm font-semibold text-gray-900 mb-2"
                >
                  {interpolate(texts.upDownMinLabel, {
                    max: SAFE_LIMITS.maxNumber - 1,
                  })}
                </label>
                <input
                  id="min-number"
                  type="number"
                  value={minNumberInput}
                  onChange={(e) => setMinNumberInput(e.target.value)}
                  min={1}
                  max={SAFE_LIMITS.maxNumber - 1}
                  aria-invalid={configErrors.minNumber}
                  className={inputClass(configErrors.minNumber)}
                  placeholder="1"
                />
                {configErrors.minNumber && (
                  <p className={errorTextClass}>
                    {interpolate(texts.upDownNumberRangeError, {
                      min: 1,
                      max: SAFE_LIMITS.maxNumber - 1,
                    })}
                  </p>
                )}
              </div>

              {/* Max Number Input */}
              <div>
                <label
                  htmlFor="max-number"
                  className="block text-sm font-semibold text-gray-900 mb-2"
                >
                  {interpolate(texts.upDownMaxLabel, {
                    min: lowestMax,
                    max: SAFE_LIMITS.maxNumber,
                  })}
                </label>
                <input
                  id="max-number"
                  type="number"
                  value={maxNumberInput}
                  onChange={(e) => setMaxNumberInput(e.target.value)}
                  min={lowestMax}
                  max={SAFE_LIMITS.maxNumber}
                  aria-invalid={configErrors.maxNumber}
                  className={inputClass(configErrors.maxNumber)}
                  placeholder="100"
                />
                {configErrors.maxNumber && (
                  <p className={errorTextClass}>
                    {interpolate(texts.upDownNumberRangeError, {
                      min: lowestMax,
                      max: SAFE_LIMITS.maxNumber,
                    })}
                  </p>
                )}
              </div>

              {/* Max Attempts Input */}
              <div>
                <label
                  htmlFor="max-attempts"
                  className="block text-sm font-semibold text-gray-900 mb-2"
                >
                  {interpolate(texts.upDownAttemptsLabel, {
                    max: SAFE_LIMITS.maxAttempts,
                  })}
                </label>
                <input
                  id="max-attempts"
                  type="number"
                  value={maxAttemptsInput}
                  onChange={(e) => setMaxAttemptsInput(e.target.value)}
                  min={1}
                  max={SAFE_LIMITS.maxAttempts}
                  aria-invalid={configErrors.maxAttempts}
                  className={inputClass(configErrors.maxAttempts)}
                  placeholder="5"
                />
                {configErrors.maxAttempts && (
                  <p className={errorTextClass}>
                    {interpolate(texts.upDownNumberRangeError, {
                      min: 1,
                      max: SAFE_LIMITS.maxAttempts,
                    })}
                  </p>
                )}
              </div>
            </div>

            {/* Start Game Button */}
            <button
              onClick={handleStartGame}
              disabled={!parsedConfig}
              className={`w-full mt-6 py-3 rounded-lg transition-colors font-semibold text-lg ${
                parsedConfig
                  ? "bg-purple-600 text-white hover:bg-purple-700"
                  : "bg-gray-300 text-gray-500 cursor-not-allowed"
              }`}
            >
              {texts.upDownStartGame}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Game Status */}
          <div className="bg-purple-50 rounded-lg p-4">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm text-gray-800">
                  {texts.upDownRemainingAttempts}
                </p>

                <p className="text-3xl font-bold text-purple-600">
                  {gameState?.remainingAttempts}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-800">
                  {texts.upDownRangeLabel}
                </p>
                <p className="text-xl font-semibold text-gray-700">
                  {config.minNumber} - {config.maxNumber}
                </p>
              </div>
            </div>
          </div>

          {/* Message Area */}
          <div className="bg-gray-50 rounded-lg min-h-[150px] flex items-center justify-center">
            {getMessage()}
          </div>

          {/* Input Form */}
          {gameState?.gameStatus === "playing" && (
            <form onSubmit={handleGuess} className="space-y-4">
              <div>
                <label
                  htmlFor="guess-input"
                  className="block text-sm font-semibold text-gray-900 mb-2"
                >
                  {texts.upDownGuessLabel}
                </label>
                <input
                  id="guess-input"
                  type="number"
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    setGuessError("");
                  }}
                  min={config.minNumber}
                  max={config.maxNumber}
                  className="w-full px-4 py-3 border-2 border-purple-300 rounded-lg focus:outline-none focus:border-purple-500 text-lg text-center font-semibold text-black"
                  placeholder={`${config.minNumber} - ${config.maxNumber}`}
                  autoFocus
                  required
                  aria-invalid={guessError !== ""}
                />
                {guessError && (
                  <p className={errorTextClass} role="alert">
                    {guessError}
                  </p>
                )}
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-semibold text-lg"
              >
                {texts.upDownMakeGuess}
              </button>
            </form>
          )}

          {/* Reset Button */}
          {gameState?.gameStatus !== "playing" && (
            <button
              onClick={handleReset}
              className="w-full py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-semibold text-lg"
            >
              {texts.actionPlayAgain}
            </button>
          )}

          {/* History */}
          {gameState?.lastGuess !== null && (
            <div className="text-center text-sm text-gray-500">
              <p>
                {texts.upDownLastGuess}{" "}
                <span className="font-semibold">{gameState?.lastGuess}</span>
              </p>
            </div>
          )}
        </div>
      )}
    </GameShell>
  );
}
