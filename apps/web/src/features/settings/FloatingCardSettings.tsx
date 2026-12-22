import { useEffect, useState, type CSSProperties } from "react";
import { Button, ChoiceCard, Group, Pressable, RadioGroup, Row, Section, Segmented, Switch, Text, Tooltip } from "@sidevoice/ui/primitives";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import { stillAvatar } from "../avatar/avatar-state";
import { AGENT_TO_COME, avatarFor, avatarTone } from "../avatar/avatar-spec";
import { avatarColor } from "../avatar/bicho-draw";
import { host, type CallControlsBridge } from "../../host";
import { useRoomStore } from "../../state/room-store";
import { CARD_CORNERS, CARD_FORMATS, CARD_SIZES, setFloatingCard, useFloatingCard, type CardCorner, type CardFormat } from "../../state/floating-card";
import { DesktopCallSettings } from "./DesktopCallSettings";
import type { MessageKey, Translate } from "../../i18n/translator";

/* Settings → Floating card, after Call, in the desktop app only (where its card is): the card's style with a still,
 * simplified preview of each, its starting size, the corner it first appears in, whether the call's controls always show,
 * and forgetting where the person moved it and the size they left it at (decided 2026-10-19, sidevoice-playground#131).
 * The style and size are this device's (state/floating-card.ts); the rest is the app's (CallControlsBridge). */

const FORMAT_WORDS: Record<CardFormat, { name: MessageKey; hint: MessageKey }> = {
  card: { name: "settings.floatingCard.format.card", hint: "settings.floatingCard.format.cardHint" },
  pip: { name: "settings.floatingCard.format.pip", hint: "settings.floatingCard.format.pipHint" },
  avatar: { name: "settings.floatingCard.format.avatar", hint: "settings.floatingCard.format.avatarHint" },
};

/** Shown only inside the app, where it offers the floating card. */
export function useFloatingCardSection(): boolean {
  return !!host().callControls;
}

export function FloatingCardSettings({ t }: { t: Translate }) {
  const bridge = host().callControls;
  const prefs = useFloatingCard();
  const [app, setApp] = useState<{ corner?: CardCorner; moved?: boolean; enabled?: boolean; alwaysShown?: boolean } | null>(null);
  // Leaving Settings ends a preview showing at once.
  useEffect(() => () => { bridge?.endPreview?.(); }, [bridge]);
  useEffect(() => {
    let gone = false;
    void bridge?.settings().then((value) => { if (!gone) setApp({ corner: value.corner, moved: value.moved, enabled: value.enabled, alwaysShown: value.alwaysShown }); }).catch(() => undefined);
    return () => { gone = true; };
  }, [bridge]);
  if (!bridge) return null;
  // A change shows the real card for a moment, where the app offers it.
  // Off: no card shows (not even the moment a change shows it), and the rest of the section stays, disabled.
  const off = app?.enabled === false;
  const changed = () => { if (!off) bridge.preview?.(); };
  return <Section id="floating-card" title={t("settings.section.floatingCard")} description={t("settings.floatingCard.description")}>
    {bridge.setEnabled && <Group><EnabledRow bridge={bridge} on={!off} t={t} onChange={(enabled) => setApp((now) => ({ ...now, enabled }))} /></Group>}
    <Group>
      <Row label={t("settings.floatingCard.style")} block>
        {/* Each card chooses through its own press (a press on the chosen one shows the card again). */}
        <RadioGroup className="floating-card-choices" label={t("settings.floatingCard.style")}>
          {CARD_FORMATS.map((format) => (
            <ChoiceCard key={format} className="floating-card-choice" selected={prefs.format === format} disabled={off}
              picture={<CardPreview format={format} controls={app?.alwaysShown === true} />}
              onSelect={() => { setFloatingCard({ format }); changed(); }}>
              <Text as="strong">{t(FORMAT_WORDS[format].name)}</Text>
              <Text as="small" size="xs" tone="muted" weight="regular">{t(FORMAT_WORDS[format].hint)}</Text>
            </ChoiceCard>
          ))}
        </RadioGroup>
      </Row>
      <DesktopCallSettings t={t} disabled={off} onChange={(alwaysShown) => setApp((now) => ({ ...now, alwaysShown }))} />
      <Row label={t("settings.floatingCard.size")} description={prefs.format === "pip" ? t("settings.floatingCard.sizeHint") : undefined}>
        <Segmented size="sm" label={t("settings.floatingCard.size")} value={prefs.size} onChange={(size) => {
          setFloatingCard({ size });
          // A preset drops a size the person dragged the picture to; the card shows once the app has.
          void Promise.resolve(bridge.clearSize?.()).catch(() => undefined).then(changed);
        }}
          items={CARD_SIZES.map((size) => ({ value: size, disabled: off, label: t(`settings.floatingCard.size.${size}` as MessageKey) }))} />
      </Row>
      {bridge.setCorner && <CornerRow bridge={bridge} corner={app?.corner ?? "tr"} t={t} disabled={off}
        onChange={(corner) => { setApp((now) => ({ ...now, corner })); changed(); }} />}
      {bridge.resetPlace && <Row label="">
        <Button variant="secondary" size="sm" disabled={off}
          onClick={() => { void bridge.resetPlace!().then(() => { setApp((now) => ({ ...now, moved: false })); changed(); }); }}>
          {t("settings.floatingCard.reset")}
        </Button>
      </Row>}
    </Group>
  </Section>;
}

