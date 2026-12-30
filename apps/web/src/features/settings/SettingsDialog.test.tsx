import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { withMicrophone } from "./with-microphone.test-util";
import { SettingsDialog } from "./SettingsDialog";
import { KEYBOARD_QUERY } from "./ShortcutsSettings";
import { DEVELOPER_MODE_KEY, setDeveloperMode } from "./developer-mode";
import { DEV_TURN_TUNING_KEY } from "./TurnTuningDev";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { defaultVoiceSettings, editVoiceSettings } from "../../services/voice-settings.js";
import type { CatalogView } from "../../services/model-catalogs.js";
import type { SidevoiceActions } from "../../state/room-types";
import { chooseOption } from "../../test/select";
import { tooltipOf } from "../../test/tooltip";
import { MICROPHONE_PICKER } from "../call/AudioDevices";

vi.mock("../../services/room-session-controller.js", () => ({}));
afterEach(cleanup);

/* Settings as a screen of sections: the store says which one shows, and Save waits while a chosen model is not ready. */

const build = (id: string, installed: boolean) => ({ id, backend: "sherpa-onnx", precision: "int8", downloadBytes: 63e6, memoryMb: 1, available: true, reasons: [], installed });
const model = (id: string, family: string, task: string, installed = true) =>
  ({ id, family, capabilities: [task], parametersM: 1, license: "MIT", languages: ["es"], voices: [], installed, builds: [build(id + "/int8", installed)], recommendedBuild: id + "/int8" });
const catalogs = [{ id: "local", name: null, status: { stale: false }, models: [
  model("whisper-base", "whisper", "stt"), model("whisper-small", "whisper", "stt", false), model("kokoro-82m-v1.0", "kokoro", "tts"),
] }] as unknown as CatalogView[];

function open(draftModel: string) {
  const store = createRoomStore();
  const settings = defaultVoiceSettings();
  act(() => store.patch({ voiceSettings: settings, voiceDraft: { ...settings, stt: { ...settings.stt, model: draftModel } },
    voiceCatalogue: { state: "ready", catalogs, error: "" }, settingsSection: "general" }));
  window.sidevoiceActions = { editVoice: vi.fn(), installVoiceModel: vi.fn(), loadVoiceCatalogue: vi.fn() } as unknown as SidevoiceActions;
  render(<RoomProvider store={store}><SettingsDialog /></RoomProvider>);
  // The runtime opens it (showModal); here it is simply open.
  document.getElementById("language-settings")!.setAttribute("open", "");
  return store;
}

test("the sections are General, Transcription, Voice, Call, Permissions, Providers, Machines and Advanced, one showing at a time", () => {
  withMicrophone();
  open("whisper-base");
  expect([...document.querySelectorAll(".settings-nav > button")].map((button) => button.textContent)).toEqual(["General", "Transcription", "Voice", "Call", "Permissions", "Providers", "Machines", "Advanced"]);
  expect(document.getElementById("pane-general")).not.toHaveAttribute("hidden");
  fireEvent.click(document.getElementById("settings-advanced")!);
  expect(document.getElementById("pane-general")).toHaveAttribute("hidden");
  expect(document.getElementById("pane-advanced")).not.toHaveAttribute("hidden");
  expect(document.getElementById("settings-advanced")).toHaveAttribute("aria-current", "page");
  expect(document.getElementById("voice-idle-unload")).toBeInTheDocument();
  expect(document.getElementById("reset-settings")).toBeInTheDocument();
  fireEvent.click(document.getElementById("settings-call")!);
  expect(document.getElementById("voice-end-of-turn")).toBeInTheDocument();
  expect(screen.getByRole("radiogroup", { name: "Thinking sound" })).toBeInTheDocument();
});

// A language the site does not speak opens its English pages.
test.each([
  ["en", "Privacy policy (opens in a new tab)", "Support (opens in a new tab)", "https://sidevoice.ai"],
  ["es", "Política de privacidad (se abre en una pestaña nueva)", "Soporte (se abre en una pestaña nueva)", "https://sidevoice.ai/es"],
  ["it", "Informativa sulla privacy (si apre in una nuova scheda)", "Assistenza (si apre in una nuova scheda)", "https://sidevoice.ai"],
])("General links the site's privacy policy and support, outside the app, in the interface's language where the site has it: %s", (language, privacy, support, site) => {
  onTestFinished(() => localStorage.removeItem("sidevoice.settings"));
  localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: language }));
  open("whisper-base");
  for (const [name, page] of [[privacy, "privacy"], [support, "support"]]) {
    const link = screen.getByRole("link", { name });
    expect(link).toHaveAttribute("href", site + "/" + page);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
});

/** A frame after Settings opened: it is up, and a section switched from then on crossfades. */
const settle = () => act(async () => { await new Promise((resolve) => requestAnimationFrame(resolve)); });

test("a desktop's nav has one indicator for the current section, and a section's page crossfades in from the way the nav moved", async () => {
  withMicrophone();
  open("whisper-base");
  await settle();
  const indicator = document.querySelector(".settings-nav > .ui-nav-indicator");
  expect(indicator).toHaveAttribute("aria-hidden", "true");
  // The nav stays a navigation (per-component §25): its entries keep aria-current, and nothing else in it is a button.
  expect(document.getElementById("settings-general")).toHaveAttribute("aria-current", "page");
  fireEvent.click(document.getElementById("settings-advanced")!);
  const general = document.getElementById("pane-general")!, advanced = document.getElementById("pane-advanced")!;
  // The page left is hidden as before (and inert while it fades); the stylesheet draws its fade only where motion is allowed.
  expect(general).toHaveAttribute("hidden");
  expect(general).toHaveAttribute("data-pane", "out");
  expect(general).toHaveAttribute("inert");
  expect(advanced).not.toHaveAttribute("hidden");
  expect(advanced).toHaveAttribute("data-pane", "in");
  expect(advanced).toHaveAttribute("data-way", "forward");
  // A switch mid-flight undoes the last one at once; the page that was still coming in goes at once (no fade from full),
  // and up the list the new page comes from above.
  fireEvent.click(document.getElementById("settings-voice")!);
  expect(general).not.toHaveAttribute("data-pane");
  expect(general).not.toHaveAttribute("inert");
  expect(advanced).toHaveAttribute("hidden");
  expect(advanced).not.toHaveAttribute("data-pane");
  const voice = document.getElementById("pane-voice")!;
  expect(voice).toHaveAttribute("data-way", "back");
  await waitFor(() => expect(voice).not.toHaveAttribute("data-pane"));
  // Settled, a switch fades the page left out again.
  fireEvent.click(document.getElementById("settings-call")!);
  expect(voice).toHaveAttribute("data-pane", "out");
  expect(document.getElementById("pane-call")).toHaveAttribute("data-way", "forward");
});

