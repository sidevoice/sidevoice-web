/* The files that keep some of what lint/ui-rules.mjs forbids, each with its reason and how many it keeps (`max`). Up to `max`
 * the rule says nothing in that file; one more and it reports every one, so an exception cannot grow. No comment switches a
 * rule off: this list is the only way, and test/ui-lint.test.cjs fails an entry whose file is gone, whose count is 0 (delete
 * it) or above its cap, or that gives no reason. Each entry is also a decision for the human (M1 plan §3). */
const ART = "Product art: the creature, the stage and the balloon are drawn, not icons (a <svg>, injected markup or a canvas the drawing owns).";
const CARD = "The floating card is its own small OS window: portal tooltips and popovers clip there, so it keeps its own controls, and native titles only on a title cut short (its controls have no tooltips at all: operator 2026-12-03, decided) (decision for the human, V6/M1 §3).";
const DEVICES = "Its device list opens on hover as well as by a press, and holds while the pointer is over it: it is built on Radix's Popover directly (its trigger the microphone's own caret, its panel in the module's popover look). The module's Popover opens by a press alone, so the list moves there once Popover can open on hover (decision for the human, M1 S5/W3).";
const CALL_MENU = "The call's ⋮ menu is the runtime's: services/room-session-controller.js and the playground's mock room open and close its <details> by id and class, and lib/use-surface counts it as over the page; it becomes a DropdownMenu once the runtime lets go of it. Its microphone level is a meter for assistive technology only (#mic-level-meter, its aria-valuenow written by the runtime), which no catalogue component draws (decision for the human, M1 S5/W3).";
const PANEL_DIALOG = "A column (or a sheet) that is a dialog only while it lies over the call (a phone, a compact window) and a region of the page otherwise; lib/use-surface holds its focus, Escape and return. The Dialog primitive is a modal <dialog> of its own, not a panel that turns modal (decision for the human: a sheet primitive, M1 S5/W3).";
const BARE = "A bare control whose look is its content and whose answer to the pointer is drawn around it, not on it; Pressable would lay the theme's hover and press wash over it, a look it never had (decision for the human: Pressable's wash, or another catalogue component, M1 S5/W3).";
const LANGUAGES_MORE = "\"+N more\" opens every language from inside a line of words, drawn as that line's own link (its weight, always underlined); Button variant=\"link\" draws a heavier link, underlined only in running text. Decision for the human: the Button link's look here, or this one (sweep W2).";
const LEGACY = "The legacy pre-Storybook page (design-system.html) with hand-made copies of the patterns; decision for the human: delete it (M1 §3, decision 1).";

