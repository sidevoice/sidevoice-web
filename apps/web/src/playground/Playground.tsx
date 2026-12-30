import { useEffect, useState } from "react";
import { App } from "../app/App";
import { SET_UP } from "../journeys/catalogue-kit";
import { installApp, removeApp } from "../host/testing";
import { createOnboardingRepository, emptyOnboardingRecord } from "../services/onboarding-state";
import { createPlaygroundMock, installPlaygroundLogs, type HostKind, type PlaygroundMock } from "./mock-room";
import { standCamera } from "./stand-in-camera";
import { DevPanel } from "./DevPanel";
import { NoticePlacementContext, type NoticePlacement } from "../features/settings/ProviderConnect";
import { openSettings } from "../features/settings/open-settings";

/* The playground's page: the real app (App, without its runtime) on the mock's room, and the dev panel floating over it.
 * The mock stands in for the runtime: its actions are the page's `window.sidevoiceActions`, and the controls the runtime
 * binds by id are bound while the page is up (mock-room.ts). */

/** The mock for `kind`, made ready before anything draws: the app injected (the desktop app's page) or none (a browser's),
 *  the stand-in camera with it where the panel has it on, the fixture logs, and the actions. `dispose` takes it all away
 *  again (a test's cleanup). */
export function preparePlayground(kind: HostKind, withCamera = false): { mock: PlaygroundMock; dispose(): void } {
  const mock = createPlaygroundMock(kind);
  if (mock.members) installApp(mock.members); else removeApp();
  if (withCamera) standCamera(true);
  const removeLogs = installPlaygroundLogs();
  window.sidevoiceActions = mock.actions;
  return {
    mock,
    dispose() {
      mock.dispose();
      removeLogs();
      removeApp();
      if (window.sidevoiceActions === mock.actions) delete window.sidevoiceActions;
    },
  };
}

/** The setup's record, kept in memory: done on this release, or empty for the first-run setup (`setup`). Never this
 *  browser's storage, so a reload is set up again. */
function memoryRepository(setup: boolean) {
  const memory = new Map([["sidevoice.onboarding", JSON.stringify(setup ? emptyOnboardingRecord() : { ...emptyOnboardingRecord(), ...SET_UP })]]);
  return createOnboardingRepository({ getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value) });
}

/** The provider notice's placement as the address names it, else the recommended one. */
export const readNotice = (asked: string | null): NoticePlacement => asked === "line" || asked === "alert" ? asked : "hint";

export function Playground({ mock, setup = false, panel = true, notice: asked = "hint", providers = false }: { mock: PlaygroundMock; setup?: boolean; panel?: boolean; notice?: NoticePlacement; providers?: boolean }) {
  const [notice, setNotice] = useState(asked);
  const [repository] = useState(() => memoryRepository(setup));
  useEffect(() => mock.bind(document), [mock]);
  useEffect(() => {
    if (!providers) return;
    void mock.actions.saveProviderKey("elevenlabs", null).then(() => openSettings({ section: "providers" }, mock.store));
  }, [mock, providers]);
  return (
    <NoticePlacementContext.Provider value={notice}>
      <App store={mock.store} runtime={false} onboarding={{ repository }} />
      {panel && <DevPanel mock={mock} setup={setup} notice={notice} onNotice={setNotice} />}
    </NoticePlacementContext.Provider>
  );
}