test("Settings opened straight onto a section (shown, then the place set, as openSettings does) does not crossfade", async () => {
  withMicrophone();
  const store = open("whisper-base");
  // Shown and the place set in the same turn, before a frame: the page it opens at, not a switch.
  const dialog = document.getElementById("language-settings")!;
  dialog.removeAttribute("open");
  await settle();
  act(() => { dialog.setAttribute("open", ""); store.patch({ settingsSection: "advanced" }); });
  expect(document.getElementById("pane-advanced")).not.toHaveAttribute("hidden");
  expect(document.getElementById("pane-advanced")).not.toHaveAttribute("data-pane");
  expect(document.getElementById("pane-general")).not.toHaveAttribute("data-pane");
  // Closed, nothing switches either.
  dialog.removeAttribute("open");
  await settle();
  act(() => store.patch({ settingsSection: "voice" }));
  expect(document.getElementById("pane-voice")).not.toHaveAttribute("data-pane");
});

/** A device with a mouse or a trackpad, where a keyboard is all but certain (jsdom's media queries match nothing). */
function withKeyboard() {
  const matchMedia = window.matchMedia;
  window.matchMedia = ((media: string) => ({ ...matchMedia(media), matches: media === KEYBOARD_QUERY })) as typeof window.matchMedia;
  onTestFinished(() => { window.matchMedia = matchMedia; });
}

/** The desktop app, as its bridge shows it: the global mute shortcut and the call controls' setting. */
function inDesktopApp() {
  const shortcut = { accelerator: "Cmd+Shift+M", label: "⇧⌘M", state: "on", alternatives: [], voiceOver: false };
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: {
    muteShortcut: { get: vi.fn(async () => shortcut), set: vi.fn(async () => shortcut) },
    callControls: { settings: vi.fn(async () => ({ alwaysShown: false })), setAlwaysShown: vi.fn(async (alwaysShown: boolean) => ({ alwaysShown })) },
  } } });
  onTestFinished(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
}

const navLabels = () => [...document.querySelectorAll(".settings-nav > button")].map((button) => button.textContent);

test("Shortcuts shows where a keyboard is likely, after Permissions, and opens", async () => {
  withKeyboard();
  withMicrophone();
  const store = open("whisper-base");
  expect(navLabels()).toEqual(["General", "Transcription", "Voice", "Call", "Permissions", "Shortcuts", "Providers", "Machines", "Advanced"]);
  act(() => store.patch({ settingsSection: "shortcuts" }));
  expect(store.getState().facts.settingsSection).toBe("shortcuts");
  expect(document.getElementById("pane-shortcuts")).not.toHaveAttribute("hidden");
  expect(within(document.getElementById("pane-shortcuts")!).getByText("In Sidevoice")).toBeInTheDocument();
});

test("in the desktop app Shortcuts shows with its global shortcuts, and the floating card has its own section after Call", async () => {
  inDesktopApp();
  open("whisper-base");
  expect(navLabels()).toContain("Shortcuts");
  expect(navLabels().slice(3, 5)).toEqual(["Call", "Floating card"]);
  fireEvent.click(document.getElementById("settings-call")!);
  const call = document.getElementById("pane-call")!;
  expect(call).not.toHaveTextContent("Mute shortcut");
  expect(call).not.toHaveTextContent("Always show the call controls");
  fireEvent.click(document.getElementById("settings-floating-card")!);
  const card = document.getElementById("pane-floating-card")!;
  // In the decided order: Style, Size, (Preferred position and Reset, where the app offers them,) Always show.
  expect(within(card).getByRole("radio", { name: /Picture in picture/ })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(within(card).getByRole("radio", { name: /Card/ }));
  expect(JSON.parse(localStorage.getItem("sidevoice.floatingCard")!)).toEqual({ format: "card", size: "m" });
  expect(within(card).getByRole("radio", { name: "Medium" })).toHaveAttribute("aria-checked", "true");
  expect(await within(card).findByRole("switch", { name: "Always show the call controls" })).toBeInTheDocument();
  localStorage.removeItem("sidevoice.floatingCard");
});

/** The desktop app that can reset its machine (macOS): `host.data` with deleteAll, and uninstall where it has it. */
function withReset({ uninstall }: { uninstall: boolean }) {
  const data = { pairings: { read: vi.fn(async () => ({ pairings: [] })), write: vi.fn(async () => {}) },
    deleteAll: vi.fn(), resetReport: vi.fn(async () => null), ...(uninstall ? { uninstall: vi.fn() } : {}) };
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { pairings: data.pairings, reset: data } } });
  onTestFinished(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
}

test("a browser has no Danger zone, and no section of its own anywhere", () => {
  withMicrophone();
  open("whisper-base");
  expect(navLabels()).not.toContain("Danger zone");
  expect(document.querySelector(".danger-zone")).toBeNull();
  expect(document.getElementById("delete-all-sidevoice-data")).toBeNull();
});

