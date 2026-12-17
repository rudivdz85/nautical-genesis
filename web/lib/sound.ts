export type Note = { time: number; step: number };

export const NOTE_SECONDS = 0.1;

const FRAME = 0.05;
const FRAMES_PER_NOTE = 2;

/** Turn the engine's pitch contour into staff notes: one per 0.1 s of voice, two semitones per step, within four steps of centre. */
export function toNotes(contour: (number | null)[]): Note[] {
  const notes: Note[] = [];
  for (let i = 0; i < contour.length; i += FRAMES_PER_NOTE) {
    const voiced = contour.slice(i, i + FRAMES_PER_NOTE).filter((n) => n !== null).sort((a, b) => a - b);
    if (!voiced.length) continue;
    const step = Math.round(voiced[Math.floor(voiced.length / 2)] / 2);
    notes.push({ time: i * FRAME, step: Math.max(-4, Math.min(4, step)) || 0 });
  }
  return notes;
}

/** Decode a stream of 16-bit PCM. Network chunks can end halfway through a sample, so the odd byte is carried over. */
export function pcmDecoder(): (bytes: Uint8Array) => Float32Array<ArrayBuffer> {
  let rest = new Uint8Array(0);
  return (bytes) => {
    const all = new Uint8Array(rest.length + bytes.length);
    all.set(rest);
    all.set(bytes, rest.length);
    const count = all.length >> 1;
    const view = new DataView(all.buffer);
    rest = all.slice(count * 2);
    return Float32Array.from({ length: count }, (_, i) => view.getInt16(i * 2, true) / 32768);
  };
}

/** Lay notes out in rows of `perRow` columns. `total` is the take's length in columns; there is always at least one row. */
export function toRows(notes: Note[], perRow: number, total: number): { column: number; step: number }[][] {
  const rows = Array.from({ length: Math.max(1, Math.ceil(total / perRow)) }, () => [] as { column: number; step: number }[]);
  for (const note of notes) {
    const index = Math.round(note.time / NOTE_SECONDS);
    rows[Math.min(Math.floor(index / perRow), rows.length - 1)].push({ column: index % perRow, step: note.step });
  }
  return rows;
}
