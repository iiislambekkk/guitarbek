import {
  advance,
  beatSeconds,
  clickLevel,
  firstClick,
  measuresFor,
  sameMeter,
  subdivisionPhase,
  tempoUnits,
  type Config,
  type Cursor,
} from "./metronome-model";

export interface MetronomeAudio {
  start(config: Config): Promise<boolean>;
  configure(config: Config): void;
  preview(config: Config): Promise<void>;
  stop(): void;
  dispose(): void;
}

function clickSound(
  context: AudioContext,
  sound: Config["sound"],
  tone: number,
) {
  const rate = context.sampleRate;
  const length = Math.ceil(rate * 0.045);
  const buffer = context.createBuffer(1, length, rate);
  const samples = buffer.getChannelData(0);
  const pitch = [890, 1080, 1450][tone];
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const sin = (hz: number) => Math.sin(2 * Math.PI * hz * t);
    const noise = Math.random() * 2 - 1;
    let value: number;
    switch (sound) {
      case "Woodblock":
        value =
          (sin(pitch * 0.82) + sin(pitch * 1.72) * 0.35) * Math.exp(-t * 125);
        break;
      case "Rimshot":
        value = (noise * 0.75 + sin(pitch * 1.9) * 0.25) * Math.exp(-t * 190);
        break;
      case "Mechanical":
        value =
          (noise * 0.5 + sin(pitch * 0.5) * 0.5 + sin(pitch * 2.2) * 0.25) *
          Math.exp(-t * 215);
        break;
      case "Digital beep":
        value = sin(pitch * 1.25) * Math.exp(-t * 53);
        break;
      default:
        value = (sin(pitch) + 0.23 * sin(pitch * 3)) * Math.exp(-t * 105);
    }
    samples[i] = value * Math.min(1, t / 0.0008) * (1 - i / length) * 0.58;
  }
  return buffer;
}