test.each([false, true])("the desktop app's Danger zone is the last group of Advanced, in red, not a section (uninstall: %s)", (uninstall) => {
  withMicrophone();
  withReset({ uninstall });
  open("whisper-base");
  expect(navLabels()).not.toContain("Danger zone");
  const groups = [...document.querySelectorAll("#pane-advanced .ui-group")];
  const last = groups.at(-1)!;
  expect(last).toHaveClass("danger-group");
  expect(last.querySelector(".ui-group-title")).toHaveTextContent("Danger zone");
  expect(last.querySelector("#delete-all-sidevoice-data")).toBeInTheDocument();
  expect(!!last.querySelector("#uninstall-sidevoice")).toBe(uninstall);
});

test("General: this device's name, then the interface's language", () => {
  open("whisper-base");
  expect([...document.querySelectorAll("#pane-general .ui-row-label")].map((label) => label.textContent))
    .toEqual(["This device’s name", "Language"]);
  expect(document.getElementById("ui-language")!.closest(".ui-select")!.querySelector('[data-icon-key="language"]')).toBeNull();
});

/** Leaving Settings: the back arrow before the title, the button whose click the runtime binds to close it. */
const leave = () => document.getElementById("settings-close") as HTMLButtonElement;
const head = () => document.querySelector<HTMLElement>("#language-settings .ui-dialog-head")!;

test("Settings is left by a back arrow before its title, named Back; there is no × any more", () => {
  open("whisper-base");
  expect(head().firstElementChild).toBe(leave());
  expect(leave().nextElementSibling).toContainElement(document.getElementById("settings-title"));
  expect(leave()).toHaveAttribute("type", "button");
  expect(leave()).not.toHaveAttribute("hidden");
  expect(leave()).toHaveAccessibleName("Back");
  expect(tooltipOf(leave())).toBe("Close Settings and return to your conversations");
  expect(leave().querySelector("svg")).toHaveAttribute("data-icon-key", "arrowLeft");
  // The arrow is the header's only button: no close × at its end.
  expect(head().querySelectorAll("button")).toHaveLength(1);
  expect(head().querySelector('.ui-dialog-close, [data-icon-key="close"]')).toBeNull();
});

test("in Spanish the arrow that leaves Settings is Volver", () => {
  localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: "es" }));
  try {
    open("whisper-base");
    expect(leave()).toHaveAccessibleName("Volver");
    expect(tooltipOf(leave())).toBe("Cerrar la configuración y volver a tus conversaciones");
  } finally {
    localStorage.removeItem("sidevoice.settings");
  }
});

test("Escape still closes Settings: its cancel is left to the dialog, whichever section shows", () => {
  open("whisper-base");
  const dialog = document.getElementById("language-settings")!;
  for (const section of ["general", "advanced"]) {
    fireEvent.click(document.getElementById("settings-" + section)!);
    const escape = new Event("cancel", { cancelable: true });
    dialog.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
  }
});

test("no Save: a model chosen that is not here says the one in use stays until it is ready", () => {
  open("whisper-small");
  expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  fireEvent.click(document.getElementById("settings-transcription")!);
  expect(document.getElementById("stt-model-card")).toHaveTextContent("Will switch when ready: whisper-base stays in use until then.");
});

test("a chosen model already in use says nothing about switching", () => {
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-transcription")!);
  expect(document.getElementById("stt-model-card")).not.toHaveTextContent("Will switch when ready");
});

test("the thinking sound and the screen are this device's, applied at once", () => {
  localStorage.removeItem("sidevoice.call-preferences");
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-call")!);
  expect(screen.getByRole("radio", { name: "Screen off" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("radio", { name: "Always" }));
  expect(JSON.parse(localStorage.getItem("sidevoice.call-preferences")!).presence).toBe("always");
  localStorage.removeItem("sidevoice.call-preferences");
});

test("while the agent works: when, then which sound, its volume, its frequency and a try, all off with the sound", () => {
  localStorage.removeItem("sidevoice.call-preferences");
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-call")!);
  const group = screen.getByText("While the agent works").closest(".ui-group")!;
  expect([...group.querySelectorAll(".ui-row-label")].map((label) => label.textContent))
    .toEqual(["Thinking sound", "Sound", "Volume", "Frequency", "Try"]);
  expect(within(group as HTMLElement).getByText("Only with the screen off.")).toBeInTheDocument();
  expect(document.getElementById("thinking-sound")).toHaveTextContent("Soft heartbeat");
  expect(within(group as HTMLElement).getByText("0 dB")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("slider", { name: "Volume" }), { target: { value: "-3" } });
  expect(JSON.parse(localStorage.getItem("sidevoice.call-preferences")!)).toMatchObject({ sound: "soft-heartbeat", soundGainDb: -3 });
  expect(within(group as HTMLElement).getByText("every 7–10 s")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("slider", { name: "Frequency" }), { target: { value: "2" } });
  expect(JSON.parse(localStorage.getItem("sidevoice.call-preferences")!)).toMatchObject({ soundGainDb: -3, soundIntervalScale: 1.5 });
  expect(within(group as HTMLElement).getByText("every 10.5–15 s")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "Off" }));
  expect(within(group as HTMLElement).getByText("No sound.")).toBeInTheDocument();
  expect(document.getElementById("thinking-sound")).toBeDisabled();
  expect(screen.getByRole("slider", { name: "Volume" })).toBeDisabled();
  expect(screen.getByRole("slider", { name: "Frequency" })).toBeDisabled();
  expect(document.getElementById("thinking-sound-try")).toBeDisabled();
  fireEvent.click(screen.getByRole("radio", { name: "Always" }));
  expect(within(group as HTMLElement).getByText("Whenever the agent works.")).toBeInTheDocument();
  expect(document.getElementById("thinking-sound-try")).toBeEnabled();
  localStorage.removeItem("sidevoice.call-preferences");
});

/** Each downloaded model listed, in order, with what it is for (its purpose chip, where the layout shows it on the row). */
const listed = (within: Element | null) => [...(within?.querySelectorAll(".downloaded-model") ?? [])]
  .map((row) => [row.getAttribute("data-model"), row.querySelector(".model-purpose")?.getAttribute("data-purpose") ?? null]);

