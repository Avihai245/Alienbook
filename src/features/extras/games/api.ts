"use client";
import { rpc } from "@/features/extras/shared/api";
import type { Profile } from "@/lib/types";

export type SubmitResult = { stored: boolean; game: string; score: number; personal_best: boolean; previous_best: number | null };
export type Leaderboard = {
  game: string | null; name: string | null; lower_is_better: boolean | null; players: number;
  entries: { rank: number; score: number; achieved_at: string; is_me: boolean; being: Profile }[];
  me: { rank: number; score: number } | null;
};
export type Bests = Record<string, { best: number; plays: number }>;

/** Scores are validated, bounded and rate-limited by the server (submit_game_score). */
export const submitGameScore = (game: string, score: number) => rpc<SubmitResult>("submit_game_score", { _game: game, _score: Math.round(score) });
export const gameLeaderboard = (game: string, limit = 25) => rpc<Leaderboard>("game_leaderboard", { _game: game, _limit: limit });
export const myGameBests = () => rpc<Bests>("my_game_bests");
