/* The files that keep some of what lint/ui-rules.mjs forbids, each with its reason and how many it keeps (`max`). Up to `max`
 * the rule says nothing in that file; one more and it reports every one, so an exception cannot grow. No comment switches a
 * rule off: this list is the only way, and test/ui-lint.test.cjs fails an entry whose file is gone, whose count is 0 (delete
 * it) or above its cap, or that gives no reason. Each entry is also a decision for the human (M1 plan §3). */
const ART = "Product art: the creature, the stage and the balloon are drawn, not icons (a <svg>, injected markup or a canvas the drawing owns).";
const CARD = "The floating card is its own small OS window: portal tooltips and popovers clip there, so it keeps native titles and its own controls (decision for the human, V6/M1 §3).";
const LEGACY = "The legacy pre-Storybook page (design-system.html) with hand-made copies of the patterns; decision for the human: delete it (M1 §3, decision 1).";

export const UI_EXCEPTIONS = [
  { file: "src/features/call/AudioDevices.tsx", rule: "ui/boundary", max: 1, reason: "Its device list opens on Radix's Popover directly; the sweep (M1 S5) moves it onto the module's Popover." },
  { file: "src/features/settings/VoicePicker.tsx", rule: "ui/boundary", max: 2, reason: "Built on cmdk and lucide directly; the sweep (M1 S5) rebuilds it on the searchable Select and the module's icons." },
  { file: "src/call-controls/CallCard.tsx", rule: "ui/no-raw-control", max: 10, reason: CARD },
  { file: "src/call-controls/CallCard.tsx", rule: "ui/no-native-title", max: 11, reason: CARD },
  { file: "src/call-controls/card-shell.tsx", rule: "ui/no-raw-control", max: 3, reason: CARD },
  { file: "src/call-controls/card-shell.tsx", rule: "ui/no-native-title", max: 1, reason: CARD },
  { file: "src/features/avatar/CharacterAvatar.tsx", rule: "ui/no-raw-control", max: 2, reason: ART },
  { file: "src/features/avatar/MicrophoneHero.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/call/BalloonTail.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/call/CallStage.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
  { file: "src/features/conversation/VoiceBars.tsx", rule: "ui/no-raw-control", max: 1, reason: ART },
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
  { file: "src/design-system/foundations/Foundations.stories.tsx", rule: "ui/no-native-title", max: 3, reason: "Foundations draws the tokens themselves: a swatch names its token in a title." },
  { file: "src/design-system/foundations/InteractionStates.stories.tsx", rule: "ui/no-raw-control", max: 2, reason: "Draws raw boxes in the module's ui-state classes on purpose, to show each pseudo-state at rest." },
  { file: "src/design-system/foundations/InteractionStates.stories.tsx", rule: "ui/no-ui-class", max: 2, reason: "Draws raw boxes in the module's ui-state classes on purpose, to show each pseudo-state at rest." },
];