/** Two more models downloaded that nothing uses, for Remove all. */
const withUnused = [{ ...catalogs[0], models: [...catalogs[0].models.filter((entry) => entry.id !== "whisper-small"),
  model("whisper-small", "whisper", "stt"), model("whisper-tiny", "whisper", "stt")] }] as unknown as CatalogView[];

test("Advanced lists the models in one list, those in use first, by what they are for; only one not in use can be deleted", async () => {
  const store = open("whisper-base");
  act(() => store.patch({ modelsRemovable: true }));
  const uninstall = vi.fn(async () => {});
  window.sidevoiceActions = { ...window.sidevoiceActions, uninstallVoiceModel: uninstall } as unknown as SidevoiceActions;
  fireEvent.click(document.getElementById("settings-advanced")!);
  const list = document.getElementById("downloaded-models");
  expect(listed(list)).toEqual([["whisper-base", "transcription"], ["kokoro-82m-v1.0", "voice"]]);
  expect(list?.querySelector(".downloaded-model")).toHaveTextContent("63 MB");
  expect(list?.querySelector(".downloaded-model")).toHaveTextContent("In use");
  // In use: not offered for deletion.
  expect(screen.queryByRole("button", { name: "Delete whisper-base from this device" })).toBeNull();
  // Still in use while only the draft moves off it (the saved settings use it); saved elsewhere, it is not.
  const openai = { catalog: "openai", model: "whisper-1", language: null };
  act(() => store.patch({ voiceDraft: { ...store.getState().facts.voiceDraft!, stt: openai } }));
  expect(screen.queryByRole("button", { name: "Delete whisper-base from this device" })).toBeNull();
  act(() => store.patch({ voiceSettings: { ...store.getState().facts.voiceSettings!, stt: openai } }));
  fireEvent.click(screen.getByRole("button", { name: "Delete whisper-base from this device" }));
  // Asked in its question: the model and what it frees, then that it downloads again if chosen.
  const question = screen.getByRole("alertdialog", { name: "Delete whisper-base from this device and free 63 MB?" });
  expect(question).toHaveAccessibleDescription("It downloads again if you choose it.");
  await act(async () => fireEvent.click(within(question).getByRole("button", { name: "Delete" })));
  expect(uninstall).toHaveBeenCalledWith("whisper-base");
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a delete that fails says why in words: a model still downloading, or one that couldn't be deleted, its detail behind Details", async () => {
  const store = open("whisper-base");
  act(() => store.patch({ modelsRemovable: true, voiceCatalogue: { state: "ready", catalogs: withUnused, error: "" } }));
  const detail = "EBUSY: resource busy or locked, unlink '/models/whisper-tiny.bin'";
  const uninstall = vi.fn(async (id: string) => {
    throw id === "whisper-small" ? Object.assign(new Error("model-installing"), { code: "model-installing" })
      : Object.assign(new Error("uninstall-failed"), { code: "uninstall-failed", detail });
  });
  window.sidevoiceActions = { ...window.sidevoiceActions, uninstallVoiceModel: uninstall } as unknown as SidevoiceActions;
  fireEvent.click(document.getElementById("settings-advanced")!);
  const errorOf = (id: string) => document.querySelector(`[data-model="${id}"] .downloaded-model-error`);

  fireEvent.click(screen.getByRole("button", { name: "Delete whisper-small from this device" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Delete" })));
  expect(uninstall).toHaveBeenCalledWith("whisper-small");
  expect(errorOf("whisper-small")).toHaveTextContent(/^This model is still downloading\. Try again when it finishes\.$/);
  expect(errorOf("whisper-small")!.querySelector(".ui-failure-details")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Delete whisper-tiny from this device" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Delete" })));
  const error = errorOf("whisper-tiny")!;
  expect(error.textContent!.startsWith("Couldn't delete this model.")).toBe(true);
  expect(error.querySelector(".ui-failure-details > .ui-disclosure-panel[hidden] pre")!.textContent).toBe(detail);
  expect(error.textContent!.replace(error.querySelector(".ui-failure-details")!.textContent!, "")).not.toContain("EBUSY");
});

test("the voice detector comes first, is never deletable, and says why right by its name; a row's tags are its purpose then In use", () => {
  const vad = { ...model("silero-vad", "silero-vad", "vad") };
  const withVad = [{ ...withUnused[0], models: [...(withUnused[0] as { models: unknown[] }).models, vad] }] as unknown as CatalogView[];
  const store = open("whisper-base");
  act(() => store.patch({ modelsRemovable: true, voiceCatalogue: { state: "ready", catalogs: withVad, error: "" } }));
  fireEvent.click(document.getElementById("settings-advanced")!);
  const list = document.getElementById("downloaded-models");
  expect(listed(list).map(([id]) => id)).toEqual(["silero-vad", "whisper-base", "kokoro-82m-v1.0", "whisper-small", "whisper-tiny"]);
  expect(screen.queryByRole("button", { name: "Delete silero-vad from this device" })).toBeNull();
  expect(list?.querySelector('[data-model="silero-vad"] .ui-infotip')).not.toBeNull();
  const tags = (id: string) => [...list!.querySelector(`[data-model="${id}"] .downloaded-model-title`)!.children].map((tag) => tag.matches(".ui-infotip") ? "ui-infotip" : tag.matches(".model-purpose") ? "model-purpose" : tag.matches(".downloaded-model-name") ? "downloaded-model-name" : tag.className.split(" ")[0]);
  expect(tags("silero-vad")).toEqual(["downloaded-model-name", "ui-infotip", "model-purpose", "ui-badge"]);
  expect(tags("whisper-base")).toEqual(["downloaded-model-name", "model-purpose", "ui-badge"]);
});

