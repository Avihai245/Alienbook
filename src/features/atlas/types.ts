// The Atlas: Alienbook's knowledge base on lineages, disclosure history and the road to 2027.
// Every statement carries a ledger so readers always know what kind of claim they are reading.
import type { SpeciesKey } from "@/features/species/species";

/** documented: official records, peer-reviewed or archival fact. testimony: sworn or on-record first-person
 *  accounts. tradition: myth, scripture, folklore. channelled: received through mediums or contactees.
 *  hypothesis: a proposed explanation by a named researcher. */
export type Ledger = "documented" | "testimony" | "tradition" | "channelled" | "hypothesis";

export type Source = { label: string; year?: string; kind: Ledger; url?: string };

export type Dossier = {
  key: SpeciesKey;
  aka: string[];
  /** Where the tradition places their home, plus any real astronomy about that place. */
  home: string;
  homeFact?: string;
  /** When and through whom they entered the modern conversation. */
  firstSeen: string;
  story: string[];
  appearance: string;
  whereNow: string;
  amongUs: string;
  activation: string[];
  skeptic: string;
  sources: Source[];
  question: string;
};

export type TimelineEvent = { date: string; year: number; title: string; body: string; kind: Ledger; era: "early" | "bluebook" | "cold" | "modern" | "disclosure"; url?: string; tags?: string[] };

export type ArchiveItem = {
  id: string;
  title: string;
  year: string;
  kind: "video" | "document" | "hearing" | "film" | "portal";
  ledger: Ledger;
  where: string;
  url?: string;
  summary: string;
  watchFor: string;
};
