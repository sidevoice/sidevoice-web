import { expect, test } from "vitest";
import { createInstallQueue, type InstallOutcome, type InstallTask, type QueuedInstall } from "./voice-install-queue";

/* The downloads of this device's voice models, one at a time: what waits is published for the page to read, and nothing
 * on its way is started a second time. The runtime says what a model is and how it installs; here that is a promise the
 * test settles. */

function harness(models: Partial<Record<InstallTask, string | null>>) {
  const published: QueuedInstall[][] = [];
  const started: { task: InstallTask; model: string; waiting: string[] }[] = [];
  const settle = new Map<InstallTask, (outcome: InstallOutcome) => void>();
  let running = 0;
  let most = 0;
  const queue = createInstallQueue({
    model: (task) => models[task] ?? null,
    publish: (entries) => published.push(entries.map((entry) => ({ ...entry }))),
    run: ({ task, model, signal, waiting }) => new Promise<InstallOutcome>((resolve) => {
      // As the runtime does: the queue without this one is published as its install starts.
      published.push(waiting.map((entry) => ({ ...entry })));
      running += 1; most = Math.max(most, running);
      started.push({ task, model, waiting: waiting.map((entry) => `${entry.task}:${entry.state}`) });
      const end = (outcome: InstallOutcome) => { running -= 1; settle.delete(task); resolve(outcome); };
      settle.set(task, end);
      signal.addEventListener("abort", () => end({ result: "cancelled" }));
    }),
  });
  const finish = async (task: InstallTask, outcome: InstallOutcome = { result: "done" }) => { settle.get(task)!(outcome); await Promise.resolve(); await Promise.resolve(); };
  return { queue, started, published, finish, most: () => most, last: () => published.at(-1)!.map((entry) => `${entry.task}:${entry.state}`) };
}

const MODELS = { "end-of-turn": "smart-turn-v3.2", stt: "whisper-base", tts: "kokoro-82m-v1.0" } as const;

test("three downloads asked at once run one after the other, and what waits is published, never two running together", async () => {
  const h = harness(MODELS);
  const drained = h.queue.add(["end-of-turn", "stt", "tts"]);
  // The first is under way, the others published as waiting along with its start: the page never sees one as neither.
  expect(h.started).toEqual([{ task: "end-of-turn", model: "smart-turn-v3.2", waiting: ["stt:waiting", "tts:waiting"] }]);
  await h.finish("end-of-turn");
  expect(h.started.map((job) => job.task)).toEqual(["end-of-turn", "stt"]);
  expect(h.started[1].waiting).toEqual(["tts:waiting"]);
  await h.finish("stt");
  await h.finish("tts");
  await drained;
  expect(h.started.map((job) => job.task)).toEqual(["end-of-turn", "stt", "tts"]);
  expect(h.most()).toBe(1);
  expect(h.last()).toEqual([]);
});

test("asking again for a model that runs or waits does nothing: no second download of it", async () => {
  const h = harness(MODELS);
  const drained = h.queue.add(["stt", "tts"]);
  void h.queue.add(["stt"]);
  void h.queue.add(["tts"]);
  void h.queue.add(["stt", "tts"]);
  expect(h.started.map((job) => job.task)).toEqual(["stt"]);
  expect(h.last()).toEqual(["tts:waiting"]);
  await h.finish("stt");
  await h.finish("tts");
  await drained;
  expect(h.started.map((job) => job.task)).toEqual(["stt", "tts"]);
  expect(h.most()).toBe(1);
});

test("a download that fails stays in the queue with why while the rest go on, and asking for it again retries it", async () => {
  const h = harness(MODELS);
  const drained = h.queue.add(["stt", "tts"]);
  await h.finish("stt", { result: "failed", error: "The model could not be downloaded.", details: "net" });
  // The next one went on; the failed one is kept, with its words, for whatever shows it.
  expect(h.started.map((job) => job.task)).toEqual(["stt", "tts"]);
  await h.finish("tts");
  await drained;
  expect(h.published.at(-1)).toEqual([{ task: "stt", model: "whisper-base", state: "failed", error: "The model could not be downloaded.", details: "net" }]);
  const again = h.queue.add(["stt"]);
  expect(h.started.map((job) => job.task)).toEqual(["stt", "tts", "stt"]);
  expect(h.last()).toEqual([]);
  await h.finish("stt");
  await again;
  expect(h.last()).toEqual([]);
});

