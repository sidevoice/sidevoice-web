import { useMemo, useState } from "react";
import { Command } from "cmdk";
import { useKeyedList, scrollFade } from "@sidevoice/ui";
import { SearchIcon } from "@sidevoice/ui/icons";
import { Input, ListOption, Popover, SelectButton } from "@sidevoice/ui/primitives";
import { LanguagePicker } from "@sidevoice/ui/composites";
import { translator } from "../../i18n/translator";
import "./voice-picker.css";

export type VoiceChoice = { id: string; name: string | null; languages: string[]; gender?: string | null };
const AUTOMATIC_VALUE = "__sidevoice_automatic_voice__";

type Props = {
  id: string;
  value: string;
  automatic: string;
  voices: VoiceChoice[];
  onValueChange: (value: string) => void;
};

function languageName(tag: string) {
  try { return new Intl.DisplayNames([document.documentElement.lang || "en"], { type: "language" }).of(tag) ?? tag; }
  catch { return tag; }
}

export function VoicePicker({ id, value, automatic, voices, onValueChange }: Props) {
  const t = translator();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("");
  const languages = useMemo(() => [...new Set(voices.flatMap((voice) => voice.languages))]
    .sort((a, b) => languageName(a).localeCompare(languageName(b))), [voices]);
  const normalized = query.trim().toLocaleLowerCase();
  const shown = voices.filter((voice) => (!language || voice.languages.includes(language)) &&
    (!normalized || [voice.name, voice.id].some((part) => part?.toLocaleLowerCase().includes(normalized))));
  const automaticShown = !language && (!normalized || automatic.toLocaleLowerCase().includes(normalized));
  const chosen = voices.find((voice) => voice.id === value);
  const keyed = useKeyedList();
  const select = (next: string) => { onValueChange(next); setOpen(false); };
  const changeOpen = (next: boolean) => { setOpen(next); keyed.set(false); if (!next) { setQuery(""); setLanguage(""); } };

  return <Popover label={t("voice.voice")} side="bottom" align="start" layout="list" open={open} onOpenChange={changeOpen} className="voice-picker"
    trigger={<SelectButton id={id} open={open} className="voice-picker-trigger" aria-haspopup="dialog" aria-expanded={open} data-value={value}>
      {(chosen?.name ?? chosen?.id ?? value) || automatic}
    </SelectButton>}>
    <Command className="voice-picker-command" shouldFilter={false} loop label={t("voice.picker.search")} onKeyDown={keyed.onKeyDown}>
      <div className="voice-picker-tools">
        <Command.Input asChild autoFocus value={query} onValueChange={(next) => { setQuery(next); keyed.set(true); }} aria-label={t("voice.picker.search")} placeholder={t("voice.picker.search")}>
          <Input boxClassName="voice-picker-search" leading={<SearchIcon size={16} />} />
        </Command.Input>
        {languages.length > 0 && <LanguagePicker id="voice-picker-language" className="voice-picker-language" value={language} onValueChange={setLanguage} aria-label={t("voice.picker.language")}
          options={[{ value: "", label: t("voice.picker.allLanguages") }, ...languages.map((tag) => ({ value: tag, label: languageName(tag) }))]} />}
      </div>
      {/* The rows every list has (ListOption), the chosen one checked. */}
      <Command.List ref={scrollFade} className="voice-picker-list" data-keys={keyed.keys} onPointerMove={keyed.onPointerMove}>
        {automaticShown && <Command.Item asChild value={AUTOMATIC_VALUE} onSelect={() => select("")}>
          <ListOption className="voice-picker-item" checked={value === ""} label={<span className="voice-picker-name">{automatic}</span>} />
        </Command.Item>}
        {shown.map((voice) => <Command.Item key={voice.id} asChild value={voice.id} onSelect={() => select(voice.id)}>
          <ListOption className="voice-picker-item" checked={value === voice.id} label={<span className="voice-picker-name">{voice.name ?? voice.id}</span>}
            badge={voice.languages.length > 0 && <span className="voice-picker-meta">{voice.languages.map(languageName).join(", ")}</span>} />
        </Command.Item>)}
        {!automaticShown && shown.length === 0 && <Command.Empty className="voice-picker-empty">{t("voice.picker.noResults")}</Command.Empty>}
      </Command.List>
    </Command>
  </Popover>;
}