test("Remove all deletes every model not in use, asking first with how many and what it frees, and says which one stayed", async () => {
  const store = open("whisper-base");
  act(() => store.patch({ modelsRemovable: true, voiceCatalogue: { state: "ready", catalogs: withUnused, error: "" } }));
  const uninstall = vi.fn(async (id: string) => { if (id === "whisper-tiny") throw Object.assign(new Error("busy"), { code: "model-in-use" }); });
  window.sidevoiceActions = { ...window.sidevoiceActions, uninstallVoiceModel: uninstall } as unknown as SidevoiceActions;
  fireEvent.click(document.getElementById("settings-advanced")!);
  fireEvent.click(screen.getByRole("button", { name: "Remove all not in use · 126 MB" }));
  expect(uninstall).not.toHaveBeenCalled();
  const question = screen.getByRole("alertdialog", { name: "Delete 2 models not in use and free 126 MB?" });
  expect(question).toHaveAccessibleDescription("Each downloads again if you choose it.");
  await act(async () => fireEvent.click(within(question).getByRole("button", { name: "Delete 2 models" })));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(uninstall.mock.calls.map(([id]) => id)).toEqual(["whisper-small", "whisper-tiny"]);
  expect(screen.getByText(/^Deleted 1 of 2\. whisper-tiny is running right now/).closest(".downloaded-model-error")).toHaveAttribute("role", "status");
});

test("Reset all settings asks first in its question: Cancel focused resets nothing and gives the focus back; Reset resets once", async () => {
  open("whisper-base");
  const resetSettings = vi.fn();
  window.sidevoiceActions = { ...window.sidevoiceActions, resetSettings } as unknown as SidevoiceActions;
  fireEvent.click(document.getElementById("settings-advanced")!);
  const entry = document.getElementById("reset-settings")!;
  expect(entry).toHaveAttribute("aria-haspopup", "dialog");
  await act(async () => { entry.focus(); fireEvent.click(entry); });
  const question = screen.getByRole("alertdialog", { name: "Reset all settings on this device?" });
  expect(question).toHaveAccessibleDescription("The interface language and the voice settings go back to their defaults. Pairings, downloaded models and provider keys stay.");
  expect(within(question).getByRole("button", { name: "Cancel" })).toHaveFocus();
  expect(resetSettings).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(within(question).getByRole("button", { name: "Cancel" })); });
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(resetSettings).not.toHaveBeenCalled();
  await waitFor(() => expect(entry).toHaveFocus());
  await act(async () => { fireEvent.click(entry); });
  const reset = within(screen.getByRole("alertdialog")).getByRole("button", { name: "Reset" });
  expect(reset).toHaveClass("ui-button--danger");
  expect(reset.querySelector("svg")).not.toBeNull();
  await act(async () => { fireEvent.click(reset); });
  expect(resetSettings).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a period that deletes models at once asks first in its question, with what it frees; Cancel keeps the period as it was", async () => {
  const old = (entry: ReturnType<typeof model>) => ({ ...entry, lastUsedAt: Date.now() - 40 * 86_400_000 });
  const stale = [{ ...withUnused[0], models: (withUnused[0] as unknown as { models: ReturnType<typeof model>[] }).models.map((entry) => entry.id === "whisper-small" ? old(entry) : entry) }] as unknown as CatalogView[];
  const store = open("whisper-base");
  act(() => store.patch({ modelsRemovable: true, deleteUnusedDays: null, voiceCatalogue: { state: "ready", catalogs: stale, error: "" } }));
  const setDeleteUnusedModels = vi.fn(async () => {});
  window.sidevoiceActions = { ...window.sidevoiceActions, setDeleteUnusedModels } as unknown as SidevoiceActions;
  fireEvent.click(document.getElementById("settings-advanced")!);
  chooseOption("delete-unused-models", "30");
  await act(async () => {});
  const question = screen.getByRole("alertdialog", { name: "Delete unused models now?" });
  expect(question).toHaveAccessibleDescription("This deletes 1 model now and frees 63 MB. After that, it happens on its own.");
  expect(setDeleteUnusedModels).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(within(question).getByRole("button", { name: "Cancel" })); });
  expect(setDeleteUnusedModels).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  chooseOption("delete-unused-models", "30");
  await act(async () => {});
  await act(async () => { fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete and turn on" })); });
  expect(setDeleteUnusedModels).toHaveBeenCalledExactlyOnceWith(30);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("where the engine can't delete models, they are listed without Delete, and it says so", () => {
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-advanced")!);
  expect(document.querySelectorAll("#downloaded-models .downloaded-model")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: /^Delete / })).toBeNull();
  expect(document.getElementById("pane-advanced")).toHaveTextContent("This version of the app can't delete them yet.");
});

test("a model of another family chosen in the first-run setup, with Settings drawn behind it, leaves Voice drawn and the choice as made", () => {
  // Settings is drawn from the start, under the setup, in a form: its own Selects follow every choice the setup makes.
  // A model of another family is a new value and a new list at once; it once looped there (the slot's model taken
  // back as none, then given its catalogue's first again) until React gave up and Voice showed it had failed.
  const tts = (id: string, family: string) => ({ ...model(id, family, "tts", false), speed: { min: 0.5, max: 2 } });
  const local = [{ id: "local", name: null, status: { stale: false }, models: [
    tts("kokoro-82m-v0.19", "kokoro"), tts("kokoro-82m-v1.0", "kokoro"), tts("supertonic-3", "supertonic"), tts("supertonic-2", "supertonic"), model("whisper-base", "whisper", "stt"),
  ] }] as unknown as CatalogView[];
  const store = createRoomStore();
  act(() => store.patch({ voiceSettings: defaultVoiceSettings(), voiceCatalogue: { state: "ready", catalogs: local, error: "" }, settingsSection: "general" }));
  // The runtime's own edit (room-session-controller.js `editVoice`): the draft, from what is being edited.
  const editVoice = vi.fn((patch: Parameters<SidevoiceActions["editVoice"]>[0]) => {
    const facts = store.getState().facts;
    store.patch({ voiceDraft: editVoiceSettings(facts.voiceDraft ?? facts.voiceSettings!, patch, facts.voiceCatalogue.catalogs) });
  });
  window.sidevoiceActions = { editVoice, installVoiceModel: vi.fn(), loadVoiceCatalogue: vi.fn(), cancelVoiceTry: vi.fn() } as unknown as SidevoiceActions;
  render(<RoomProvider store={store}><SettingsDialog /></RoomProvider>);
  // The setup's Voice step: Supertonic, its first model.
  act(() => editVoice({ tts: { model: "supertonic-3" } }));
  expect(editVoice.mock.calls.map(([patch]) => patch)).toEqual([{ tts: { model: "supertonic-3" } }]);
  expect(store.getState().facts.voiceDraft?.tts.model).toBe("supertonic-3");
  expect(document.querySelector("#pane-voice .panel-error")).toBeNull();
  fireEvent.click(document.getElementById("settings-voice")!);
  expect(document.getElementById("tts-family")).toHaveAttribute("data-value", "supertonic");
  expect(document.getElementById("tts-model")).toHaveAttribute("data-value", "supertonic-3");
});