test("cancelling the one running cancels only it: nothing of it is kept, and the next goes on", async () => {
  const h = harness(MODELS);
  const drained = h.queue.add(["stt", "tts"]);
  h.queue.cancel();
  await Promise.resolve(); await Promise.resolve();
  expect(h.started.map((job) => job.task)).toEqual(["stt", "tts"]);
  expect(h.last()).toEqual([]);
  await h.finish("tts");
  await drained;
});

test("a model asked for again as soon as its download is cancelled is downloaded again once the cancelled one has ended, not ignored", async () => {
  const h = harness(MODELS);
  const drained = h.queue.add(["stt"]);
  h.queue.cancel();
  // Before the cancelled one has even ended: it is not "on its way" any more.
  void h.queue.add(["stt"]);
  expect(h.last()).toEqual(["stt:waiting"]);
  await Promise.resolve(); await Promise.resolve();
  expect(h.started.map((job) => job.task)).toEqual(["stt", "stt"]);
  expect(h.last()).toEqual([]);
  await h.finish("stt");
  await drained;
});

test("when its turn comes a model that is no longer the slot's is dropped, never swapped for another: what was chosen meanwhile is not downloaded unasked", async () => {
  const models: Partial<Record<InstallTask, string | null>> = { ...MODELS };
  const h = harness(models);
  const drained = h.queue.add(["end-of-turn", "stt", "tts"]);
  // Another model for the voice chosen while the first downloads (looked at in Settings), and none for transcription (a
  // provider's): neither has anything asked for, so nothing is downloaded for them.
  models.stt = null;
  models.tts = "piper-es";
  await h.finish("end-of-turn");
  await drained;
  expect(h.started.map((job) => `${job.task}:${job.model}`)).toEqual(["end-of-turn:smart-turn-v3.2"]);
  expect(h.last()).toEqual([]);
});

test("another model asked for a slot replaces the one downloading for it, and the rest of the queue goes on after", async () => {
  const models: Partial<Record<InstallTask, string | null>> = { ...MODELS };
  const h = harness(models);
  const drained = h.queue.add(["stt", "tts"]);
  models.stt = "whisper-small";
  void h.queue.add(["stt"]);
  await Promise.resolve(); await Promise.resolve();
  // The first was cancelled (nothing of it kept), then the queue went on in its order: the voice, the new transcriber.
  expect(h.started.map((job) => `${job.task}:${job.model}`)).toEqual(["stt:whisper-base", "tts:kokoro-82m-v1.0"]);
  await h.finish("tts");
  await h.finish("stt");
  await drained;
  expect(h.started.map((job) => `${job.task}:${job.model}`)).toEqual(["stt:whisper-base", "tts:kokoro-82m-v1.0", "stt:whisper-small"]);
  expect(h.most()).toBe(1);
});

test("a run that throws is a failed download, not a queue that stops", async () => {
  const published: QueuedInstall[][] = [];
  const queue = createInstallQueue({ model: (task) => (task === "stt" ? "whisper-base" : "kokoro-82m-v1.0"), publish: (entries) => published.push(entries.map((entry) => ({ ...entry }))),
    run: ({ task }) => (task === "stt" ? Promise.reject(new Error("boom")) : Promise.resolve({ result: "done" as const })) });
  await queue.add(["stt", "tts"]);
  expect(published.at(-1)).toEqual([{ task: "stt", model: "whisper-base", state: "failed", error: "", details: "boom" }]);
  // And it can be asked for again: nothing is left marked as running.
  await queue.add(["stt"]);
  expect(published.at(-1)!.map((entry) => entry.state)).toEqual(["failed"]);
});

test("asked once it has run dry, the queue runs again", async () => {
  const h = harness(MODELS);
  const first = h.queue.add(["stt"]);
  await h.finish("stt");
  await first;
  const second = h.queue.add(["tts"]);
  expect(h.started.map((job) => job.task)).toEqual(["stt", "tts"]);
  await h.finish("tts");
  await second;
  // Nothing to install at all is an answer too: it ends at once and leaves the queue as it was.
  await expect(createInstallQueue({ model: () => null, publish: () => {}, run: () => Promise.reject(new Error("never")) }).add(["stt", "tts"])).resolves.toBeUndefined();
});