export const UI_EXCEPTIONS = [
  { file: "src/features/call/AudioDevices.tsx", rule: "ui/boundary", max: 1, reason: DEVICES },
  { file: "src/features/call/AudioDevices.tsx", rule: "ui/no-raw-control", max: 1, reason: DEVICES },
  { file: "src/features/call/AudioDevices.tsx", rule: "ui/no-ui-class", max: 1, reason: DEVICES },
  { file: "src/features/call/CallToolbar.tsx", rule: "ui/no-raw-control", max: 5, reason: CALL_MENU },
  { file: "src/features/room/ConversationSidebar.tsx", rule: "ui/no-raw-control", max: 1, reason: PANEL_DIALOG },
  { file: "src/features/conversation/TranscriptPanel.tsx", rule: "ui/no-raw-control", max: 1, reason: PANEL_DIALOG },
  { file: "src/features/room/AgentMessage.tsx", rule: "ui/no-raw-text", max: 1, reason: "The phrase to say is a quotation, quoted as it is to be said (a <blockquote> holding the mark and the phrase's Text); Text draws no quotation (its `as` is p, span, div, strong, em or small). Decision for the human: Text as a quotation, or a plain box that drops the quotation (M1 S6/W3)." },
  { file: "src/features/room/MachineList.tsx", rule: "ui/no-raw-text", max: 1, reason: "Start at sign-in: the whole row (its words and hint, Texts) is the label of its Switch, so a press on the words toggles it; Row draws another look, and Field a field. Decision for the human: a labelled Switch row in the catalogue, or this (M1 S6/W3)." },
  { file: "src/features/room/ConversationRows.tsx", rule: "ui/no-raw-control", max: 1, reason: `${BARE} A conversation's row: one button, the face of the room's card (or of the floating card's row), whose edge, fill, hover and chosen bar are the row's; the ListRow the plan names takes no button form.` },
  { file: "src/features/conversation/UnheardMark.tsx", rule: "ui/no-raw-control", max: 2, reason: `${BARE} A never-played reply's mark: the whole mark takes the click and its arrow is the toggle (the bubble's hover turns the circle into the arrow).` },
  { file: "src/features/conversation/FoldedText.tsx", rule: "ui/no-raw-control", max: 1, reason: `${BARE} See more: a text toggle in the transcript's own accent and type (T31), which Button's link look and DisclosureLink draw otherwise.` },
  { file: "src/features/settings/VoicePicker.tsx", rule: "ui/boundary", max: 1, reason: "Built on cmdk directly; the sweep (M1 S5) rebuilds it on the searchable Select." },
  { file: "src/call-controls/CallCard.tsx", rule: "ui/no-raw-control", max: 10, reason: CARD },
  { file: "src/call-controls/CallCard.tsx", rule: "ui/no-native-title", max: 2, reason: CARD },
  { file: "src/call-controls/card-shell.tsx", rule: "ui/no-raw-control", max: 3, reason: CARD },
  { file: "src/features/avatar/CharacterAvatar.tsx", rule: "ui/no-raw-control", max: 2, reason: ART },
  { file: "src/features/avatar/MicrophoneHero.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/call/BalloonTail.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/call/CallStage.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/conversation/VoiceBars.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/conversation/VoiceBars.tsx", rule: "ui/no-raw-text", max: 8, reason: "Product art: the voice's bars are drawn as elements (a bar an <i>, the meter's moving middle a <b>), not words; the bars' sheets and their e2e read them so." },
  { file: "src/features/settings/ModelLanguages.tsx", rule: "ui/no-raw-control", max: 1, reason: LANGUAGES_MORE },
  { file: "src/features/settings/ModelLanguages.tsx", rule: "ui/no-raw-text", max: 1, reason: LANGUAGES_MORE },
  { file: "src/features/settings/ModelRuntime.tsx", rule: "ui/no-raw-control", max: 1, reason: "A model's build is chosen in an option card of its own around the system's radio (in the accent); RadioGroup's Radio rows and ChoiceCards draw another radio and another card. Decision for the human: which of them, or these (sweep W2)." },
  { file: "src/features/settings/ModelRuntime.tsx", rule: "ui/no-raw-text", max: 2, reason: "Its option cards' label and its group's legend: the native radio's own (see its no-raw-control entry, same decision)." },
  { file: "src/features/settings/model-facts.tsx", rule: "ui/no-raw-text", max: 8, reason: "The model's spec sheet: a description list that puts each label over its value on a narrow phone or with larger text, where DescriptionList keeps its two columns at every width. Decision for the human: a DescriptionList that stacks when narrow, or this one (sweep W2)." },
  { file: "src/features/settings/service-version.tsx", rule: "ui/no-raw-text", max: 4, reason: "The service's facts side by side, each under its name (the version at the start, the port at the card's end), a layout DescriptionList has not (terms beside their values, or one column). Decision for the human: such a layout in DescriptionList, or this one (sweep W2)." },
  { file: "src/features/settings/TryTake.tsx", rule: "ui/no-raw-control", max: 3, reason: "A scrubber over the drawn take (role=slider with its own keys); decision for the human: a Slider with a track slot, or this stays (M1 §3, decision 3)." },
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
