export function detectPitch(
  samples: Float32Array,
  sampleRate: number,
  differences: Float32Array,
) {
  const maxLag = Math.min(differences.length - 1, Math.ceil(sampleRate / 20));
  const minLag = Math.max(2, Math.floor(sampleRate / 2100));
  const length = samples.length - maxLag;
  if (length < maxLag) return null;

  let energy = 0;
  for (let i = 0; i < samples.length; i++) energy += samples[i] ** 2;
  if (energy / samples.length < 0.000016) return null;

  // YIN's cumulative mean normalization makes the first strong period
  // distinguishable from later repetitions of the same waveform.
  differences[0] = 1;
  let sum = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let distance = 0;
    for (let i = 0; i < length; i++) {
      const delta = samples[i] - samples[i + lag];
      distance += delta * delta;
    }
    sum += distance;
    differences[lag] = sum === 0 ? 1 : (distance * lag) / sum;
    const candidate = lag - 1;
    if (
      candidate < minLag ||
      differences[candidate] >= 0.16 ||
      differences[candidate] >= differences[candidate - 1] ||
      differences[candidate] > differences[lag]
    )
      continue;

    const left = differences[candidate - 1];
    const center = differences[candidate];
    const right = differences[lag];
    const correction = (left - right) / (2 * (left + right - 2 * center));
    return sampleRate / (candidate + correction);
  }
  return null;
}