/** Where a card first appears: four spots on a small screen. */
function CornerRow({ bridge, corner, onChange, t, disabled }: { bridge: CallControlsBridge; corner: CardCorner; onChange(corner: CardCorner): void; t: Translate; disabled: boolean }) {
  return <Row label={t("settings.floatingCard.corner")} description={t("settings.floatingCard.cornerHint")}>
    {/* Each spot is a tile drawn as the corner it chooses (a Pressable radio), choosing through its own press. */}
    <RadioGroup className="floating-card-corners" label={t("settings.floatingCard.corner")}>
      {CARD_CORNERS.map((each) => {
        const label = t(`settings.floatingCard.corner.${each}` as MessageKey);
        return <Tooltip key={each} action content={label}>
          <Pressable role="radio" className="floating-card-corner" data-corner={each} aria-checked={each === corner}
            aria-label={label} disabled={disabled} onClick={() => { void bridge.setCorner!(each).then((value) => onChange(value.corner)); }} />
        </Tooltip>;
      })}
    </RadioGroup>
  </Row>;
}

/** A still, simplified picture of a format where it first sits, on a corner of a screen in the page's theme: shapes for
 *  its words and controls, and the creature it would show (the call's conversation's; else the first; else the agent to
 *  come, AGENT_TO_COME, as the card draws it), still, tinted with that creature's colour (as the card tints its face). `controls`:
 *  "Always show the call controls" is on, so each format is drawn with its controls out, as they will appear: the title card's row
 *  of buttons, the picture's header actions, the avatar's ring round the creature (four over its head, four under it, hang up red:
 *  call-controls/AvatarControls.tsx). */
function CardPreview({ format, controls }: { format: CardFormat; controls: boolean }) {
  const threadId = useRoomStore((state) => state.session.selected ?? state.participants[0]?.threadId ?? null);
  const spec = threadId ? avatarFor(threadId) : AGENT_TO_COME;
  const tone = avatarTone(avatarColor(spec)) as CSSProperties;
  const figure = <CharacterAvatar spec={spec} state={STILL} size={format === "avatar" ? "stage" : "small"} />;
  return <span className="floating-card-preview" data-format={format} aria-hidden="true" style={tone}>
    {format === "card" && <span className="fcp-card"><span className="fcp-face">{figure}</span><span className="fcp-lines">{LINE}{LINE}{LINE}</span>{controls && <span className="fcp-card-controls">{DOTS}</span>}</span>}
    {format === "pip" && <span className="fcp-pip"><span className="fcp-lines">{LINE}{controls && <span className="fcp-actions">{DOT}{DOT}{DOT}</span>}</span><span className="fcp-stage">{figure}</span><span className="fcp-bar">{DOTS}</span></span>}
    {format === "avatar" && <span className="fcp-avatar">{figure}</span>}
    {format === "avatar" && controls && <span className="fcp-ring fcp-card-controls" data-out>{RING.map((angle) => <span className="fcp-dot" key={angle} style={{ "--a": angle + "deg" } as CSSProperties} />)}</span>}
  </span>;
}

const STILL = stillAvatar("idle");
/** The avatar's ring, as the card lays it (AvatarControls OVER and UNDER): four over the head, four under it, hang up last. */
const RING = [210, 250, 290, 330, 150, 110, 70, 30];
/** A preview's shapes: a line of words, and a control (a call bar's four, the last its hang-up). */
const LINE = <span className="fcp-line" />;
const DOT = <span className="fcp-dot" />;
const DOTS = <>{DOT}{DOT}{DOT}{DOT}</>;

/** The master switch, first in the section: on by default; off, no card shows during a call and the rest stays in view,
 *  disabled, with this row's line saying what turns it back on (decided 2026-10-20). */
function EnabledRow({ bridge, on, onChange, t }: { bridge: CallControlsBridge; on: boolean; onChange(enabled: boolean): void; t: Translate }) {
  const [failed, setFailed] = useState(false);
  const change = (next: boolean) => {
    onChange(next); setFailed(false);
    void bridge.setEnabled!(next).then((value) => { onChange(value.enabled); if (value.enabled) bridge.preview?.(); }).catch(() => { onChange(!next); setFailed(true); });
  };
  return <Row label={t("settings.callCard.enabled")} description={failed ? undefined : t(on ? "settings.callCard.enabledOnHint" : "settings.callCard.enabledOffHint")}>
    <Switch checked={on} aria-label={t("settings.callCard.enabled")} onChange={change} />
    {failed && <Text as="span" className="desktop-shortcut-error" tone="danger" announce="assertive">{t("settings.desktop.changeFailed")}</Text>}
  </Row>;
}
