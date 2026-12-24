import type { Ledger } from "@/features/atlas/types";
// How the Record labels what an entry rests on, in the words a share card uses.
export const LEDGER_LINE: Record<Ledger, string> = {
  documented: "Documented: official records and published evidence",
  testimony: "Testimony: what witnesses have said on the record",
  tradition: "Tradition: what old texts and cultures say",
  channelled: "Channelled: a contact tradition's own account",
  hypothesis: "Hypothesis: an idea, not a finding",
};
