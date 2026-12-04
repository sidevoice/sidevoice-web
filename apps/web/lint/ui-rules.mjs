/* The web draws through the components module (src/ui) and nothing else (M1, operator 2026-11-30). Five rules of a plugin of
 * their own (`ui`), every one a custom rule: a core rule set here (`no-restricted-syntax`, `no-restricted-imports`) for the same
 * files would replace the host rules' options (lint/host-rules.mjs) rather than add to them, and switch those off without a
 * word. `test/ui-lint.test.cjs` holds a fixture for each pattern, and checks the host rules still fire beside these.
 *
 *  - ui/boundary (error): outside src/ui, the module is reached only through its doors (`@sidevoice/ui`, `/primitives`,
 *    `/composites`, `/icons`, `/styles.css`, and `/lab` — the catalogue's tools — only from src/design-system, a story or a
 *    test, so the app's bundle never holds them): no relative path into src/ui, no deep `@sidevoice/ui/...`, nothing of the old
 *    components/ui, and no UI library the module wraps (Radix, cmdk, cva, uqr; tests may). Inside, the module names
 *    nothing above itself: no relative path out of src/ui (a test may use src/test's helpers), no package but React, Radix,
 *    clsx, cva, cmdk and uqr (a story Storybook's, a test its runner's), no `@sidevoice/ui` of its own, and each tier only
 *    its own and the ones below: lib and text, then icons, then primitives, then composites, then the lab.
 *  - ui/no-raw-control: a hand-made control outside src/ui (an intrinsic button, input, dialog, link…, an interactive role, a
 *    tab stop or a click on markup, injected HTML, a control made with createElement). The message names the component.
 *  - ui/no-native-title: a browser tooltip (`title=` on markup; an iframe's title is its name, and stays).
 *  - ui/no-ui-class: a module class (`ui-…`) written outside it, in a className.
 *  - ui/no-raw-text: words drawn in raw markup outside src/ui (text, a string or t(…) straight in an element, or a text
 *    element: p, h1–h6, label…). Stories are exempt: their words are captions.
 * The last four are warnings until the sweep (M1 S4–S6) makes them errors (S7); `npm run lint:ui` lists them (`npm run lint`
 * is quiet about warnings).
 *
 * No comment switches any of them off (`noInlineConfig`). A file that must keep some is listed in lint/ui-exceptions.mjs,
 * with its reason and how many it keeps: up to that many the rule says nothing there; one more and it reports every one, so
 * an exception cannot grow. The test fails an exception whose file is gone, whose count fell to 0 or rose past its cap, or
 * that gives no reason. Tests and src/test are exempt from the last four; src/ui from all but the boundary.
 *
 * Known limitations, as the host rules': a path or a name put together at run time is not followed. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import tseslint from "typescript-eslint";
import { UI_EXCEPTIONS } from "./ui-exceptions.mjs";

/** The web (apps/web), wherever ESLint runs from: this file's folder's parent. */
const WEB = fileURLToPath(new URL("..", import.meta.url));
/** The doors, as vite.config.ts and tsconfig.app.json spell them (test/ui-doors.test.cjs holds the four lists together). */
export const UI_DOORS = ["@sidevoice/ui", "@sidevoice/ui/primitives", "@sidevoice/ui/composites", "@sidevoice/ui/icons", "@sidevoice/ui/styles.css", "@sidevoice/ui/lab"];
/** The catalogue's door: its tools (the QR editor), which the app never draws. */
const LAB_DOOR = "@sidevoice/ui/lab";
const DOORS = new Set(UI_DOORS);
const WRAPPED = /^(@radix-ui\/|cmdk$|class-variance-authority$|uqr$)/;
const MODULE_DEPENDS = /^(react|react-dom|react\/jsx-runtime|react-dom\/client|clsx|class-variance-authority|cmdk|uqr)$|^@radix-ui\//;
const STORY_DEPENDS = /^(@storybook\/|storybook(\/|$))/;
const TEST_DEPENDS = /^(vitest|@testing-library\/|node:)/;
const TIERS = { lib: 0, text: 0, index: 0, styles: 0, icons: 1, primitives: 2, composites: 3, lab: 4 };

