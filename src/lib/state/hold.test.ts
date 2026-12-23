import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createHold, HOLD_MS } from "./hold";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup() {
  const calls = { onHolding: vi.fn(), onFull: vi.fn() };
  return { ...calls, hold: createHold({ ms: HOLD_MS, ...calls }) };
}

test("acts once, and only when it is full", () => {
  const { hold, onFull, onHolding } = setup();
  hold.press();
  vi.advanceTimersByTime(HOLD_MS - 1);
  expect(onFull).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(onFull).toHaveBeenCalledTimes(1);
  expect(hold.release()).toBe(false);
  vi.advanceTimersByTime(HOLD_MS * 2);
  expect(onFull).toHaveBeenCalledTimes(1);
  expect(onHolding.mock.calls).toEqual([[true], [false]]);
});

test("letting go halfway does nothing", () => {
  const { hold, onFull } = setup();
  hold.press();
  vi.advanceTimersByTime(HOLD_MS - 100);
  expect(hold.release()).toBe(false);
  vi.advanceTimersByTime(HOLD_MS);
  expect(onFull).not.toHaveBeenCalled();
});

test("a click or a tap is told apart, so the button can ask", () => {
  const { hold, onFull } = setup();
  hold.press();
  vi.advanceTimersByTime(80);
  expect(hold.release()).toBe(true);
  vi.advanceTimersByTime(HOLD_MS);
  expect(onFull).not.toHaveBeenCalled();
});

test("leaving the button is not a tap, and the next press starts from zero", () => {
  const { hold, onFull } = setup();
  hold.press();
  vi.advanceTimersByTime(100);
  hold.cancel();
  expect(hold.release()).toBe(false);
  hold.press();
  vi.advanceTimersByTime(HOLD_MS - 50);
  expect(onFull).not.toHaveBeenCalled();
});

test("a key that repeats does not start again", () => {
  const { hold, onFull, onHolding } = setup();
  hold.press();
  vi.advanceTimersByTime(HOLD_MS / 2);
  hold.press();
  vi.advanceTimersByTime(HOLD_MS / 2);
  expect(onFull).toHaveBeenCalledTimes(1);
  expect(onHolding).toHaveBeenCalledTimes(2);
});
