import { afterEach, expect, test, vi } from "vitest";

/* The live story's and the playground's "Use my microphone" (journeys/simulated-voice.ts): opened through the host's own way into the
 * microphone (`voice.activate`, as the call's Join), read on the meter's 60 dB window, the turn opening on a voice and closing after a
 * pause, and let go of when closed, stopped, or asked again before it opened. */

const made: { release: ReturnType<typeof vi.fn>; open(): void; refuse(code: string): void; loud: number }[] = [];
let runs: "page" | "app" = "page";

vi.mock("../host", () => ({
  host: () => ({
    voice: {
      runs,
      activate: () => {
        if (runs === "app") return null;
        let open!: (stream: unknown) => void, refuse!: (error: unknown) => void;
        const stream = new Promise((resolve, reject) => { open = resolve; refuse = reject; });
        const entry = { release: vi.fn(), open: () => open({}), refuse: (code: string) => refuse(Object.assign(new Error(code), { code })), loud: 0 };
        made.push(entry);
        const context = {
          createMediaStreamSource: () => ({ connect: () => undefined }),
          createAnalyser: () => ({ fftSize: 0, getFloatTimeDomainData: (samples: Float32Array) => samples.fill(entry.loud) }),
        };
        return { context, resumed: Promise.resolve(), stream, release: entry.release };
      },
    },
  }),
}));

const { startVoice } = await import("./simulated-voice");

afterEach(() => { made.length = 0; runs = "page"; vi.useRealTimers(); });

test("the microphone's level drives it: a voice opens the turn, a pause closes it; stopping lets it go", async () => {
  vi.useFakeTimers();
  const turns: boolean[] = [];
  const voice = startVoice({ moment: "quiet", onLevel: () => undefined, onTurn: (open) => turns.push(open) });
  const asked = voice.microphone();
  made[0].open();
  await expect(asked).resolves.toBe("listening");
  // A voice at -10 dB: over the turn's threshold for a moment, the turn opens.
  made[0].loud = 0.3;
  vi.advanceTimersByTime(300);
  expect(voice.level()).toBeGreaterThan(0.8);
  expect(turns).toEqual([true]);
  // Silence: the level falls (more slowly than it rose) and, after a pause, the turn closes.
  made[0].loud = 0;
  vi.advanceTimersByTime(100);
  expect(voice.level()).toBeGreaterThan(0.1);
  vi.advanceTimersByTime(2_000);
  expect(voice.level()).toBeLessThan(0.05);
  expect(turns).toEqual([true, false]);
  // Muted: nothing heard, whatever the microphone says.
  made[0].loud = 0.3;
  voice.set("muted");
  vi.advanceTimersByTime(300);
  expect(voice.level()).toBe(0);
  voice.stop();
  expect(made[0].release).toHaveBeenCalledTimes(1);
});

test("asked again, closed or stopped before it opened: what it got is let go of, and it says closed", async () => {
  const voice = startVoice({ onLevel: () => undefined, onTurn: () => undefined });
  const first = voice.microphone();
  const second = voice.microphone();
  made[0].open();
  await expect(first).resolves.toBe("closed");
  expect(made[0].release).toHaveBeenCalled();
  voice.closeMicrophone();
  made[1].open();
  await expect(second).resolves.toBe("closed");
  expect(made[1].release).toHaveBeenCalled();
  const third = voice.microphone();
  voice.stop();
  made[2].open();
  await expect(third).resolves.toBe("closed");
  expect(made[2].release).toHaveBeenCalled();
});

test("a refusal that comes after it was asked again is closed too: the later ask answers", async () => {
  const voice = startVoice({ onLevel: () => undefined, onTurn: () => undefined });
  const first = voice.microphone();
  const second = voice.microphone();
  made[0].refuse("microphone-denied");
  await expect(first).resolves.toBe("closed");
  made[1].open();
  await expect(second).resolves.toBe("listening");
  voice.stop();
});

test("refused, it says so and lets go; where an app runs the voice, it says that", async () => {
  const voice = startVoice({ onLevel: () => undefined, onTurn: () => undefined });
  const asked = voice.microphone();
  made[0].refuse("microphone-denied");
  await expect(asked).resolves.toBe("denied");
  expect(made[0].release).toHaveBeenCalled();
  runs = "app";
  await expect(voice.microphone()).resolves.toBe("app");
  voice.stop();
});
