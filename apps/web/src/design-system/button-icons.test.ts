import { expect, test } from "vitest";

/* The Button's icon rule (ui/primitives/Button.tsx; operator, 2026-12-01: "almost every primary action carries an icon"),
 * held over every button the app draws: a primary or a tonal button leads with its action's icon (or ends with an arrow that
 * goes on), but an acknowledgement; a destructive one always carries its icon; and so does a retry, whatever its role. Read
 * from the source, as catalogue.test.ts reads it: each `<Button …>…</Button>` of features/, app/ and call-controls/, its role
 * as written (a role chosen at run time counts when one of its choices is primary or tonal), and an icon among what it
 * draws — an `…Icon` element, or an IconSwap of two —, and, where its words name a listed action outright, that action's own
 * icon (ICON_OF). A convention guard, not a proof: words or a role chosen elsewhere (a label in a variable, `variant={variant}`)
 * and an icon passed in from far away are not seen; the icon a helper picks (localHostActionIcon) is its own test's. */

// The features' own folders: what sits at features/ itself is the catalogue's boards (button roles, mock rooms), not the app.
const sources = import.meta.glob<string>(["../features/*/**/*.tsx", "../app/*.tsx", "../call-controls/*.tsx", "!../**/*.{test,stories}.tsx"],
  { query: "?raw", import: "default", eager: true });

/** Primaries that are an acknowledgement, which only put away what is open: an icon would promise something done. By the
 *  key of their words. */
const ACKNOWLEDGEMENTS: Record<string, string> = {
  "wizard.skip.gotIt": "the setup's skip confirm: Got it, the step passed as it says",
  "devices.gotIt": "a popover's Got it (New conversation's, a lost device's in the call's devices): Popover's own rule (night shift V5)",
};

/** The words of a retry: doing again what did not work, in any role. Its icon is RefreshIcon, but where ICON_OF says another
 *  (a try run again is a try). */
const RETRY = /^[\w.]*(\.retry\w*|\.again|Again|\.reconnect|\.reload|\.newCode)$/;

/** The icon each listed action wears (Button.tsx's list), by the key of its words: a button whose words name one draws it. */
const ICON_OF: Record<string, string> = {
  "wizard.continue": "ArrowRightIcon", "wizard.enter": "ArrowRightIcon",
  "try.tryIt": "TryIcon", "turnTry.try": "TryIcon", "turnTry.again": "TryIcon", "try.speakAgain": "TryIcon", "try.listenAgain": "TryIcon",
  "settings.call.soundTry.start": "TryIcon",
  "hosts.start": "StartIcon",
  "hosts.restart": "RestartIcon", "perm.capture.restartNow": "RestartIcon", "updates.action.restartAll": "RestartIcon", "updates.notice.restart": "RestartIcon",
  "voiceModels.download": "DownloadsIcon", "voice.prepare.download": "DownloadsIcon", "updates.action.download": "DownloadsIcon",
  "localInstall.cta": "InstallIcon", "wizard.prepare": "InstallIcon",
  "keys.connect": "LinkIcon", "agents.connect": "LinkIcon", "pairing.connect": "LinkIcon", "voiceModels.addKey": "LinkIcon", "hosts.machineState.unpaired.pair": "LinkIcon",
  "call.pairMachine": "LinkIcon",
  "perm.allow": "AllowIcon", "wizard.mic.allow": "AllowIcon", "settings.shortcuts.allow": "AllowIcon", "call.allowMicrophone": "AllowIcon",
  "hosts.devices.renameSave": "SaveIcon",
  "hosts.addShort": "AddIcon", "hosts.devices.pair": "AddIcon", "noMachine.connect": "AddIcon", "localInstall.connectAnother": "AddIcon",
  "keys.replace": "ReplaceKeyIcon", "agents.update": "UpdateIcon", "voiceModels.openSettings": "SettingsIcon", "stage.chooseConversation": "ConversationsIcon",
  "pairing.scan": "ScanCodeIcon", "pairing.scanShort": "ScanCodeIcon", "pairing.typeCode": "KeyboardIcon",
};

interface Drawn { at: string; open: string; body: string }

/** Every `<Button …>…</Button>` (or `<Button … />`) in `source`: its opening tag, read to its end past any `>` inside braces or
 *  quotes (an arrow function's), and what it draws. */
