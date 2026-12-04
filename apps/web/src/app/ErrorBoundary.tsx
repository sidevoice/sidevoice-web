import { Component, type ErrorInfo, type PropsWithChildren } from "react";
import { Alert, Button } from "@sidevoice/ui/primitives";
import { RefreshIcon } from "@sidevoice/ui/icons";
import { translator } from "../i18n/translator";

/* React unmounts the whole root when a render throws, and a blank room is the worst thing that can
 * happen to someone who is driving: the call is still up, but nothing on screen says so. The boundary
 * keeps the failure inside one panel, says so out loud (an Alert, live), and reports it to the room. What it threw is no
 * sentence for people: it is behind Details. */

interface BoundaryState {
  message: string;
}

export class ErrorBoundary extends Component<PropsWithChildren<{ area: string }>, BoundaryState> {
  state: BoundaryState = { message: "" };

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    window.sidevoiceReportError?.({
      kind: `render:${this.props.area}`,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack ?? "" : "",
      component: info.componentStack ?? "",
    });
  }

  render() {
    if (!this.state.message) return this.props.children;
    const t = translator();
    // Reload is the panel's only way back: put away by its ×, the alert leaves it, never a blank panel.
    const reload = <Button variant="secondary" size="sm" onClick={() => location.reload()}><RefreshIcon />{t("app.reload")}</Button>;
    return <Alert tone="danger" live className="panel-error" title={t("app.panelFailed")} details={this.state.message} action={reload} remains={reload} />;
  }
}
