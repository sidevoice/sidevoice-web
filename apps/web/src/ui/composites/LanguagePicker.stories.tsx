import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Field } from "../primitives/Field";
import { LanguagePicker, type LanguageOption } from "./LanguagePicker";
// Interface languages, as the app lists its own: each in its own name, read in its own language (sample data: the app's list
// is its catalogues').
const OWN_NAMES: LanguageOption[] = [{ value: "", label: "Automatic" }, ...([
  ["de", "Deutsch"], ["en", "English"], ["es", "Español"], ["fr", "Français"], ["hi", "हिन्दी"], ["it", "Italiano"],
  ["ja", "日本語"], ["ko", "한국어"], ["pl", "Polski"], ["pt-BR", "Português (Brasil)"], ["zh-Hans", "简体中文"],
] as const).map(([value, label]) => ({ value, label, lang: value }))];
// A speech model's languages, named in the interface's language (here English), in the model's own order.
const SPOKEN: LanguageOption[] = [{ value: "", label: "Detect automatically" },
  ...["en", "zh", "de", "es", "ru", "ko", "fr", "ja", "pt", "tr", "pl", "ca", "nl", "ar", "sv", "it", "id", "hi", "fi", "vi"]
    .map((value) => ({ value, label: new Intl.DisplayNames(["en"], { type: "language" }).of(value) ?? value }))];

function InField({ id, label, options }: { id: string; label: string; options: LanguageOption[] }) {
  const [value, setValue] = useState("");
  return <Field label={label}><LanguagePicker id={id} value={value} onValueChange={setValue} options={options} /></Field>;
}

function AsFilter() {
  const [value, setValue] = useState("");
  return <LanguagePicker id="ds-lang-filter" size="sm" aria-label="Language" value={value} onValueChange={setValue}
    options={[{ value: "", label: "All languages" }, ...SPOKEN.slice(1, 8)]} />;
}

/* Languages to choose from: a Select with its search on, built once for every language list. The search is typed in the
 * box itself (open, it empties under the caret, the chosen language dimmed until something is typed). It finds a
 * language by the name shown, its English name or its code ("spanish", "es" and "Español" all find Español). Named by a
 * visible label it has no icon; where nothing names it (a filter in a toolbar) it wears the language icon. */
const meta = {
  title: "Composites/LanguagePicker",
  component: LanguagePicker,
  args: { id: "ds-lang", value: "", onValueChange: () => {}, options: OWN_NAMES },
  decorators: [(Story) => <div style={{ maxWidth: 320 }}><Story /></div>],
} satisfies Meta<typeof LanguagePicker>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The interface's language, in a field: its label names it, so no icon. */
export const InAField: Story = { name: "In a field", render: () => <InField id="ds-lang-interface" label="Interface language" options={OWN_NAMES} /> };

/** A speech model's languages, named in the interface's language. */
export const SpokenLanguages: Story = { name: "Spoken languages", render: () => <InField id="ds-lang-spoken" label="Language you speak" options={SPOKEN} /> };

/** A filter where no label names it (the voice picker's): small, and the language icon says what it is. */
export const AsAFilter: Story = { name: "As a filter", render: () => <AsFilter /> };
