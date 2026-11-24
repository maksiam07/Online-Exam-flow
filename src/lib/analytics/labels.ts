import type { DifficultyBand, DiscriminationBand } from "@/lib/domain/analytics";

export const DIFFICULTY_BAND_LABEL: Record<DifficultyBand, string> = {
  EASY: "Easy",
  MODERATE: "Moderate",
  HARD: "Hard",
};

export const DISCRIMINATION_BAND_LABEL: Record<DiscriminationBand, string> = {
  VERY_GOOD: "Very good",
  GOOD: "Good",
  FAIR: "Fair",
  POOR: "Poor — review",
  NEGATIVE: "Negative — check the key",
};
