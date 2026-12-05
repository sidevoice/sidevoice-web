# AGENTS.md

Rules for any coding agent (and person) working in this repository.

## Language of the code and of the product

- Code, identifiers, comments, commit messages and docs are in **English**.
- **Every user-facing text goes through i18n**: a key looked up in per-language message catalogues (one file per
  language), with **English as the fallback** when a key is missing. No literal sentence in any language in
  components, server refusals and errors shown to people, native UI (tray, windows, notifications, installer or CLI
  output meant for people). In the web, the catalogues are `apps/web/src/i18n/locales/<lang>.ts`: one flat key map
  per language plus its own name; every language is typed against English's keys, so adding a text means adding its
  key to every catalogue (the typecheck fails otherwise). A language is offered by adding its file: the list, the
  pickers and the tests find it (`i18n/translator.ts`). The core keeps its own language list for its messages.
- Language defaults: the device's system language when we support it, otherwise English. Never Spanish, or any
  other language, as a hard-coded default.
- What reaches the agent (MCP instructions, tool results, the `[Sidevoice]` trailer) is English; it is not UI.

## Hosts

The web runs in a browser or inside an app (the desktop app, later the mobile one), and asks for what the host offers
through `host()` (`apps/web/src/host`), never from the host directly. Only `src/host` names a host mechanism: the object an
app injects (`window.__sidevoiceHost`, which replaced `__sidevoiceDesktop`), the browser's `navigator` (and `clientInformation`,
the same object) beyond its clipboard, language, storage, devices and permissions (it cannot be aliased, passed or destructured: the user agent, the
platform, the Media Session, the wake lock), and the microphone's `getUserMedia`. And only `host()` (`src/host/index`) and
the host's types are imported from outside `src/host`, never what is behind them. `npm run lint` rejects all of it
anywhere else (CommonJS too, `require` and `import.meta.glob` included), and no comment switches it off; a test or the dev harness that stands in for an app injects through
`src/host/testing.ts`. A new thing a host can do is a new member of `Host` (`src/host/types.ts`), not a new check in a
component. Nor does the page ask which system it runs on: `Host` has no `os`, and what a system decides about
the page's words is answered resolved (`microphone.help(language)`, `identity.shortcutModifier`, `identity.deviceName()`);
the browser's own answers live in `src/host` and an app's in the app, so a new platform never touches the web. A text whose words are wrong in an app (the speaker row says "This browser…") is not a new member and not a `host()` check in the component: the app overlays it. `host().messages(language)` is the app's table of web catalogue keys to its own wording, for that exact language (`{}` in a browser); the translator applies it over the catalogue (the exact tag, then its primary subtag, then the catalogue, then English), so the catalogue keeps the browser's words and the app owns the others, and a key the app overlays must exist in English (the app checks it against the web it bundles). The lint is a convention guard, not a sandbox: a name put together or fetched at run time
(`Reflect.get(window, "navigator")`, `window["navi" + "gator"]`, `eval`) is not caught, and neither is a `require` of a path
built at run time.

## Components

The web draws through the components module (`apps/web/src/ui`), the single source of truth for every control and every
piece of text the web draws, and for how they look: a feature puts its components together, it never draws one of its own
(product art, such as the creature and the stage, is the feature's drawing). From outside `src/ui` the module is reached
only through its doors: `@sidevoice/ui/primitives`, `@sidevoice/ui/composites`, `@sidevoice/ui/icons`, `@sidevoice/ui`
(setup and shared helpers) and `@sidevoice/ui/styles.css`, and `@sidevoice/ui/lab` (the catalogue's tools), which only
`src/design-system`, stories and tests import, so the app's bundle holds none of it; never a path into `src/ui`, a deep
`@sidevoice/ui/...`, or a library the module wraps (Radix, cmdk, cva, uqr; a test may use those). The module is a leaf: it
names nothing above itself (no relative path out of `src/ui`, no package but React, Radix, clsx, cva, cmdk and uqr), and
each tier uses only its own and the ones below (lib and text, then icons, primitives, composites, the lab). Its words are
the page's: it has no catalogue and imports no translator. Every word a component says by itself is a `ui.*` key in the
web's catalogues, read through the source the page registers once with `configureUi` (`src/i18n/translator.ts`, which
every entry that draws the module imports), and every other word it shows is a prop the feature fills from `t(…)`.

Outside `src/ui`, a feature draws only catalogue components: no hand-made control (an intrinsic `<button>`, `<input>`,
`<a>`, `<dialog>`, `<svg>`…, an interactive `role`, a tab stop or a click on markup, injected HTML, a control made with
`createElement`), no words in raw markup (text straight in an element, or `p`, `h1`–`h6`, `label`, `code`…: `Text`,
`Heading`, `DescriptionList`, `Snippet`), no module class (`ui-…`) in a `className`, and no native `title=` tooltip
(`Tooltip`, `Truncate`). `npm run lint` rejects all of it in `src` as errors (`lint/ui-rules.mjs`, the `ui/*` rules), in
CI too, and no comment switches it off; tests and `src/test` are exempt, and a story may write its captions in markup. A
file that must keep some of it is listed in `lint/ui-exceptions.mjs` with its reason and how many it keeps: one more and
the rule reports every one; `test/ui-lint.test.cjs` fails an entry whose file is gone, whose count fell or rose, or that
gives no reason, and caps how many entries there are. Each entry is a decision for a person, not a way round the rule.
Feature CSS places things and is not where a look is made: `test/ui-css-boundary.test.cjs` counts what each of the app's
stylesheets (features, app, call-controls, styles) still paints or restyles (product art aside), and a count only goes
down. A second surface that needs a piece that exists reuses that component, never a copy of its markup or its look. A
need no component meets becomes a new component (or a prop of one) in `src/ui`, behind its door, with a story:
`src/design-system/catalogue.test.ts` fails a component no story imports, and a story whose title's section is not its
folder's (`Primitives/` only in `ui/primitives`, `Composites/` only in `ui/composites`, `Product/` only for the app's
pieces; a file kept elsewhere is named in the test, with its reason). As the host lint, this is a convention guard, not
a sandbox: a name or a path put together at run time is not followed.

## Public product information

For changes to user-visible behavior, supported platforms/models, setup, security/privacy practices, availability, limitations, or release/download details, follow the shared [public-information process](https://github.com/sidevoice/landing/blob/main/AGENTS.md#keep-public-product-information-current). Record the landing change/PR or a linked `sidevoice/landing` issue in the PR checklist. Landing issues are the follow-up triage queue.