const isTest = (file) => /\.test(-util)?\.[cm]?[jt]sx?$/.test(file);
const isStory = (file) => /\.stories\.[jt]sx?$/.test(file);

/** Where a file sits, relative to the web (apps/web, whichever folder ESLint was started in): its `src` and whether it is in
 *  the module. */
function place(context) {
  const file = path.resolve(context.cwd, context.filename);
  const src = path.join(WEB, "src");
  const ui = path.join(src, "ui");
  const inUi = file.startsWith(ui + path.sep);
  return { file, src, ui, inUi, rel: path.relative(WEB, file).split(path.sep).join("/") };
}
const tierOf = (ui, file) => {
  const first = path.relative(ui, file).split(path.sep)[0].replace(/\.[^.]+$/, "");
  return TIERS[first] ?? 0;
};

/** Every module specifier the file names: import, export … from, import(), require(), import.meta.glob() and import() types.
 *  A glob that reads files as text (`query: "?raw"`) reads them; it imports nothing. */
function specifiers(listener) {
  const literal = (node) => node && node.type === "Literal" && typeof node.value === "string" ? node : null;
  return {
    ImportDeclaration(node) { listener(node.source); },
    ExportNamedDeclaration(node) { if (node.source) listener(node.source); },
    ExportAllDeclaration(node) { listener(node.source); },
    ImportExpression(node) { const s = literal(node.source); if (s) listener(s); },
    TSImportType(node) { const s = node.argument?.literal ?? node.argument; if (literal(s)) listener(s); },
    CallExpression(node) {
      const callee = node.callee;
      if (callee.type === "Identifier" && callee.name === "require") { const s = literal(node.arguments[0]); if (s) listener(s); return; }
      if (callee.type === "MemberExpression" && callee.object.type === "MetaProperty" && /^glob(Eager)?$/.test(callee.property.name)) {
        const options = node.arguments[1];
        const raw = options?.type === "ObjectExpression" && options.properties.some((p) => p.key?.name === "query" && literal(p.value)?.value === "?raw");
        if (raw) return;
        const first = node.arguments[0];
        const patterns = first?.type === "ArrayExpression" ? first.elements : [first];
        for (const p of patterns) { const s = literal(p); if (s) listener(s); }
      }
    },
  };
}

/* What a hand-made piece becomes. */
const CONTROLS = {
  button: "Button or IconButton (Pressable for a button whose look is its content)",
  input: "Input, Switch, or the Slider and RadioGroup to come",
  select: "Select",
  textarea: "Textarea",
  option: "Select's options",
  optgroup: "Select's groups",
  dialog: "Dialog (layout=\"page\" for a full page)",
  details: "DisclosurePanel, or DropdownMenu for a menu",
  summary: "DisclosureButton, or DropdownMenu's trigger",
  progress: "ProgressBar",
  meter: "ProgressBar",
  a: "the Link primitive (to come), or Button variant=\"link\"",
  kbd: "Keys",
  hr: "a menu's or a list's own separator",
  svg: "an icon from @sidevoice/ui/icons",
};
// Elements that take a click and a tab stop by themselves: a click or a tab stop on anything else is a hand-made control.
const FOCUSABLE = new Set(["button", "input", "select", "textarea", "a", "summary", "option", "iframe"]);
const ROLES = new Set(["button", "link", "switch", "checkbox", "radio", "radiogroup", "tab", "tablist", "tabpanel", "menu", "menuitem", "option", "listbox", "combobox", "slider", "dialog", "alertdialog", "tooltip", "progressbar", "meter", "separator"]);
const TEXT_TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "em", "b", "i", "small", "label", "code", "pre", "blockquote", "mark", "abbr", "figcaption", "legend", "dt", "dd"]);