export function createMetronomeAudio(
  onBeat: (beat: Cursor) => void,
  onInterrupt: () => void,
): MetronomeAudio {
  let context: AudioContext | undefined;
  let timer = 0;
  let frame = 0;
  let generation = 0;
  let playing = false;
  let requested: Config;
  let measures: ReturnType<typeof measuresFor> = [];
  let pendingMeters = measures;
  let nextTime = 0;
  let lastTime = 0;
  const nodes = new Map<
    AudioBufferSourceNode,
    { gain: GainNode; time: number }
  >();
  const buffers = new Map<string, AudioBuffer>();
  const visual: { time: number; cursor: Cursor }[] = [];
  let output: DynamicsCompressorNode | undefined;
  let master: GainNode | undefined;

  function stop() {
    generation++;
    playing = false;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    visual.length = 0;
    for (const [source, { gain, time }] of nodes) {
      const now = context!.currentTime;
      gain.gain.cancelScheduledValues(now);
      if (time > now) gain.gain.setValueAtTime(0, now);
      else gain.gain.setTargetAtTime(0, now, 0.001);
      source.stop(time > now ? now : now + 0.005);
    }
    nodes.clear();
  }

  function open() {
    if (!context) {
      context = new AudioContext({ latencyHint: "interactive" });
      output = context.createDynamicsCompressor();
      output.threshold.value = -6;
      output.ratio.value = 12;
      master = context.createGain();
      master.connect(output);
      output.connect(context.destination);
      context.onstatechange = () => {
        if (playing && context?.state !== "running") {
          stop();
          onInterrupt();
        }
      };
    }
    return context;
  }

  function play(
    config: Config,
    tone: number,
    level: number,
    time: number,
    spacing = 0.045,
  ) {
    if (!level) return;
    const audio = context!;
    const id = config.sound + tone;
    let buffer = buffers.get(id);
    if (!buffer) {
      buffer = clickSound(audio, config.sound, tone);
      buffers.set(id, buffer);
    }
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    const duration = Math.min(buffer.duration, spacing);
    gain.gain.setValueAtTime(level, time);
    gain.gain.setValueAtTime(level, time + duration * 0.7);
    gain.gain.linearRampToValueAtTime(0, time + duration);
    source.buffer = buffer;
    source.connect(gain).connect(master!);
    nodes.set(source, { gain, time });
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      nodes.delete(source);
    };
    source.start(time, 0, duration);
  }

  function configure(config: Config) {
    if (playing && context) {
      const previousRate = requested.bpm * tempoUnits[requested.reference];
      const rate = config.bpm * tempoUnits[config.reference];
      if (previousRate !== rate) {
        // Keep committed clicks and retime only the unscheduled part of the interval.
        const pivot = Math.max(lastTime, context.currentTime);
        nextTime =
          pivot + (Math.max(0, nextTime - pivot) * previousRate) / rate;
      }
      master!.gain.setTargetAtTime(
        config.volume.master / 100,
        context.currentTime,
        0.008,
      );
      pendingMeters = measuresFor(config);
      if (sameMeter(measures, pendingMeters)) measures = pendingMeters;
    }
    requested = config;
  }

  return {
    async start(config) {
      stop();
      requested = config;
      const request = generation;
      const audio = open();
      await audio.resume();
      if (request !== generation) return false;
      if (audio.state !== "running")
        throw new Error("Audio context is suspended.");
      playing = true;
      measures = pendingMeters = measuresFor(requested);
      master!.gain.setValueAtTime(
        requested.volume.master / 100,
        audio.currentTime,
      );
      lastTime = nextTime = audio.currentTime + 0.035;
      let cursor = firstClick;
      let subdivisions = requested.subdivisions;
      let swing = requested.swing;

      function schedule() {
        const now = audio.currentTime;
        if (nextTime < now) nextTime = now + 0.008;
        while (nextTime < now + 0.085) {
          if (!cursor.part) {
            subdivisions = requested.subdivisions;
            swing = requested.swing;
            if (!cursor.beat && measures !== pendingMeters) {
              measures = pendingMeters;
              cursor = firstClick;
            }
          }
          const current = measures[cursor.measureIndex];
          const accent = current.accents[cursor.beat];
          if (!cursor.part) visual.push({ time: nextTime, cursor });
          const phase = subdivisionPhase(cursor.part, subdivisions, swing);
          const end = subdivisionPhase(cursor.part + 1, subdivisions, swing);
          const spacing =
            beatSeconds(requested.bpm, requested.reference, current.unit) *
            (end - phase);
          play(
            requested,
            cursor.part ? 0 : accent - 1,
            clickLevel(requested, current, cursor, 100),
            nextTime,
            spacing,
          );
          lastTime = nextTime;
          nextTime += spacing;
          cursor = advance(cursor, measures, subdivisions);
        }
        timer = window.setTimeout(schedule, 18);
      }

      function animate() {
        let latest;
        const outputTime = audio.getOutputTimestamp?.().contextTime;
        const audibleTime =
          outputTime || audio.currentTime - (audio.baseLatency ?? 0);
        while (visual[0]?.time <= audibleTime) latest = visual.shift();
        if (latest) onBeat(latest.cursor);
        frame = requestAnimationFrame(animate);
      }
      schedule();
      frame = requestAnimationFrame(animate);
      return true;
    },
    configure,
    async preview(config) {
      if (!playing) stop();
      const audio = open();
      const request = generation;
      await audio.resume();
      if (request === generation) {
        if (!playing)
          master!.gain.setValueAtTime(
            config.volume.master / 100,
            audio.currentTime,
          );
        play(config, 2, config.volume.strong / 100, audio.currentTime + 0.015);
      }
    },
    stop,
    dispose() {
      stop();
      if (context) {
        context.onstatechange = null;
        void context.close().catch(() => {});
      }
      context = undefined;
      buffers.clear();
    },
  };
}
