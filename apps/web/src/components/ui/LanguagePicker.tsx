import { translator } from "../../i18n/translator";
import { LanguageIcon } from "./Icons";
import { Select, type SelectOption } from "./Select";

export interface LanguageOption {
  value: string;
  label: string;
  /** The language the label is written in, where the label is the language's own name ("Deutsch", "日本語"): it is
   *  then read aloud in that language. Left out where the label is in the interface's language. */
  lang?: string;
}

interface LanguagePickerProps {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  options: LanguageOption[];
  /** Its name where no visible label gives it one (a filter in a toolbar); it then wears the language icon, which says
   *  what the box holds. Named by a visible label (a Field's, a settings row's), it has none. */
  "aria-label"?: string;
  size?: "sm" | "md";
  className?: string;
}

/* Languages to choose from: a Select with its search on (the interface's language, the transcription's, the voices'
 * filter). Decided here once, for every language list: the search finds a language by the name listed, its English name
 * and its code; the language icon shows only where no visible label names the box; a language's own name is read in
 * that language. The order is the caller's (a speech model's languages come in the model's own order). */
export function LanguagePicker({ id, value, onValueChange, options, "aria-label": label, size = "md", className }: LanguagePickerProps) {
  const t = translator();
  const items: SelectOption[] = options.map((option) => ({
    value: option.value,
    label: option.lang ? <span lang={option.lang}>{option.label}</span> : option.label,
    textValue: option.label,
    keywords: option.value ? [option.value, englishName(option.value)] : undefined,
  }));
  return <Select searchable id={id} value={value} onValueChange={onValueChange} options={items} size={size} className={className}
    aria-label={label} leading={label ? <LanguageIcon /> : undefined}
    searchLabel={t("languagePicker.search")} noMatch={(query) => t("languagePicker.noMatch", { query })} />;
}

let english: Intl.DisplayNames | undefined;

/** A language's name in English, which a search finds it by whatever language the list is in; "" when there is none. */
function englishName(tag: string) {
  try {
    english ??= new Intl.DisplayNames(["en"], { type: "language" });
    return english.of(tag) ?? "";
  } catch {
    // Not a language tag (a placeholder value), or no Intl.DisplayNames here.
    return "";
  }
}