const intrinsic = (opening) => opening.name.type === "JSXIdentifier" && /^[a-z]/.test(opening.name.name) ? opening.name.name : null;
const attribute = (opening, name) => opening.attributes.find((a) => a.type === "JSXAttribute" && a.name.name === name);
/** Every string an attribute's value can be: a literal, a template's text, each branch of a condition or a logical. */
function strings(value) {
  const out = [];
  const walk = (node) => {
    if (!node) return;
    if (node.type === "Literal" && typeof node.value === "string") out.push(node.value);
    else if (node.type === "TemplateLiteral") { node.quasis.forEach((q) => out.push(q.value.cooked ?? "")); node.expressions.forEach(walk); }
    else if (node.type === "JSXExpressionContainer") walk(node.expression);
    else if (node.type === "ConditionalExpression") { walk(node.consequent); walk(node.alternate); }
    else if (node.type === "LogicalExpression" || node.type === "BinaryExpression") { walk(node.left); walk(node.right); }
    else if (node.type === "CallExpression") node.arguments.forEach(walk);
    else if (node.type === "ArrayExpression") node.elements.forEach(walk);
    else if (node.type === "ObjectExpression") node.properties.forEach((p) => walk(p.key?.type === "Literal" ? p.key : null));
    else if (node.type === "TSAsExpression" || node.type === "TSNonNullExpression") walk(node.expression);
  };
  walk(value);
  return out;
}
/** Every number a tabIndex can be. */
function numbers(value) {
  const out = [];
  const walk = (node) => {
    if (!node) return;
    if (node.type === "Literal" && typeof node.value === "number") out.push(node.value);
    else if (node.type === "Literal" && typeof node.value === "string" && /^-?\d+$/.test(node.value)) out.push(Number(node.value));
    else if (node.type === "UnaryExpression" && node.operator === "-" && node.argument.type === "Literal") out.push(-node.argument.value);
    else if (node.type === "JSXExpressionContainer") walk(node.expression);
    else if (node.type === "ConditionalExpression") { walk(node.consequent); walk(node.alternate); }
    else if (node.type === "LogicalExpression") { walk(node.left); walk(node.right); }
  };
  walk(value);
  return out;
}

/** A rule that holds its reports to the end of the file: a file listed in the exceptions, at or under its cap, says nothing;
 *  above it, every report goes out. */
function capped(name, meta, collect) {
  return {
    meta: { ...meta, schema: [{ type: "object", properties: { exceptions: { type: "array" } }, additionalProperties: false }] },
    create(context) {
      const { rel } = place(context);
      const exception = (context.options[0]?.exceptions ?? []).find((e) => e.rule === `ui/${name}` && e.file === rel);
      const held = [];
      const visitors = collect(context, (report) => held.push(report));
      return {
        ...visitors,
        "Program:exit"(node) {
          visitors["Program:exit"]?.(node);
          if (exception && held.length <= exception.max) return;
          for (const report of held) context.report(report);
        },
      };
    },
  };
}

