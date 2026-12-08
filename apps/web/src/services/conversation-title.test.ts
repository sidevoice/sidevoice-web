import { expect, test } from "vitest";
import { MAX_CONVERSATION_TITLE, conversationTitleProblem, normalizeConversationTitle } from "./conversation-title.js";

test("a title is trimmed and its whitespace collapsed, as the room keeps it", () => {
  expect(normalizeConversationTitle("  Fix   the\tlogin\nbug ")).toBe("Fix the login bug");
  expect(normalizeConversationTitle("a b　c")).toBe("a b c");
  expect(normalizeConversationTitle(null)).toBe("");
});

test("a title is checked as the room checks it: something in it, 80 characters at most, no control or hidden character", () => {
  expect(MAX_CONVERSATION_TITLE).toBe(80);
  expect(conversationTitleProblem("Fix the login bug")).toBeNull();
  expect(conversationTitleProblem("")).toBe("empty");
  expect(conversationTitleProblem(" \t\n ")).toBe("empty");
  expect(conversationTitleProblem("a".repeat(80))).toBeNull();
  expect(conversationTitleProblem("a".repeat(81))).toBe("tooLong");
  // Counted in characters, as the room counts them: an emoji is one, though it takes two UTF-16 units.
  expect(conversationTitleProblem("😀".repeat(80))).toBeNull();
  expect(conversationTitleProblem("😀".repeat(81))).toBe("tooLong");
  // Inner whitespace collapses first, so it never makes a title too long.
  expect(conversationTitleProblem("a" + " ".repeat(200) + "b")).toBeNull();
  expect(conversationTitleProblem("bell\u0007")).toBe("invalid");
  expect(conversationTitleProblem("nul\u0000")).toBe("invalid");
  // Hidden format characters draw nothing or reorder the text around them: refused, like a control character.
  for (const hidden of ["\u200B", "\u2060", "\u2064", "\uFEFF", "\u202A", "\u202E", "\u2066", "\u2069", "\u206F",
    // The soft hyphen, the Mongolian vowel separator, the interlinear annotation marks, the Hangul filler and the tag block
    // (which can carry invisible ASCII): as hidden as the rest.
    "\u00AD", "\u180E", "\uFFF9", "\uFFFA", "\uFFFB", "\u3164", "\u{E0000}", "\u{E0041}", "\u{E007F}"]) {
    expect(conversationTitleProblem(`a${hidden}b`), JSON.stringify(hidden)).toBe("invalid");
  }
  // The joiners and the directional marks stay: Persian, Indic scripts and emoji sequences need them.
  expect(conversationTitleProblem("می\u200Cخواهم")).toBeNull();
  expect(conversationTitleProblem("👩\u200D💻 on call")).toBeNull();
  expect(conversationTitleProblem("abc\u200Ex")).toBeNull();
  // The edges of those ranges are not hidden: a tag-block neighbour, the character after the filler, an ordinary hyphen.
  expect(conversationTitleProblem("a\u{E0080}b")).toBeNull();
  expect(conversationTitleProblem("a\u3165b")).toBeNull();
  expect(conversationTitleProblem("well-known")).toBeNull();
  // A title of only joiners shows nothing.
  expect(conversationTitleProblem("\u200D\u200C")).toBe("invalid");
});
