import { useMemo } from "react";
import { useVariant } from "../../lib/variants";
import { CANDIDATE_COLOURS, CANDIDATE_EYES, CANDIDATE_SLOTS, type CandidatePicks } from "./creature/catalogue";

/* VARIANTS (operator to pick, night shift 2026-11-29, sidevoice-web#643): the preview's cards put a candidate ear, eye
 * type, accessory or colour set on every creature on the page, so each option is seen on the real creatures, combined
 * with whatever they wear. "today" (the default) puts nothing on: every creature is the one its conversation rolls.
 * A value is the option's label with dashes for spaces. Once the operator picks, the cards and this file go and the
 * chosen options join the catalogue's tables. */
const slug = (label: string) => label.replace(/ /g, "-");
const TODAY = "today";

export const CREATURE_EARS = [TODAY, "bunny", ...CANDIDATE_SLOTS.ears.map(([label]) => slug(label))] as const;
export const CREATURE_EYES = [TODAY, ...CANDIDATE_EYES.map(([label]) => slug(label))] as const;
export const CREATURE_ACCESSORY = [TODAY, ...(["head", "face", "eyewear"] as const).flatMap((key) => CANDIDATE_SLOTS[key].map(([label]) => slug(label)))] as const;
export const CREATURE_COLOURS = [TODAY, ...Object.keys(CANDIDATE_COLOURS)] as const;

const label = (value: string) => (value === TODAY ? undefined : value.replace(/-/g, " "));

/** What the open cards put on every creature (nothing by default), and a key that changes with it. */
export function useCreatureCandidates(): { picks: CandidatePicks; key: string } {
  const ears = useVariant<string>("creatureEars", CREATURE_EARS);
  const eyes = useVariant<string>("creatureEyes", CREATURE_EYES);
  const accessory = useVariant<string>("creatureAccessory", CREATURE_ACCESSORY);
  const colours = useVariant<string>("creatureColours", CREATURE_COLOURS);
  return useMemo(() => {
    const picks: CandidatePicks = { ears: label(ears), eyes: label(eyes), accessory: label(accessory), colours: colours === TODAY ? undefined : colours };
    const key = [ears, eyes, accessory, colours].every((v) => v === TODAY) ? "" : [ears, eyes, accessory, colours].join("|");
    return { picks, key };
  }, [ears, eyes, accessory, colours]);
}