const boundary = capped("boundary", {
    type: "problem",
    messages: {
      deep: "Reach the components module through its doors (@sidevoice/ui, @sidevoice/ui/primitives, /composites, /icons, /styles.css; /lab in the catalogue), not '{{spec}}'.",
      lab: "'{{spec}}' is the catalogue's (its tools, such as the QR editor), never the app's: import it only in src/design-system, a story or a test, so the app's bundle holds none of it.",
      old: "components/ui moved into the components module: import '{{spec}}' through its doors (@sidevoice/ui/primitives, /composites, /icons, @sidevoice/ui).",
      wrapped: "'{{spec}}' is wrapped by the components module: use its component (Popover, Select, DropdownMenu, Tooltip, QrCode, an icon from @sidevoice/ui/icons) instead.",
      out: "The components module names nothing above itself: '{{spec}}' is outside src/ui. Take what it needs as a prop, or a registration (configureUi).",
      self: "Inside the components module, import its files by path, not through its own doors ('{{spec}}').",
      tier: "A {{from}} does not use a {{to}} ('{{spec}}'): lib and text, then icons, then primitives, then composites, then the lab; each uses only its own tier and the ones below.",
      package: "The components module depends on React, Radix, clsx, cva, cmdk and uqr only: not '{{spec}}'.",
    },
  }, (context, held) => {
    const { file, src, ui, inUi } = place(context);
    const test = isTest(file), story = isStory(file);
    const report = (node, messageId, data) => held({ node, messageId, data });
    return specifiers((node) => {
      // A glob's exclusion (`!../x`) names a path as much as an inclusion does.
      const spec = node.value.replace(/^!/, "");
      // A path: relative to the file, or from the web's root as Vite reads `/src/...`.
      const bare = spec.split("?")[0];
      const target = spec.startsWith(".") ? path.resolve(path.dirname(file), bare) : spec.startsWith("/") ? path.join(WEB, bare) : null;
      if (!inUi) {
        if (/(^|\/)components\/ui(\/|$)/.test(spec)) return report(node, "old", { spec });
        if (spec.startsWith("@sidevoice/ui") && !DOORS.has(spec)) return report(node, "deep", { spec });
        if (spec === LAB_DOOR && !test && !story && !file.startsWith(path.join(src, "design-system") + path.sep)) return report(node, "lab", { spec });
        if (target && (target === ui || target.startsWith(ui + path.sep))) return report(node, "deep", { spec });
        if (!test && WRAPPED.test(spec)) return report(node, "wrapped", { spec });
        return;
      }
      if (spec.startsWith("@sidevoice/ui")) return report(node, "self", { spec });
      if (target) {
        if (target !== ui && !target.startsWith(ui + path.sep)) {
          // A test may use the tests' own helpers (src/test).
          if (test && target.startsWith(path.join(src, "test") + path.sep)) return;
          return report(node, "out", { spec });
        }
        const from = tierOf(ui, file), to = tierOf(ui, target);
        if (to > from) {
          const name = (n) => Object.keys(TIERS).find((key) => TIERS[key] === n && key !== "text" && key !== "index" && key !== "styles");
          report(node, "tier", { spec, from: name(from), to: name(to) });
        }
        return;
      }
      if (MODULE_DEPENDS.test(spec) || (story && STORY_DEPENDS.test(spec)) || (test && TEST_DEPENDS.test(spec))) return;
      report(node, "package", { spec });
    });
});


const noRawControl = capped("no-raw-control", {
  type: "suggestion",
  messages: {
    element: "A hand-made <{{tag}}>: use {{use}} from @sidevoice/ui/primitives.",
    role: "role=\"{{role}}\" on markup is a hand-made control: use the component that is one (Button, Tabs, Select, Switch, Dialog, Tooltip, ProgressBar, the RadioGroup and Slider to come).",
    tab: "A tab stop on <{{tag}}>: a control is focusable by itself; a scrolling region is the ScrollArea to come (tabIndex -1, a place focus is sent to, stays).",
    click: "{{event}} on <{{tag}}> is a hand-made button: use Button, IconButton, or Pressable for a button whose look is its content (a scrim is the Scrim to come).",
    html: "Injected HTML (dangerouslySetInnerHTML) draws what no component draws: render it, or use an icon from @sidevoice/ui/icons.",
    create: "document.createElement(\"{{tag}}\") makes a control by hand: use {{use}}.",
  },
}, (context, report) => ({
  JSXOpeningElement(node) {
    const tag = intrinsic(node);
    if (!tag) return;
    const html = attribute(node, "dangerouslySetInnerHTML");
    if (html) report({ node: html, messageId: "html" });
    // A hand-made control is said once, as itself: its role, tab stop and handlers go with it.
    if (CONTROLS[tag]) return report({ node, messageId: "element", data: { tag, use: CONTROLS[tag] } });
    const role = attribute(node, "role");
    for (const value of role ? strings(role.value) : []) if (ROLES.has(value)) report({ node: role, messageId: "role", data: { role: value } });
    const tab = attribute(node, "tabIndex");
    if (tab && !FOCUSABLE.has(tag) && numbers(tab.value).some((n) => n >= 0)) report({ node: tab, messageId: "tab", data: { tag } });
    for (const event of ["onClick", "onKeyDown"]) {
      const handler = attribute(node, event);
      if (handler && !FOCUSABLE.has(tag)) report({ node: handler, messageId: "click", data: { event, tag } });
    }
  },
  CallExpression(node) {
    const callee = node.callee;
    if (callee.type !== "MemberExpression" || callee.property.name !== "createElement") return;
    const tag = node.arguments[0]?.type === "Literal" ? String(node.arguments[0].value).toLowerCase() : null;
    if (tag && CONTROLS[tag]) report({ node, messageId: "create", data: { tag, use: CONTROLS[tag] } });
  },
}));

