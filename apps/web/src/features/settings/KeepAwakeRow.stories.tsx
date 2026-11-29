import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Group, Row } from "../../components/ui/Card";
import { Switch } from "../../components/ui/Switch";
import { translator } from "../../i18n/translator";
import "./settings.css";

/* Settings › Call, under "This device": keep the screen on during a call (web#445). Shown only in a browser or a phone, where a
 * page can hold the screen awake; the desktop app keeps its computer awake as any app does, so it has no row. The row is drawn in
 * SettingsDialog itself (CallSettings), so this page draws the same Group, Row and Switch with the same words: the three states
 * are a browser that can hold the screen (on or off) and one that cannot, whose switch is off and disabled with its own hint. */

function Specimen({ supported, initial }: { supported: boolean; initial: boolean }) {
  const t = translator();
  const [keepAwake, setKeepAwake] = useState(initial);
  return (
    <div style={{ maxWidth: 640 }}>
      <Group title={t("settings.call.device")}>
        <Row label={t("settings.call.keepAwake")} description={supported ? t("settings.call.keepAwakeHint") : t("settings.call.keepAwakeUnsupported")}>
          <Switch checked={keepAwake && supported} disabled={!supported} onChange={setKeepAwake} aria-label={t("settings.call.keepAwake")} />
        </Row>
      </Group>
    </div>
  );
}

const meta = { title: "Product/Settings/KeepAwakeRow", tags: ["!autodocs"], parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The screen is kept on during a call. */
export const On: Story = { render: () => <Specimen supported initial /> };

/** The choice not made (or turned off): the screen follows the device's own timeout. */
export const Off: Story = { render: () => <Specimen supported initial={false} /> };

/** A browser that cannot hold the screen awake: the switch is off and disabled, and the hint says why. */
export const Unsupported: Story = { render: () => <Specimen supported={false} initial /> };
