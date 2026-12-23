import { useSyncExternalStore } from "react";

/* TEMPORARY: the two looks of the person's pill, side by side until one is picked; then this file and the look that lost go.
 *   a  five bars and no microphone; the voice opens from the middle, and the five turn as one into five lines of text.
 *   b  the microphone and a fine wave; the microphone leaves and the lines turn into three rows of words.
 * The app draws `a`. `/playground`'s pill page switches them, and slows every pill down to be looked at (`speed`). */
export type TurnLook = "a" | "b";

let look: TurnLook = "a", speed = 1;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function setTurnLook(next: TurnLook) { look = next; for (const listener of listeners) listener(); }
export function useTurnLook(): TurnLook { return useSyncExternalStore(subscribe, () => look, () => look); }
export function setTurnSpeed(next: number) { speed = next; }
export const turnSpeed = () => speed;
