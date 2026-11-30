import { LogCursorExpired, type LogBatch, type LogCursor, type LogSource } from "./log-sources";
import { sortByTime, stampOf, type LogEvent, type LogPiece } from "./log-model";

/* One `LogSource` over several pieces' sources: a place's stream is its pieces' lines merged by time, each line tagged with its
 * piece (the readers already tag them). The merged cursor holds each piece's own (`null` for a piece that could not be read), and
 * a piece that fails does not take the others with it: it is reported in `failed` of the batches, and what the others write
 * goes on. Only when no piece can be read does the tail reject. */

export interface MergedPart { piece: LogPiece; source: LogSource }

/** How long a piece's broken follow waits before it follows again from its cursor: each wait is one more try (the viewer's schedule). */
const RESUME_AFTER_MS = [1000, 3000, 9000];

const encode = (cursors: Record<string, string | null>): LogCursor => JSON.stringify(cursors);
function decode(cursor: LogCursor): Record<string, string | null> {
  try { const value = JSON.parse(cursor) as unknown; return value && typeof value === "object" ? value as Record<string, string | null> : {}; } catch { return {}; }
}

export function mergedLogSource(parts: readonly MergedPart[]): LogSource {
  // The time of the last line each piece wrote: a line with none of its own is ordered after the line before it in its piece.
  const carried: Record<string, number> = {};
  const stamp = (piece: LogPiece, lines: LogEvent[]): LogEvent[] => lines.map((line) => {
    const at = stampOf(line.text) ?? carried[piece] ?? Number.NEGATIVE_INFINITY;
    carried[piece] = at;
    return { ...line, id: `${piece}:${line.id}`, at };
  });

  return {
    async tail({ limit }, signal) {
      const results = await Promise.allSettled(parts.map((part) => part.source.tail({ limit }, signal)));
      if (signal.aborted) throw new DOMException("aborted", "AbortError");
      if (results.every((result) => result.status === "rejected")) throw (results[0] as PromiseRejectedResult).reason;
      const cursors: Record<string, string | null> = {};
      const failed: LogPiece[] = [];
      const lines: LogEvent[] = [];
      results.forEach((result, index) => {
        const { piece } = parts[index];
        if (result.status === "rejected") { cursors[piece] = null; failed.push(piece); return; }
        cursors[piece] = result.value.cursor;
        lines.push(...stamp(piece, result.value.lines));
      });
      return { lines: sortByTime(lines).slice(-limit), cursor: encode(cursors), failed };
    },
    follow({ sinceCursor }, onLines) {
      const cursors = decode(sinceCursor);
      const failed = new Set<LogPiece>(parts.filter((part) => typeof cursors[part.piece] !== "string").map((part) => part.piece));
      const stops = new Map<LogPiece, () => void>();
      const timers = new Set<ReturnType<typeof setTimeout>>();
      let over = false;
      const say = (lines: LogEvent[]) => onLines({ lines, cursor: encode(cursors), failed: parts.filter((part) => failed.has(part.piece)).map((part) => part.piece) });
      const give = (piece: LogPiece) => { if (!failed.has(piece)) { failed.add(piece); stops.delete(piece); say([]); } };
      const start = ({ piece, source }: MergedPart, tries: number) => {
        const cursor = cursors[piece];
        if (typeof cursor !== "string" || !source.follow) return;
        stops.set(piece, source.follow({ sinceCursor: cursor }, (batch) => {
          if (over) return;
          tries = 0;
          cursors[piece] = batch.cursor;
          say(stamp(piece, batch.lines));
        }, (error) => {
          stops.delete(piece);
          if (over) return;
          // A cursor the piece no longer holds cannot be taken up again without reading it anew: that is the viewer's retry.
          if (error instanceof LogCursorExpired || tries >= RESUME_AFTER_MS.length) return give(piece);
          const timer = setTimeout(() => { timers.delete(timer); if (!over) start({ piece, source }, tries); }, RESUME_AFTER_MS[tries++]);
          timers.add(timer);
        }));
      };
      parts.forEach((part) => start(part, 0));
      return () => { over = true; for (const stop of stops.values()) stop(); for (const timer of timers) clearTimeout(timer); };
    },
  };
}
