/* The files that keep some of what lint/ui-rules.mjs forbids, each with its reason and how many it keeps (`max`). Up to `max`
 * the rule says nothing in that file; one more and it reports every one, so an exception cannot grow. No comment switches a
 * rule off: this list is the only way, and test/ui-lint.test.cjs fails an entry whose file is gone, whose count is 0 (delete
 * it) or above its cap, or that gives no reason. Each entry is also a decision for the human (M1 plan §3). */
const ART = "Product art: the creature, the stage and the balloon are drawn, not icons (a <svg>, injected markup or a canvas the drawing owns).";
const CARD = "The floating card is its own small OS window: portal tooltips and popovers clip there, so it keeps its own controls, and native titles only on a title cut short (its controls have no tooltips at all: operator 2026-12-03, decided) (decision for the human, V6/M1 §3).";
const LANGUAGES_MORE = "\"+N more\" opens every language from inside a line of words, drawn as that line's own link (its weight, always underlined); Button variant=\"link\" draws a heavier link, underlined only in running text. Decision for the human: the Button link's look here, or this one (sweep W2).";
const BOARD = "A button review board (the operator's, still open) shows a dialog's buttons on a bare dialog surface (ui-dialog-surface) with no head or title, which no component draws (DialogSurface always has its title); decision for the human: close the board, or draw that row in a whole DialogSurface.";
const LEGACY = "The legacy pre-Storybook page (design-system.html) with hand-made copies of the patterns; decision for the human: delete it (M1 §3, decision 1).";

