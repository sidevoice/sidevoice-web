import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { AgentCaption, SentCaption } from "./StageCaptions";

/* The stage's captions as drawn (StageCaptions): the agent's reply card, never read (the
 * transcript is the text for assistive tech); the person's sent card with the transcript's delivery mark. */

test("the agent's card pages and lights its words, and says when it leaves", () => {
  const view = render(<AgentCaption text="Done. The suite passes." spoken={5} />);
  const card = view.container.querySelector<HTMLElement>(".vcap.agent")!;
  expect(card).toHaveAttribute("aria-hidden", "true");
  expect(card.querySelector(".paged-text .lit-text")).not.toBeNull();
  expect(card).not.toHaveAttribute("data-leaving");
  view.rerender(<AgentCaption text="Done. The suite passes." spoken={5} leaving />);
  expect(card).toHaveAttribute("data-leaving");
});

test("what was sent shows its words and the delivery mark it has words for, and none for a status it does not know", () => {
  const view = render(<SentCaption text="Run the tests." delivery="read" />);
  const card = view.container.querySelector<HTMLElement>(".vcap.person.sent")!;
  expect(card.querySelector(".vcap-said")!.textContent).toBe("Run the tests.");
  expect(card.querySelector(".chat-receipt")).toHaveAttribute("data-state", "read");
  view.rerender(<SentCaption text="Run the tests." delivery="from-a-newer-core" />);
  expect(card.querySelector(".chat-receipt")).toBeNull();
  view.rerender(<SentCaption text="Run the tests." delivery="not_sent" leaving />);
  expect(card.querySelector(".chat-receipt")).toHaveAttribute("data-state", "not_sent");
  expect(card).toHaveAttribute("data-leaving");
});
