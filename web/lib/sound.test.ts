import { expect, test } from "vitest";
import { DEFAULTS, matches, needsAudio, type Take } from "./api";
import { pcmDecoder, toNotes, toRows } from "./sound";

test("notes skip silence, stay on the staff and keep their time", () => {
  expect(toNotes([0, 0, null, null, 4, 4, 30, 30])).toEqual([
    { time: 0, step: 0 }, { time: expect.closeTo(0.2), step: 2 }, { time: expect.closeTo(0.3), step: 4 },
  ]);
  expect(toNotes([])).toEqual([]);
});

test("samples split across chunks are put back together", () => {
  const bytes = new Uint8Array(new Int16Array([16384, -16384, 8192]).buffer);
  const decode = pcmDecoder();
  const parts = [bytes.slice(0, 1), bytes.slice(1, 5), bytes.slice(5)].map(decode);
  expect(parts.flatMap((p) => [...p])).toEqual([0.5, -0.5, 0.25]);
});

test("a passage needs audio when its words, voice or settings change", () => {
  const passage = { id: "a", text: "Hello.", voice_id: "maren", settings: DEFAULTS };
  const take = { text: "Hello.", voice_id: "maren", settings: { ...DEFAULTS } } as Take;
  expect(needsAudio(passage, take)).toBe(false);
  expect(needsAudio(passage, null)).toBe(true);
  expect(needsAudio({ ...passage, text: "Hi." }, take)).toBe(true);
  expect(needsAudio({ ...passage, voice_id: "corvin" }, take)).toBe(true);
  expect(needsAudio({ ...passage, settings: { ...DEFAULTS, speed: 1.2 } }, take)).toBe(true);
  expect(needsAudio({ ...passage, text: "  " }, null)).toBe(false);
});

test("search matches the start of words, so man does not find woman", () => {
  expect(matches("Edmund. British English, man.", "british man")).toBe(true);
  expect(matches("Harriet. British English, woman.", "british man")).toBe(false);
  expect(matches("Maren", " mar ")).toBe(true);
  expect(matches("Maren", "")).toBe(true);
});

test("long takes wrap onto more staffs, and an empty passage still shows one", () => {
  const notes = [0, 0.2, 0.3, 0.7].map((time) => ({ time, step: 1 }));
  expect(toRows(notes, 3, 8).map((row) => row.map((n) => n.column))).toEqual([[0, 2], [0], [1]]);
  expect(toRows([], 60, 0)).toEqual([[]]);
});