test("Permissions is hidden where there is nothing to ask (no microphone API), and a place asked in it opens General", async () => {
  const store = open("whisper-base");
  expect(navLabels()).not.toContain("Permissions");
  expect(document.getElementById("pane-permissions")).toBeNull();
  act(() => store.patch({ settingsSection: "permissions" }));
  expect(store.getState().facts.settingsSection).toBe("general");
});

test("Call links to Permissions while the microphone is not allowed, and not once it is", async () => {
  withMicrophone("denied");
  const store = open("whisper-base");
  act(() => store.patch({ settingsSection: "call" }));
  const pane = document.getElementById("pane-call")!;
  const link = await within(pane).findByRole("button", { name: "Open Permissions" });
  fireEvent.click(link);
  expect(store.getState().facts.settingsSection).toBe("permissions");
  cleanup();
  withMicrophone("granted");
  const again = open("whisper-base");
  fireEvent.click(document.getElementById("settings-permissions")!);
  await act(async () => { fireEvent.click(await within(document.getElementById("pane-permissions")!).findByRole("button", { name: "Allow microphone" })); });
  act(() => again.patch({ settingsSection: "call" }));
  await within(document.getElementById("pane-call")!).findByText("Thinking sound");
  expect(within(document.getElementById("pane-call")!).queryByRole("button", { name: "Open Permissions" })).toBeNull();
});

test("Call holds Captions: on or off, whose words, the size", async () => {
  withMicrophone("granted");
  const store = open("whisper-base");
  act(() => store.patch({ settingsSection: "call" }));
  const pane = () => document.getElementById("pane-call")!;
  await within(pane()).findByText("Thinking sound");
  expect(within(pane()).getByRole("switch", { name: "Show captions" })).toBeChecked();
  expect(within(pane()).getByRole("radiogroup", { name: "Show" })).toBeInTheDocument();
  expect(within(pane()).getByRole("radiogroup", { name: "Size" })).toBeInTheDocument();
});

test("Permissions wears the warning dot while the microphone is not allowed, said in words; none once it is", async () => {
  withMicrophone("denied");
  open("whisper-base");
  const dot = await waitFor(() => { const found = document.querySelector("#settings-permissions .settings-attention"); expect(found).not.toBeNull(); return found!; });
  expect(dot).toHaveAttribute("role", "img");
  expect(dot.getAttribute("aria-label")).toBeTruthy();
  cleanup();
  withMicrophone("granted");
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-permissions")!);
  await act(async () => { fireEvent.click(await within(document.getElementById("pane-permissions")!).findByRole("button", { name: "Allow microphone" })); });
  await waitFor(() => expect(document.querySelector("#pane-permissions .perm-badge")).toHaveTextContent("Allowed"));
  expect(document.querySelector("#settings-permissions .settings-attention")).toBeNull();
});

test("Permissions wears the warning dot for a media permission the current choice needs, not for one the system can't say", async () => {
  const cases: [Record<string, string>, boolean][] = [
    [{ mode: "lower", lower: "some-apps", pause: "some-apps", capture: "denied", access: "granted" }, true],
    [{ mode: "pause", lower: "per-app", pause: "some-apps", capture: "granted", access: "undetermined" }, true],
    [{ mode: "lower", lower: "per-app", pause: "some-apps", capture: "granted", access: "denied" }, false],
    [{ mode: "off", lower: "some-apps", pause: "some-apps", capture: "denied", access: "denied" }, false],
    [{ mode: "pause", lower: "some-apps", pause: "some-apps", capture: "unknown", access: "unknown" }, false],
  ];
  onTestFinished(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
  // No microphone to ask: the dot is the media permission's alone.
  for (const [status, lit] of cases) {
    Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { mediaDuck: { get: async () => status, set: async () => status } } } });
    open("whisper-base");
    await waitFor(() => expect(document.getElementById("settings-permissions")).not.toBeNull());
    await act(async () => {});
    const dot = document.querySelector("#settings-permissions .settings-attention");
    if (lit) expect(dot?.getAttribute("aria-label"), JSON.stringify(status)).toBe("A permission needed for Other apps’ media isn’t allowed yet.");
    else expect(dot, JSON.stringify(status)).toBeNull();
    cleanup();
  }
});

test("the warning dot follows the choice made in Call at once", async () => {
  const status = { mode: "off", lower: "some-apps", pause: "some-apps", capture: "denied", access: "granted" };
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { mediaDuck: { get: async () => status, set: async (mode: string) => ({ ...status, mode }) } } } });
  onTestFinished(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
  const store = open("whisper-base");
  act(() => store.patch({ settingsSection: "call" }));
  fireEvent.click(await within(document.getElementById("pane-call")!).findByRole("radio", { name: "Lower volume" }));
  await waitFor(() => expect(document.querySelector("#settings-permissions .settings-attention")).not.toBeNull());
});

/* Developer options (operator, 2026-10-21): a section below Advanced, English only, for a nightly desktop build with
 * developer mode on (turned on from the build in Advanced: developer-mode.test.tsx, and below) — or, for a browser or
 * a playground, with the turn-tuning flag set by hand. It holds the turn tuning panel, no longer Advanced's, and the
 * debugging switches the app offers (DeveloperOptions.test.tsx). */

/** The desktop app as its bridge shows it: its build and, where it has one, its debugging seam; developer mode kept
 *  on this device, or not. */