const noNativeTitle = capped("no-native-title", {
  type: "suggestion",
  messages: { title: "title= on <{{tag}}> is the browser's own tooltip: use Tooltip (or Truncate for words cut short)." },
}, (context, report) => ({
  JSXOpeningElement(node) {
    const tag = intrinsic(node);
    const title = tag && tag !== "iframe" && attribute(node, "title");
    if (title) report({ node: title, messageId: "title", data: { tag } });
  },
}));

const noUiClass = capped("no-ui-class", {
  type: "suggestion",
  messages: { cls: "'{{cls}}' is the components module's class: use its component (or its prop), and give the piece a class of its own to place it." },
}, (context, report) => ({
  JSXAttribute(node) {
    if (node.name.name !== "className" || !node.value) return;
    const seen = new Set();
    for (const text of strings(node.value)) for (const match of text.matchAll(/(?:^|\s)(ui-[\w-]+)/g)) {
      if (seen.has(match[1])) continue;
      seen.add(match[1]);
      report({ node, messageId: "cls", data: { cls: match[1] } });
    }
  },
}));

const noRawText = capped("no-raw-text", {
  type: "suggestion",
  messages: {
    tag: "<{{tag}}> draws text by hand: use Text, Heading, the DescriptionList to come, or Snippet for code.",
    text: "Words straight in <{{tag}}>: give them to a component (Text, Heading, a prop).",
  },
}, (context, report) => {
  const isWords = (child) => {
    if (child.type === "JSXText") return child.value.trim() !== "";
    if (child.type !== "JSXExpressionContainer") return false;
    const e = child.expression;
    if (e.type === "Literal" && typeof e.value === "string") return e.value.trim() !== "";
    if (e.type === "TemplateLiteral") return true;
    if (e.type === "CallExpression") {
      const c = e.callee;
      return (c.type === "Identifier" && c.name === "t") || (c.type === "CallExpression" && c.callee.type === "Identifier" && c.callee.name === "translator");
    }
    return false;
  };
  return {
    JSXElement(node) {
      const tag = intrinsic(node.openingElement);
      if (!tag || tag === "svg" || tag === "title" || tag === "style" || tag === "option") return;
      if (TEXT_TAGS.has(tag)) return report({ node: node.openingElement, messageId: "tag", data: { tag } });
      const child = node.children.find(isWords);
      if (child) report({ node: child, messageId: "text", data: { tag } });
    },
  };
});

const SOURCE = "{js,jsx,ts,tsx,cjs,mjs}";
const TESTS = [`**/*.test.${SOURCE}`, "**/*.test-util.{ts,tsx}", "src/test/**"];
const scope = {
  linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "off" },
  languageOptions: { parser: tseslint.parser },
  plugins: { ui: { rules: { boundary, "no-raw-control": noRawControl, "no-native-title": noNativeTitle, "no-ui-class": noUiClass, "no-raw-text": noRawText } } },
};

/** The rules, with `exceptions` (lint/ui-exceptions.mjs, or another list: the test counts with none). */
export function uiRulesWith(exceptions) {
  const options = [{ exceptions }];
  return [
    { ...scope, files: [`src/**/*.${SOURCE}`], rules: { "ui/boundary": ["error", ...options] } },
    {
      ...scope,
      files: [`src/**/*.${SOURCE}`],
      ignores: ["src/ui/**", ...TESTS],
      rules: { "ui/no-raw-control": ["warn", ...options], "ui/no-native-title": ["warn", ...options], "ui/no-ui-class": ["warn", ...options] },
    },
    { ...scope, files: [`src/**/*.${SOURCE}`], ignores: ["src/ui/**", ...TESTS, `**/*.stories.${SOURCE}`], rules: { "ui/no-raw-text": ["warn", ...options] } },
  ];
}

export const uiRules = uiRulesWith(UI_EXCEPTIONS);
