import { render } from "@testing-library/react";
import { expect, test } from "vitest";
import { AgentCaption, SentCaption } from "./StageCaptions";

/* The stage's captions as drawn (StageCaptions): the agent's reply card with its tail up to the creature, never read (the
 * transcript is the text for assistive tech); the person's sent card with the transcript's delivery mark. */

test("the agent's card pages and lights its words, carries its tail, and says when it leaves", () => {
  const view = render(<AgentCaption text="Done. The suite passes." spoken={5} />);
  const card = view.container.querySelector<HTMLElement>(".vcap.card.agent")!;
  expect(card).toHaveAttribute("aria-hidden", "true");
  expect(card.querySelector(".paged-text .lit-text")).not.toBeNull();
  const tail = card.querySelector("svg.balloon-tail")!;
  expect(tail).toHaveAttribute("data-tail", "card");
  expect(tail).toHaveAttribute("aria-hidden", "true");
  // Its ink and its fill: the fill reaches under the edge's line (y 12 of its 12-tall box) to open the card's edge there.
  expect(tail.querySelector(".tail-ink")!.getAttribute("d")).toMatch(/^M0 12C.* 28 12$/);
  expect(tail.querySelector(".tail-fill")!.getAttribute("d")).toMatch(/^M0 13\.5L0 12C.*L28 13\.5Z$/);
  expect(card).not.toHaveAttribute("data-leaving");
  view.rerender(<AgentCaption text="Done. The suite passes." spoken={5} leaving />);
  expect(card).toHaveAttribute("data-leaving");
  // Docked on the desktop card, no creature is over it: no tail.
  view.rerender(<AgentCaption text="Done. The suite passes." spoken={5} tail={false} />);
  expect(card.querySelector(".balloon-tail")).toBeNull();
});

test("what was sent shows its words and the delivery mark it has words for, and none for a status it does not know", () => {
  const view = render(<SentCaption text="Run the tests." delivery="read" />);
  const card = view.container.querySelector<HTMLElement>(".vcap.card.person.sent")!;
  expect(card.querySelector(".vcap-said")!.textContent).toBe("Run the tests.");
  expect(card.querySelector(".vcap-receipt")).toHaveAttribute("data-state", "read");
  expect(card.querySelector("svg.balloon-tail")).toBeNull();
  view.rerender(<SentCaption text="Run the tests." delivery="from-a-newer-core" />);
  expect(card.querySelector(".vcap-receipt")).toBeNull();
  view.rerender(<SentCaption text="Run the tests." delivery="not_sent" leaving />);
  expect(card.querySelector(".vcap-receipt")).toHaveAttribute("data-state", "not_sent");
  expect(card).toHaveAttribute("data-leaving");
});
