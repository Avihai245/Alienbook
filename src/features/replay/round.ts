// A finished round that can be shared.
import { challengeText } from "@/features/challenge/challenge";
import { formatScore, type GameEntry } from "@/features/extras/games/catalog";

export type Round = { game: string; score: number; film: File | null; picture: Blob | null; /** They beat the score they were sent. */ beat: boolean; /** The post that challenged them. */ from?: string };
/** The words to start with. They can change them. */
export const roundText = (g: GameEntry, score: number, beat: boolean) => (beat ? `I beat it: ${formatScore(g, score)} in ${g.name}. Your turn.` : challengeText(g, score));