export const UI_EXCEPTIONS = [
  { file: "src/features/call/AudioDevices.tsx", rule: "ui/boundary", max: 1, reason: "Its device list opens on Radix's Popover directly; the sweep (M1 S5) moves it onto the module's Popover." },
  { file: "src/features/settings/VoicePicker.tsx", rule: "ui/boundary", max: 1, reason: "Built on cmdk directly; the sweep (M1 S5) rebuilds it on the searchable Select." },
  { file: "src/call-controls/CallCard.tsx", rule: "ui/no-raw-control", max: 10, reason: CARD },
  { file: "src/call-controls/CallCard.tsx", rule: "ui/no-native-title", max: 2, reason: CARD },
  { file: "src/call-controls/card-shell.tsx", rule: "ui/no-raw-control", max: 3, reason: CARD },
  { file: "src/call-controls/CallCard.tsx", rule: "ui/no-raw-text", max: 1, reason: "The unread cue on the list's control is drawn: the bichos' \"!\" tag as an SVG of its own, its mark the drawing's <text> (decorative; the control's name says how many have unread replies), not words." },
  { file: "src/features/avatar/CharacterAvatar.tsx", rule: "ui/no-raw-control", max: 2, reason: ART },
  { file: "src/features/avatar/MicrophoneHero.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/call/BalloonTail.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/call/CallStage.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/conversation/VoiceBars.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/settings/ModelLanguages.tsx", rule: "ui/no-raw-control", max: 1, reason: LANGUAGES_MORE },
  { file: "src/features/settings/ModelLanguages.tsx", rule: "ui/no-raw-text", max: 1, reason: LANGUAGES_MORE },
  { file: "src/features/settings/ModelRuntime.tsx", rule: "ui/no-raw-control", max: 1, reason: "A model's build is chosen in an option card of its own around the system's radio (in the accent); RadioGroup's Radio rows and ChoiceCards draw another radio and another card. Decision for the human: which of them, or these (sweep W2)." },
  { file: "src/features/settings/ModelRuntime.tsx", rule: "ui/no-raw-text", max: 2, reason: "Its option cards' label and its group's legend: the native radio's own (see its no-raw-control entry, same decision)." },
  { file: "src/features/settings/model-facts.tsx", rule: "ui/no-raw-text", max: 8, reason: "The model's spec sheet: a description list that puts each label over its value on a narrow phone or with larger text, where DescriptionList keeps its two columns at every width. Decision for the human: a DescriptionList that stacks when narrow, or this one (sweep W2)." },
  { file: "src/features/settings/service-version.tsx", rule: "ui/no-raw-text", max: 4, reason: "The service's facts side by side, each under its name (the version at the start, the port at the card's end), a layout DescriptionList has not (terms beside their values, or one column). Decision for the human: such a layout in DescriptionList, or this one (sweep W2)." },
  { file: "src/features/settings/TryTake.tsx", rule: "ui/no-raw-control", max: 3, reason: "A scrubber over the drawn take (role=slider with its own keys); decision for the human: a Slider with a track slot, or this stays (M1 §3, decision 3)." },
  { file: "src/features/ButtonAudit.stories.tsx", rule: "ui/no-ui-class", max: 1, reason: BOARD },
  { file: "src/features/ButtonRoles.stories.tsx", rule: "ui/no-ui-class", max: 1, reason: BOARD },
  { file: "src/features/onboarding/Wizard.tsx", rule: "ui/no-raw-control", max: 1, reason: "The first-run setup's own frame, a fixed-height modal <dialog>: its brand, the stepper over the title, a body that slides in per step and a footer the pairing form sends its Connect into. Dialog's surface (a head with its title and close, a body, a footer) has no place for the stepper nor the step's travel; decision for the human: Dialog grows a setup layout, or this stays." },
  { file: "src/features/onboarding/ReadyStep.tsx", rule: "ui/no-raw-text", max: 2, reason: "The recap's rows are tiles (an icon, the term over its value, a check) laid out by the row itself; DescriptionItem draws only a term and a value in the list's own grid (its box is none). Decision for the human: DescriptionItem gets a leading and a trailing slot, or the recap keeps its own <dt>/<dd>." },
  { file: "src/features/pairing/MachineChoices.tsx", rule: "ui/no-raw-control", max: 1, reason: "Where the agents run, as cards that act at once (the no machine screen: no choice to confirm). No component is a whole card that is a plain button (ChoiceCard is a radio, Pressable has no card look); decision for the human: a Card that is a button, or this stays." },
  { file: "src/features/pairing/MachineChoices.tsx", rule: "ui/no-ui-class", max: 3, reason: "The same cards: they wear the interactive card's look (ui-card, ui-card--padded, ui-card--interactive) until a Card that is a button exists." },
  { file: "src/features/crash-reports/ReportPreview.tsx", rule: "ui/no-raw-text", max: 17, reason: "What a crash report holds, as terms over their values, and the trace and the logs as code (<pre>, not to copy: an example). DescriptionList's stacked layout draws the same rows but its terms on a 15px line where these take the page's (16.5px): a visible change, so not made in the sweep. Decision for the human: the preview takes DescriptionList (stacked), its code a code block, or this stays." },
  { file: "src/features/crash-reports/LogsViewer.tsx", rule: "ui/no-raw-text", max: 1, reason: "A search hit inside a log line is a <mark> (what was found, said as such), which Text does not draw; decision for the human: Text as a mark, or this stays." },
  { file: "src/design-system/Overview.stories.tsx", rule: "ui/no-raw-control", max: 1, reason: "The catalogue's overview links each specimen to its story in the catalogue's own window (target=_top, out of the story's frame), which Link does not open (in place or in a new tab only)." },
  { file: "src/journeys/main.tsx", rule: "ui/no-raw-control", max: 2, reason: "The dev harness's own index page (journeys.html), not the product." },
  { file: "src/journeys/main.tsx", rule: "ui/no-raw-text", max: 8, reason: "The dev harness's own index page (journeys.html), not the product." },
  { file: "src/design-system/AppPatterns.tsx", rule: "ui/no-raw-control", max: 19, reason: LEGACY },
  { file: "src/design-system/AppPatterns.tsx", rule: "ui/no-native-title", max: 1, reason: LEGACY },
  { file: "src/design-system/AppPatterns.tsx", rule: "ui/no-ui-class", max: 27, reason: LEGACY },
  { file: "src/design-system/AppPatterns.tsx", rule: "ui/no-raw-text", max: 104, reason: LEGACY },
  { file: "src/design-system/DesignSystemPage.tsx", rule: "ui/no-raw-control", max: 3, reason: LEGACY },
  { file: "src/design-system/DesignSystemPage.tsx", rule: "ui/no-ui-class", max: 4, reason: LEGACY },
  { file: "src/design-system/DesignSystemPage.tsx", rule: "ui/no-raw-text", max: 24, reason: LEGACY },
  { file: "src/design-system/foundations/Foundations.stories.tsx", rule: "ui/no-native-title", max: 2, reason: "Foundations draws the tokens themselves: a swatch names its token in a title." },
  { file: "src/design-system/foundations/InteractionStates.stories.tsx", rule: "ui/no-raw-control", max: 2, reason: "Draws raw boxes in the module's ui-state classes on purpose, to show each pseudo-state at rest." },
  { file: "src/design-system/foundations/InteractionStates.stories.tsx", rule: "ui/no-ui-class", max: 2, reason: "Draws raw boxes in the module's ui-state classes on purpose, to show each pseudo-state at rest." },
];
