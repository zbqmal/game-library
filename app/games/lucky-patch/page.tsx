"use client";

import GameShell from "@/app/components/common/GameShell";
import { useGameLibraryTranslations } from "@/app/translation-engine";
import LuckyPatchGame from "./LuckyPatchGame";

export default function LuckyPatchPage() {
  const { texts } = useGameLibraryTranslations();

  return (
    <GameShell
      title={texts.luckyPatchTitle}
      description={texts.luckyPatchPageDescription}
    >
      <LuckyPatchGame />
    </GameShell>
  );
}
