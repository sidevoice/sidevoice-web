import { useRef } from "react";
import { Button, CopyButton, DialogSurface, Heading, ScrollArea, Text } from "@sidevoice/ui/primitives";
import { RefreshIcon } from "@sidevoice/ui/icons";
import { useDialogFocusReturn } from "@sidevoice/ui";
import { translator } from "../../i18n/translator";
import "./diagnostics.css";

/* The call's diagnostics. The runtime (room-session-controller.js) opens it with showModal on #connection-stats, owns
 * the clicks of its close and refresh buttons, and writes every figure, fact, stage, row and status line into the
 * elements below by id; this draws the frame and names each part. So neither of those buttons takes a React click. The
 * copy button is the one copy action (CopyButton): it asks the runtime for the aggregates' text at the press
 * (`sidevoiceActions.statsAggregatesText`), and the runtime disables it, by id, while nothing is measured. */
export function ConnectionStatsDialog() {
  const t = translator();
  // Opened from ⋮'s menu, which shuts as it opens: closed, focus goes back to ⋮ (focus-return.ts).
  const dialog = useRef<HTMLDialogElement>(null);
  useDialogFocusReturn(dialog);
  // What a refused copy selects for the person to copy by hand: the tables.
  const aggregates = useRef<HTMLDivElement>(null);
  return (
    <dialog ref={dialog} id="connection-stats" className="ui-dialog stats-dialog" data-layout="dialog" aria-labelledby="stats-title">
      <DialogSurface titleId="stats-title" eyebrow={t("stats.eyebrow")} title={t("stats.title")} closeId="stats-close" closeable closeLabel={t("stats.close")}
        footer={<>
          <Text size="sm" className="stats-updated"><Text as="span">{t("stats.updated")}</Text> <span id="stats-updated" /></Text>
          <Button variant="secondary" id="stats-refresh"><RefreshIcon />{t("stats.refresh")}</Button>
        </>}>
        <Text size="sm" id="stats-status" className="stats-status" announce="polite">{t("stats.collecting")}</Text>
        <div className="stats-metrics">
          <div className="stats-metric"><Text as="span" tone="muted">{t("stats.recognition")}</Text><Text as="strong" size="2xl" weight="bold" tone="default" id="stats-recognition">—</Text><Text as="small">{t("stats.recognitionNote")}</Text></div>
          <div className="stats-metric"><Text as="span" tone="muted">{t("stats.response")}</Text><Text as="strong" size="2xl" weight="bold" tone="default" id="stats-response">—</Text><Text as="small">{t("stats.responseNote")}</Text></div>
        </div>
        <section className="stats-section" aria-labelledby="stats-connection-title">
          <Heading level={3} size="md" id="stats-connection-title">{t("stats.connection")}</Heading>
          <dl className="stats-facts" id="stats-connection" />
        </section>
        <section className="stats-section" aria-labelledby="stats-stages-title">
          <Heading level={3} size="md" id="stats-stages-title">{t("stats.stages")}</Heading>
          <Text size="sm" className="stats-note" id="stats-stages-note">{t("stats.stagesNote")}</Text>
          <ol id="stats-stages" className="stats-stages" aria-label={t("stats.stages")} />
        </section>
        <section className="stats-section" aria-labelledby="stats-aggregates-title">
          <Heading level={3} size="md" id="stats-aggregates-title">{t("stats.aggregates")}</Heading>
          <Text size="sm" className="stats-note" id="stats-aggregates-note">{t("stats.aggregatesNote")}</Text>
          <div id="stats-aggregates" className="stats-aggregates" ref={aggregates} />
          <div className="stats-aggregates-actions">
            <CopyButton labelled variant="secondary" size="sm" id="stats-aggregates-copy" label={t("stats.copyAggregates")} target={aggregates}
              text={() => window.sidevoiceActions?.statsAggregatesText?.() ?? ""} />
          </div>
        </section>
        <section className="stats-section" aria-labelledby="stats-turns-title">
          <Heading level={3} size="md" id="stats-turns-title">{t("stats.turns")}</Heading>
          <Text size="sm" className="stats-note">{t("stats.turnsNote")}</Text>
          <ScrollArea className="stats-table-wrap" label={t("stats.turnsTable")}>
            <table className="stats-table">
              <thead><tr>
                <th scope="col"><Text as="span">{t("stats.column.turn")}</Text></th><th scope="col"><Text as="span">{t("stats.column.silence")}</Text></th><th scope="col"><Text as="span">{t("stats.column.recognition")}</Text></th>
                <th scope="col"><Text as="span">{t("stats.column.agent")}</Text></th><th scope="col"><Text as="span">{t("stats.column.dispatch")}</Text></th><th scope="col"><Text as="span">{t("stats.column.state")}</Text></th>
              </tr></thead>
              <tbody id="stats-rows" />
            </table>
          </ScrollArea>
          <Text size="sm" id="stats-empty" className="stats-note" />
        </section>
        <Text className="stats-limitations">{t("stats.limitations")}</Text>
      </DialogSurface>
    </dialog>
  );
}
