import type { FrequencyTag } from "@/lib/types";

// The five frequency tags a transmission can carry (transmissions.frequency_tag).
export const FREQUENCIES: FrequencyTag[] = ["StarMessage", "Mission", "Activation", "EarthReport", "CosmicArt"];
export const frequencyLabel = (t: string) => t.replace(/([a-z])([A-Z])/g, "$1 $2");
