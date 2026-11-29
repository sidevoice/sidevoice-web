import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { ReportPreview } from "./ReportPreview";
import { AppHost, desktopApp } from "../../journeys/catalogue-kit";
import { translator } from "../../i18n/translator";
import "./crash-reports.css";

/* "See what is sent" (Settings › Crash reports, web#630): the fields a crash report holds, in the order it holds them, as a key-value
 * list (error type and location, the message or its marker, the trace as code, modules by file name, the last WARN/ERROR lines
 * with times relative to the crash), a note on who sends what, and a closing note on what is never sent. The values are an example (the page cannot
 * know the system or a failure that has not happened), and the first line says so. The two things it does read are the app's
 * build (`host().identity.build`: the version, and "nightly 2026-11-19" on a nightly) and the app's install id
 * (`host().crashReports.installId()`). The page has one host, so each state of those is its own story, with an app stood in
 * for the page as the journeys' storyboard does. */

/** The catalogue's desktop app, with what this state of the preview changes about it. */
function App({ build, installId, children }: { build?: Record<string, unknown>; installId?: (() => Promise<{ installId: string | null }>) | null; children: ReactNode }) {
  return <AppHost members={desktopApp({ build, installId })}>{children}</AppHost>;
}

const meta = {
  title: "Product/Crash reports/ReportPreview",
  component: ReportPreview,
  decorators: [(Story) => <div style={{ maxWidth: 560 }}><Story /></div>],
  args: { mode: "auto" },
  argTypes: { mode: { control: "inline-radio", options: ["auto", "never"] } },
  parameters: { docs: { source: { type: "code" } } },
} satisfies Meta<typeof ReportPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A release build that keeps an install id: the id is shown as the app holds it. */
export const Default: Story = {
  render: (args) => <App><ReportPreview {...args} t={translator()} /></App>,
};

/** Under "Don't send" the app creates no id (and forgets the one it had): the row says so instead of showing one. */
export const NoInstallId: Story = {
  args: { mode: "never" },
  render: (args) => <App installId={async () => ({ installId: null })}><ReportPreview {...args} t={translator()} /></App>,
};

/** An app from before `installId()`: an example id, and a note that it is a random number replaced every year. */
export const AppWithoutInstallId: Story = {
  render: (args) => <App installId={null}><ReportPreview {...args} t={translator()} /></App>,
};

/** A nightly says so in the version, with its day; a build that names no version shows the product's name alone. */
export const NightlyBuild: Story = {
  render: (args) => <App build={{ channel: "nightly", version: "0.35.0", date: "2026-11-19T04:00:00Z" }}><ReportPreview {...args} t={translator()} /></App>,
};
