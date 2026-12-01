import { useEffect, useState } from "react";
import { App } from "../app/App";
import { SET_UP } from "../journeys/catalogue-kit";
import { installApp, removeApp } from "../host/testing";
import { createOnboardingRepository, emptyOnboardingRecord } from "../services/onboarding-state";
import { createPlaygroundMock, installPlaygroundLogs, type HostKind, type PlaygroundMock } from "./mock-room";
import { DevPanel } from "./DevPanel";

/* The playground's page: the real app (App, without its runtime) on the mock's room, and the dev panel floating over it.
 * The mock stands in for the runtime: its actions are the page's `window.sidevoiceActions`, and the controls the runtime
 * binds by id are bound while the page is up (mock-room.ts). */

/** The mock for `kind`, made ready before anything draws: the app injected (the desktop app's page) or none (a browser's),
 *  the fixture logs, and the actions. `dispose` takes it all away again (a test's cleanup). */
export function preparePlayground(kind: HostKind): { mock: PlaygroundMock; dispose(): void } {
  const mock = createPlaygroundMock(kind);
  if (mock.members) installApp(mock.members); else removeApp();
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

export function Playground({ mock, setup = false, panel = true }: { mock: PlaygroundMock; setup?: boolean; panel?: boolean }) {
  const [repository] = useState(() => memoryRepository(setup));
  useEffect(() => mock.bind(document), [mock]);
  return (
    <>
      <App store={mock.store} runtime={false} onboarding={{ repository }} />
      {panel && <DevPanel mock={mock} setup={setup} />}
    </>
  );
}
