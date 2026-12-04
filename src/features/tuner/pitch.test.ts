import { expect, it } from "vitest";
import { detectPitch } from "./pitch";
import { frequency } from "./tunings";

const rate = 12000;
const buffer = new Float32Array(601);

it.each([23, 28, 40, 57, 64, 95])(
  "detects MIDI note %i with overtones",
  (note) => {
    const hz = frequency(note) * 2 ** (12 / 1200);
    const signal = Float32Array.from({ length: 2048 }, (_, i) => {
      const phase = (2 * Math.PI * hz * i) / rate;
      return 0.15 * Math.sin(phase) + 0.25 * Math.sin(2 * phase);
    });
    const actual = detectPitch(signal, rate, buffer);
    expect(actual).not.toBeNull();
    expect(Math.abs(1200 * Math.log2(actual! / hz))).toBeLessThan(16);
  },
);

it("ignores silence", () => {
  expect(detectPitch(new Float32Array(2048), rate, buffer)).toBeNull();
});