function withDeveloperMode({ channel = "nightly", on = true, debug = true }: { channel?: string | null; on?: boolean; debug?: boolean } = {}) {
  if (channel) {
    Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { build: { channel, version: "0.2.1-nightly.608" },
      ...(debug ? { debug: { available: ["inspectable", "compositingBorders", "repaintCounters"], inspectable: false, compositingBorders: false, repaintCounters: false, set: vi.fn(async () => {}) } } : {}) } } });
  }
  if (on) localStorage.setItem(DEVELOPER_MODE_KEY, "1");
  onTestFinished(() => { localStorage.clear(); delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
}

const saidAbove = (pane: HTMLElement) => within(pane).queryAllByRole("status").map((item) => item.textContent);
const tapBuild = (times: number) => { for (let i = 0; i < times; i++) fireEvent.click(document.getElementById("build-id")!); };

test("ten taps on the build in Advanced turn a nightly's developer mode on and add Developer options; ten more turn it off", () => {
  withDeveloperMode({ on: false });
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-advanced")!);
  const pane = document.getElementById("pane-advanced")!;
  const button = document.getElementById("build-id")!.closest("button")!;
  expect(button).toBeInstanceOf(HTMLButtonElement);
  expect(button).toHaveAttribute("type", "button");
  expect(navLabels().at(-1)).toBe("Advanced");
  tapBuild(9);
  expect(navLabels().at(-1)).toBe("Advanced");
  expect(saidAbove(pane)).not.toContain("Developer mode");
  tapBuild(1);
  expect(navLabels().slice(-2)).toEqual(["Advanced", "Developer options"]);
  expect(localStorage.getItem(DEVELOPER_MODE_KEY)).toBe("1");
  expect(saidAbove(pane)).toContain("Developer mode on");
  tapBuild(10);
  expect(navLabels().at(-1)).toBe("Advanced");
  expect(localStorage.getItem(DEVELOPER_MODE_KEY)).toBeNull();
  expect(saidAbove(pane)).toContain("Developer mode off");
});

test.each([["release", "release"], ["development", "dev"], ["browser", null]])("on a %s build the build in Advanced is only text: ten taps add nothing and keep nothing", (_, channel) => {
  withDeveloperMode({ channel, on: false });
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-advanced")!);
  expect(document.getElementById("build-id")!.closest("button")).toBeNull();
  tapBuild(10);
  expect(navLabels().at(-1)).toBe("Advanced");
  expect(localStorage.getItem(DEVELOPER_MODE_KEY)).toBeNull();
});

test("with developer mode on in a nightly, Developer options is below Advanced and holds the turn tuning, which Advanced no longer has", () => {
  withDeveloperMode();
  open("whisper-base");
  expect(navLabels().slice(-2)).toEqual(["Advanced", "Developer options"]);
  fireEvent.click(document.getElementById("settings-developer")!);
  const developer = document.getElementById("pane-developer")!;
  expect(developer).not.toHaveAttribute("hidden");
  expect(document.getElementById("settings-developer")).toHaveAttribute("aria-current", "page");
  expect(within(developer).getByRole("heading", { name: "Developer options" })).toBeInTheDocument();
  expect(within(developer).getByRole("switch", { name: "Developer mode" })).toHaveAttribute("aria-checked", "true");
  expect([...developer.querySelectorAll(".ui-group-title")].map((title) => title.textContent)).toEqual(["Rendering", "Conversations", "Turn tuning (dev)"]);
  expect(within(developer).getByRole("switch", { name: "Web Inspector" })).toBeInTheDocument();
  expect(within(developer).getByRole("switch", { name: "Compositing borders" })).toBeInTheDocument();
  expect(within(developer).getByRole("switch", { name: "Repaint counters" })).toBeInTheDocument();
  expect(within(developer).getByRole("button", { name: "Reset to defaults" })).toBeInTheDocument();
  // Moved, not copied.
  const advanced = document.getElementById("pane-advanced")!;
  expect(advanced).not.toHaveTextContent("Turn tuning (dev)");
  expect(within(advanced).queryByRole("button", { name: "Reset to defaults" })).toBeNull();
});

test("without the app's debugging seam, Developer options has just the thumbnails, the turn tuning and developer mode", () => {
  withDeveloperMode({ debug: false });
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-developer")!);
  const developer = document.getElementById("pane-developer")!;
  expect([...developer.querySelectorAll(".ui-group-title")].map((title) => title.textContent)).toEqual(["Conversations", "Turn tuning (dev)"]);
  expect(within(developer).queryByRole("switch", { name: "Web Inspector" })).toBeNull();
});

test.each([
  ["a nightly with developer mode off", { channel: "nightly", on: false }],
  ["a release with a stored on from elsewhere", { channel: "release", on: true }],
  ["a development build with a stored on", { channel: "dev", on: true }],
  ["a browser with a stored on", { channel: null, on: true }],
])("Developer options is not shown in %s", (_, options) => {
  withDeveloperMode(options);
  open("whisper-base");
  expect(navLabels()).not.toContain("Developer options");
  expect(document.getElementById("pane-developer")).toBeNull();
  expect(document.getElementById("pane-advanced")).not.toHaveTextContent("Turn tuning (dev)");
});

test("the turn-tuning flag, set by hand in a browser or a playground, still shows Developer options with the turn tuning alone", () => {
  withDeveloperMode({ channel: null, on: false });
  localStorage.setItem(DEV_TURN_TUNING_KEY, "1");
  open("whisper-base");
  expect(navLabels().slice(-2)).toEqual(["Advanced", "Developer options"]);
  fireEvent.click(document.getElementById("settings-developer")!);
  const developer = document.getElementById("pane-developer")!;
  expect(developer).toHaveTextContent("Turn tuning (dev)");
  expect(within(developer).queryByRole("switch")).toBeNull();
  expect(document.getElementById("pane-advanced")).not.toHaveTextContent("Turn tuning (dev)");
});

test("turning developer mode off from its own page takes the section away and lands on General, its entry focused", () => {
  withDeveloperMode();
  const store = open("whisper-base");
  fireEvent.click(document.getElementById("settings-developer")!);
  expect(store.getState().facts.settingsSection).toBe("developer");
  fireEvent.click(within(document.getElementById("pane-developer")!).getByRole("switch", { name: "Developer mode" }));
  expect(navLabels()).not.toContain("Developer options");
  expect(document.getElementById("pane-developer")).toBeNull();
  expect(localStorage.getItem(DEVELOPER_MODE_KEY)).toBeNull();
  expect(store.getState().facts.settingsSection).toBe("general");
  expect(document.getElementById("pane-general")).not.toHaveAttribute("hidden");
  expect(document.activeElement).toBe(document.getElementById("settings-general"));
});

test("developer mode turned off while another section shows leaves that section alone", () => {
  withDeveloperMode();
  const store = open("whisper-base");
  fireEvent.click(document.getElementById("settings-advanced")!);
  act(() => { setDeveloperMode(false); });
  expect(navLabels()).not.toContain("Developer options");
  expect(store.getState().facts.settingsSection).toBe("advanced");
});

test("a section shown again reads the app's switches as it holds them now, not as they were", () => {
  withDeveloperMode();
  const { debug } = (window as unknown as { __sidevoiceHost: { host: { debug: { compositingBorders: boolean } } } }).__sidevoiceHost.host;
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-developer")!);
  expect(screen.getByRole("switch", { name: "Compositing borders" })).toHaveAttribute("aria-checked", "false");
  // Off and on again, with the app now holding it on.
  fireEvent.click(screen.getByRole("switch", { name: "Developer mode" }));
  debug.compositingBorders = true;
  act(() => { setDeveloperMode(true); });
  fireEvent.click(document.getElementById("settings-developer")!);
  expect(screen.getByRole("switch", { name: "Compositing borders" })).toHaveAttribute("aria-checked", "true");
});

test("no microphone to ask, but the app reports a media permission: Permissions shows it, and Call's Open Permissions lands there", async () => {
  const status = { mode: "lower", lower: "some-apps", pause: "some-apps", capture: "undetermined", access: "granted" };
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { mediaDuck: { get: async () => status, set: async () => status } } } });
  onTestFinished(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
  const store = open("whisper-base");
  act(() => store.patch({ settingsSection: "call" }));
  fireEvent.click(await within(document.getElementById("pane-call")!).findByRole("button", { name: "Open Permissions ›" }));
  expect(store.getState().facts.settingsSection).toBe("permissions");
  expect(navLabels()).toContain("Permissions");
  expect(await within(document.getElementById("pane-permissions")!).findByText("System Audio Recording")).toBeInTheDocument();
  await act(async () => {});
  expect(store.getState().facts.settingsSection).toBe("permissions");
});

