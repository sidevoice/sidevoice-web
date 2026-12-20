/* The downloads of this device's voice models, one at a time. The engine installs what it is asked, and the room follows
 * one install (`voiceInstall`): a second one started while another runs would cut it short. The first-run setup's
 * Recommended mode asks for three models at once (the end of turn, transcription, the voice), so they wait here for their
 * turn, and the queue is a fact the page reads (`voiceQueue`): a model that waits is shown as waiting, never as "not
 * downloaded yet" with a Download button that would start a second download of what is already on its way.
 *
 * What the queue publishes is what is not running: the downloads waiting their turn, and the ones that failed, which stay
 * (with why) until they are asked for again, since `voiceInstall` only ever says of the last one. The one running is
 * `voiceInstall`'s. The runtime that owns the engine says what a model is, and how it is installed (`InstallQueueHost`). */

export type InstallTask = "stt" | "tts" | "end-of-turn";

export interface QueuedInstall {
  task: InstallTask;
  model: string;
  state: "waiting" | "failed";
  /** Why a failed one failed, in words, and what was raw about it (for its Details); empty while it waits. */
  error: string;
  details: string;
}

export type InstallOutcome = { result: "done" | "cancelled" } | { result: "failed"; error: string; details: string };

export interface InstallQueueHost {
  /** The model `task` is installed with now, as the settings name it; null when there is none to install. Asked as a download
   *  is asked for and again as its turn comes: what was chosen meanwhile is what is installed. */
  model(task: InstallTask): string | null;
  /** Installs `model` for `task`, telling the page how far it is (`voiceInstall`). `waiting` is the queue as it stands
   *  with this one out of it: it is published together with the install's start, so nothing shows in between. Resolves how
   *  it ended and never rejects. */
  run(job: { task: InstallTask; model: string; signal: AbortSignal; waiting: QueuedInstall[] }): Promise<InstallOutcome>;
  /** The queue as it stands: what waits and what failed. */
  publish(queue: QueuedInstall[]): void;
}

export interface InstallQueue {
  /** Asks for these downloads, in this order, after what is already queued. A model already running, or waiting for the
   *  same model, is left as it is: asking again never starts a second download of it. A failed one is asked again (its
   *  failure is cleared). Resolves once the queue has run dry. */
  add(tasks: InstallTask[]): Promise<void>;
  /** Cancels the download running now (nothing of it is kept); the next one goes on. */
  cancel(): void;
}

export function createInstallQueue(host: InstallQueueHost): InstallQueue {
  let entries: QueuedInstall[] = [];
  let running: { task: InstallTask; model: string; abort: AbortController; cancelled: boolean } | null = null;
  let draining = false;
  let drained: Promise<void> = Promise.resolve();

  async function drain() {
    try {
      for (;;) {
        const next = entries.find((entry) => entry.state === "waiting");
        if (!next) return;
        entries = entries.filter((entry) => entry !== next);
        // Asked again as its turn comes: a model is downloaded only if it is still the one asked for. Another chosen
        // meanwhile (browsed in Settings, say) is never fetched unasked, and a slot that no longer names a model of this
        // device (a provider's) has nothing to download.
        const model = next.model;
        if (host.model(next.task) !== model) { host.publish(entries); continue; }
        const abort = new AbortController();
        running = { task: next.task, model, abort, cancelled: false };
        let outcome: InstallOutcome;
        try { outcome = await host.run({ task: next.task, model, signal: abort.signal, waiting: entries }); }
        // `run` never rejects (it says how it ended); one that does is a failure, not a queue that stops.
        catch (error) { outcome = { result: "failed", error: "", details: error instanceof Error ? error.message : String(error) }; }
        finally { running = null; }
        if (outcome.result === "failed") entries = [...entries, { task: next.task, model, state: "failed", error: outcome.error, details: outcome.details }];
        host.publish(entries);
      }
    } finally {
      // Set before anything can ask again: a download asked for as the queue runs dry starts a new run.
      draining = false;
    }
  }

  return {
    add(tasks) {
      for (const task of tasks) {
        const model = host.model(task);
        if (!model) continue;
        if (running && !running.cancelled && running.task === task) {
          // On its way already: nothing to start. Another model for the same slot replaces it (what was chosen last is what
          // is downloaded, as before the queue): the one running is cancelled, and this one goes on once it has ended.
          if (running.model === model) continue;
          running.cancelled = true; running.abort.abort();
        }
        if (entries.some((entry) => entry.task === task && entry.model === model && entry.state === "waiting")) continue;
        entries = [...entries.filter((entry) => entry.task !== task), { task, model, state: "waiting", error: "", details: "" }];
      }
      host.publish(entries);
      if (!draining) { draining = true; drained = drain(); }
      return drained;
    },
    cancel() { if (running) { running.cancelled = true; running.abort.abort(); } },
  };
}
