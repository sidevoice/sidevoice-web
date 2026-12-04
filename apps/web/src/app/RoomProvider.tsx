import { useEffect, useRef, type PropsWithChildren } from "react";
import { createRoomStore, installRoomBridge, RoomStoreContext, type RoomStore } from "../state/room-store";
import { installWebLogSources } from "../features/crash-reports/install-log-sources";
import { useRoomShortcuts } from "../state/use-room-shortcuts";
import { CallLayoutContext, createCallLayoutStore, type CallLayoutStore } from "../state/call-layout";
import { errorMessage } from "../features/settings/error-message";
import { onUiLanguage, uiLanguage } from "../i18n/translator";
import { translator } from "../i18n/translator";

let controllerImport: Promise<unknown> | null = null;

interface RoomProviderProps extends PropsWithChildren {
  store?: RoomStore;
  /** How the call is laid out, where a storyboard holds its own (the catalogue: nothing read from or saved to storage). */
  layout?: CallLayoutStore;
  /** Whether the runtime (the controller) runs: off for a storyboard of seeded states. */
  runtime?: boolean;
}

export function RoomProvider({ children, store: suppliedStore, layout: suppliedLayout, runtime = true }: RoomProviderProps) {
  const started = useRef(false);
  const storeRef = useRef<RoomStore | null>(null);
  if (!storeRef.current) storeRef.current = suppliedStore ?? createRoomStore();
  const store = storeRef.current;
  const layoutRef = useRef<CallLayoutStore | null>(null);
  // How the call view is laid out on this device (state/call-layout.ts).
  if (!layoutRef.current) layoutRef.current = suppliedLayout ?? createCallLayoutStore();
  useRoomShortcuts();

  // The theme and the language the page wears (its root's data-theme, and the interface's language), in the facts: the
  // desktop card wears the room's (FLOATING-CARD-SPEC FC12), and a new language projects every word again, at once.
  useEffect(() => {
    const root = document.documentElement;
    const read = () => store.patch({ pageTheme: root.getAttribute("data-theme") === "dark" ? "dark" : "light", pageLanguage: uiLanguage() });
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    const unsubscribe = onUiLanguage(read);
    return () => { observer.disconnect(); unsubscribe(); };
  }, [store]);

  // The logs the viewer reads: the app's own, and each paired machine's core (features/crash-reports/install-log-sources.ts).
  useEffect(() => (runtime ? installWebLogSources(() => store.getState().machines) : undefined), [store, runtime]);

  useEffect(() => {
    installRoomBridge(store, layoutRef.current);
    // Without the runtime (the journeys' storyboard) the store is only what was seeded.
    if (started.current || !runtime) return;
    started.current = true;
    controllerImport ??= import("../services/room-session-controller.js");
    // What could not load is said in words; what it said, behind Details.
    void controllerImport.catch((error: unknown) => {
      // A page that is already gone (a test whose environment was torn down while the runtime was loading) has no one to tell.
      if (typeof window === "undefined") return;
      window.sidevoiceUI?.setBootError(errorMessage(error, { generic: translator()("app.startFailed") }));
    });
  }, [store, runtime]);

  return (
    <RoomStoreContext.Provider value={store}>
      <CallLayoutContext.Provider value={layoutRef.current}>{children}</CallLayoutContext.Provider>
    </RoomStoreContext.Provider>
  );
}
