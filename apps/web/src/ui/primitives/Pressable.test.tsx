import { createRef } from "react";
import { expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Pressable } from "./Pressable";

/* Pressable: a real button that brings no look of its own, only the controls' states (`ui-state`). */

test("a button (never a submit by accident), named by its content, wearing the states and its caller's class", () => {
  const pressed = vi.fn();
  render(<form><Pressable className="stage-heading" onClick={pressed}>Claude · in this conversation</Pressable></form>);
  const button = screen.getByRole("button", { name: "Claude · in this conversation" });
  expect(button).toHaveAttribute("type", "button");
  expect(button).toHaveClass("ui-pressable", "ui-state", "stage-heading");
  fireEvent.click(button);
  expect(pressed).toHaveBeenCalledTimes(1);
});

test("named by aria-label where its content is a picture; disabled takes no press; the ref is the button", () => {
  const ref = createRef<HTMLButtonElement>();
  const pressed = vi.fn();
  render(<Pressable ref={ref} aria-label="Your account" disabled onClick={pressed}><img alt="" src="data:," /></Pressable>);
  const button = screen.getByRole("button", { name: "Your account" });
  expect(ref.current).toBe(button);
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(pressed).not.toHaveBeenCalled();
});

test("its content's shape, for the washes and the ring; none said, none drawn", () => {
  render(<><Pressable shape="circle" aria-label="Avatar" /><Pressable shape="rounded">Title</Pressable><Pressable>Plain</Pressable></>);
  expect(screen.getByRole("button", { name: "Avatar" })).toHaveAttribute("data-shape", "circle");
  expect(screen.getByRole("button", { name: "Title" })).toHaveAttribute("data-shape", "rounded");
  expect(screen.getByRole("button", { name: "Plain" })).not.toHaveAttribute("data-shape");
});

test("a radio drawn as a picture takes its role and state from its caller", () => {
  render(<div role="radiogroup" aria-label="Corner"><Pressable role="radio" aria-checked aria-label="Top right" /></div>);
  expect(screen.getByRole("radio", { name: "Top right" })).toBeChecked();
});