test("no microphone to ask and the media status cannot be read: Permissions opens General, never a blank page", async () => {
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { mediaDuck: { get: async () => { throw new Error("no"); }, set: async () => { throw new Error("no"); } } } } });
  onTestFinished(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; });
  const store = open("whisper-base");
  act(() => store.patch({ settingsSection: "permissions" }));
  await waitFor(() => expect(store.getState().facts.settingsSection).toBe("general"));
});

/* "Keep the screen on during a call" is offered only where it can hold (operator, 2026-11-22): a browser with a Screen Wake Lock and
 * a phone's app (host.presence.screenAwake); not the desktop app (sidevoice-core#267), an app that predates it, nor a browser without one. */
const held = { supported: true, acquire: async () => "held", release: () => {}, onReleased: () => () => {} };
const keepAwakeRow = (appHost: Record<string, unknown> | undefined, wakeLock: boolean) => {
  if (appHost) Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: appHost } });
  if (wakeLock) Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => ({}) } });
  onTestFinished(() => { localStorage.clear(); Reflect.deleteProperty(window, "__sidevoiceHost"); Reflect.deleteProperty(navigator, "wakeLock"); });
  open("whisper-base");
  fireEvent.click(document.getElementById("settings-call")!);
  return within(document.getElementById("pane-call")!).queryByRole("switch", { name: "Keep the screen on during a call" });
};
test.each([
  ["a browser with a Screen Wake Lock", undefined, true, true],
  ["a browser without one", undefined, false, false],
  ["the phone's app", { build: { channel: "release", version: "1.0.0" }, presence: { media: "app", screenAwake: held } }, false, true],
  ["the desktop app", { build: { channel: "release", version: "1.0.0" }, presence: { media: "page" } }, true, false],
  ["an app that predates the member", { presence: { media: "app" } }, true, false],
])("%s: the keep-the-screen-on row is shown: %s", (_, appHost, wakeLock, shown) => {
  const row = keepAwakeRow(appHost, wakeLock);
  if (shown) { expect(row).toBeEnabled(); expect(row).not.toBeChecked(); } else expect(row).toBeNull();
});

test("a silent microphone's place (Settings › Call, its microphone picker) lands on the picker itself, focused (T34)", async () => {
  withMicrophone("granted");
  const store = open("whisper-base");
  window.sidevoiceActions = { ...window.sidevoiceActions, refreshAudioDevices: vi.fn(async () => undefined), setAudioDevices: vi.fn(async () => undefined) } as unknown as SidevoiceActions;
  // As MicrophoneNotices' Choose microphone asks for it (openSettings), the devices known.
  act(() => store.patch({ audioDevices: { inputs: [{ id: "mic-a", label: "Built-in" }], outputs: [], input: "mic-a", output: null, outputSelectable: true },
    settingsSection: "call", settingsLevel: "page", settingsFocus: MICROPHONE_PICKER } as never));
  await waitFor(() => expect(document.activeElement).toHaveAttribute("id", MICROPHONE_PICKER));
  expect(document.getElementById("pane-call")).toContainElement(document.activeElement as HTMLElement);
  expect(document.activeElement).toHaveAccessibleName(/^Microphone/);
  expect(store.getState().facts.settingsFocus).toBeNull();
});
