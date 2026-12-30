import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { Answers } from "./questions";

export type CensusResults = {
  minimum: number;
  /** open: enough answers to show percentages. total and percent stay empty until then. */
  questions: Record<string, { total: number | null; open: boolean; percent: Record<string, number> | null }>;
  mine: Answers;
};

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}
export const getCensus = () => call<CensusResults>("census_results");
export const answerCensus = (answers: Answers) => call<CensusResults>("census_answer", { _answers: answers });
export const forgetCensus = () => call<null>("census_forget");