function buttons(path: string, source: string): Drawn[] {
  const found: Drawn[] = [];
  for (const start of source.matchAll(/<Button\b/g)) {
    let i = start.index! + "<Button".length, depth = 0, quote = "";
    for (; i < source.length; i++) {
      const c = source[i];
      if (quote) { if (c === quote && source[i - 1] !== "\\") quote = ""; continue; }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    const open = source.slice(start.index!, i + 1);
    const close = open.endsWith("/>") ? i + 1 : source.indexOf("</Button>", i);
    const line = source.slice(0, start.index!).split("\n").length;
    found.push({ at: `${path.replace(/^(\.\.\/)+/, "")}:${line}`, open, body: open.endsWith("/>") ? "" : source.slice(i + 1, close) });
  }
  return found;
}

const all = Object.entries(sources).flatMap(([path, source]) => buttons(path, source));
const roleOf = (open: string) => open.match(/\bvariant=(\{[^}]*\}|"[^"]*")/)?.[1] ?? "";
/** Its tone as written, or each of the tones it may take (`tone={cond ? "danger" : undefined}`). */
const toneOf = (open: string) => open.match(/\btone=(\{[^}]*\}|"[^"]*")/)?.[1] ?? "";
const draws = (button: Drawn, icon: string) => new RegExp(`<${icon}\\b`).test(button.body);
const keysOf = (button: Drawn) => [...(button.open + button.body).matchAll(/"([a-z][\w-]*(?:\.[\w-]+)+)"/g)].map((match) => match[1]);
const hasIcon = (button: Drawn) => /<[A-Z]\w*Icon\b|<IconSwap\b|<spec\.Icon\b/.test(button.body);

test("the reading finds the app's buttons", () => {
  // 119 and 31 today (2026-12-01): a reading that lost some of them would pass everything below.
  expect(all.length).toBeGreaterThan(110);
  expect(all.filter((button) => /"primary"/.test(roleOf(button.open))).length).toBeGreaterThan(28);
});

test("every primary and tonal button carries its action's icon, but an acknowledgement", () => {
  const missing = all.filter((button) => /"(primary|tonal)"/.test(roleOf(button.open)) && !hasIcon(button)
    && !keysOf(button).some((key) => key in ACKNOWLEDGEMENTS)).map((button) => button.at);
  expect(missing, "primary or tonal buttons without an icon: give them their action's icon (Button.tsx lists them), or, an acknowledgement, list it").toEqual([]);
});

test("every destructive button carries its icon", () => {
  const missing = all.filter((button) => (/"danger"/.test(roleOf(button.open)) || /"danger"/.test(toneOf(button.open))) && !hasIcon(button)).map((button) => button.at);
  expect(missing, "danger buttons (the entry and the confirm) without their icon").toEqual([]);
});

test("every retry carries an icon, whatever its role", () => {
  const missing = all.filter((button) => keysOf(button).some((key) => RETRY.test(key)) && !hasIcon(button)).map((button) => button.at);
  expect(missing, "Retry, Try again, Check again, Reconnect, Reload, New code without an icon").toEqual([]);
});

test("an action named in the list wears its own icon, and a retry the retry's", () => {
  const wrong = all.flatMap((button) => keysOf(button).flatMap((key) => {
    const icon = ICON_OF[key] ?? (RETRY.test(key) ? "RefreshIcon" : null);
    return icon && !draws(button, icon) ? [`${button.at} ${key}: ${icon}`] : [];
  }));
  expect(wrong, "buttons whose words name an action of Button.tsx's list without that action's icon").toEqual([]);
});

test("each acknowledgement listed is still drawn", () => {
  const drawn = new Set(all.flatMap(keysOf));
  expect(Object.keys(ACKNOWLEDGEMENTS).filter((key) => !drawn.has(key))).toEqual([]);
});

/** The words of a Cancel: backing out without doing anything (a footer's, a confirm row's, or one alone while something
 *  runs), by the key of its words. */
const CANCEL = /^([\w.]+\.cancel(Download|Turn)?|wizard\.skip\.goBack)$/;

test("every Cancel is secondary, its words alone: a ghost Cancel does not read as a button (operator, 2026-12-03)", () => {
  const cancels = all.filter((button) => keysOf(button).some((key) => CANCEL.test(key)));
  // Eight today (2026-12-03): PairingDialog, ProviderConnect, MachineList's rename, the skip confirm, LocalHostInstallEntry,
  // ModelPrepare, Settings › Updates, the person's turn. A reading that lost them would pass below.
  expect(cancels.length).toBeGreaterThanOrEqual(8);
  const wrong = cancels.filter((button) => roleOf(button.open) !== '"secondary"' || toneOf(button.open) !== "" || hasIcon(button)).map((button) => button.at);
  expect(wrong, "Cancel buttons that are not secondary, or that carry a tone or an icon").toEqual([]);
  // The update notice draws its Cancel download from its ACTIONS table (no key inside the <Button>, so not seen above): its entry
  // has no icon, and the notice's one button is secondary.
  const notice = sources["../features/updates/UpdateNotice.tsx"];
  expect(notice).toMatch(/\n  cancel: \{ label: "updates\.action\.cancelDownload" \},\n/);
  expect(buttons("UpdateNotice.tsx", notice).map((button) => roleOf(button.open))).toEqual(['"secondary"']);
});
