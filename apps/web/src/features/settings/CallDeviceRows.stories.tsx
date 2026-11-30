import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Group, Row } from "../../components/ui/Card";
import { Segmented } from "../../components/ui/Segmented";
import { Switch } from "../../components/ui/Switch";
import { SPEAKING_STYLE_OPTIONS, DEFAULT_CALL_PREFERENCES, type SpeakingStyle } from "../../services/call-preferences";
import { translator } from "../../i18n/translator";
import "./settings.css";

/* Settings › Call, under "This device": how the agent speaks (web#632: Brief, Normal or Detailed, Normal by default, each with a
 * line saying what it means) and, only where a page can hold the screen awake (a browser with a Screen Wake Lock, or a phone's
 * app; never the desktop app), keeping the screen on during a call (web#445). The rows are drawn in SettingsDialog itself, so this
 * page draws the same Group, Row, Segmented and Switch with the same words, the options being the app's own list. */

function Specimen({ awake, initial }: { awake: boolean; initial: SpeakingStyle }) {
  const t = translator();
  const [style, setStyle] = useState(initial);
  const [keepAwake, setKeepAwake] = useState(false);
  return (
    <div style={{ maxWidth: 640 }}>
      <Group title={t("settings.call.device")}>
        <Row label={t("settings.call.speaking")} description={t(SPEAKING_STYLE_OPTIONS.find((option) => option.value === style)!.description)}>
          <Segmented size="sm" label={t("settings.call.speaking")} value={style} onChange={setStyle}
            items={SPEAKING_STYLE_OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }))} />
        </Row>
        {awake && <Row label={t("settings.call.keepAwake")} description={t("settings.call.keepAwakeHint")}>
          <Switch checked={keepAwake} onChange={setKeepAwake} aria-label={t("settings.call.keepAwake")} />
        </Row>}
      </Group>
    </div>
  );
}

const meta = { title: "Product/Settings/CallDeviceRows", tags: ["!autodocs"], parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A browser or phone: the speaking style (Normal) and keep the screen on. */
export const BrowserOrPhone: Story = { render: () => <Specimen awake initial={DEFAULT_CALL_PREFERENCES.speakingStyle} /> };

/** The desktop app, or a browser that cannot hold the screen: the speaking style alone. */
export const SpeakingOnly: Story = { render: () => <Specimen awake={false} initial={DEFAULT_CALL_PREFERENCES.speakingStyle} /> };

/** Brief and Detailed selected: the line under the label changes with the choice. */
export const Brief: Story = { render: () => <Specimen awake initial="brief" /> };
export const Detailed: Story = { render: () => <Specimen awake initial="detailed" /> };
