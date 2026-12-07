import { useState, type CSSProperties } from "react";
import { App } from "../app/App";
import { createOnboardingRepository, emptyOnboardingRecord } from "../services/onboarding-state";
import { SET_UP, Screen, useSeededStores, type SeededLayout } from "./catalogue-kit";

/* The room's whole page for the catalogue's stories (Product/Room/RoomShell, Product/Updates/UpdateNotice): beside the kit,
 * not in it, for it draws the app itself and the kit stands in for what the app is drawn on. */

/** The whole room page, the app's own (App) without its runtime, as the journeys' storyboard draws it: the room's store
 *  seeded with `facts` and the layout with `layout` (useSeededStores), the setup done on this release (its
 *  record kept in memory), in a screen-sized box (Screen). The app's stylesheet lays the room out under #root (app.css).
 *  `stores`: the room's stores the story made itself (useSeededStores), to change its facts as it goes (a live story). */
export function RoomPage({ facts, layout, height, stores: given }: { facts: Record<string, unknown>; layout?: SeededLayout; height?: CSSProperties["height"];
  stores?: ReturnType<typeof useSeededStores> }) {
  const own = useSeededStores(facts, layout);
  const stores = given ?? own;
  const [repository] = useState(() => {
    const memory = new Map([["sidevoice.onboarding", JSON.stringify({ ...emptyOnboardingRecord(), ...SET_UP })]]);
    return createOnboardingRepository({ getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value) });
  });
  return <Screen height={height}><div id="root"><App store={stores.store} layout={stores.layout} runtime={false} onboarding={{ repository }} /></div></Screen>;
}
