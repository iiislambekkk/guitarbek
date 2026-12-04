import { useCallback, useEffect, useRef, useState } from "react";
import { detectPitch } from "./pitch";

type Capture = {
  context: AudioContext;
  stream?: MediaStream;
  frame?: number;
};

function release(capture: Capture) {
  if (capture.frame !== undefined) cancelAnimationFrame(capture.frame);
  capture.stream?.getTracks().forEach((track) => track.stop());
  void capture.context.close().catch(() => {});
}

export function useMicrophone() {
  const capture = useRef<Capture | null>(null);
  const output = useRef<AudioContext | null>(null);
  const playback = useRef<GainNode | null>(null);
  const blankUntil = useRef(0);
  const [status, setStatus] = useState<
    "off" | "starting" | "blocked" | "listening"
  >("off");
  const [hz, setHz] = useState<number | null>(null);
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    const active = capture.current;
    capture.current = null;
    if (active) release(active);
    setStatus("off");
    setHz(null);
  }, []);

  const start = useCallback(async () => {
    if (capture.current) return;
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      setError(
        "Microphone access requires a supported browser on HTTPS or the Android app.",
      );
      return;
    }
    let active: Capture | undefined;
    try {
      const context = new AudioContext();
      const session: Capture = { context };
      active = session;
      capture.current = session;
      setStatus("starting");
      const [, stream] = await Promise.all([
        context.resume(),
        navigator.mediaDevices
          .getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            },
          })
          .then((stream) => {
            if (capture.current === session) {
              session.stream = stream;
              if (context.state !== "running") setStatus("blocked");
            } else stream.getTracks().forEach((track) => track.stop());
            return stream;
          }),
      ]);
      if (capture.current !== session) return;

      const analyser = context.createAnalyser();
      analyser.fftSize = 8192;
      context.createMediaStreamSource(stream).connect(analyser);
      const raw = new Float32Array(analyser.fftSize);
      const stride = Math.max(1, Math.floor(context.sampleRate / 12000));
      const rate = context.sampleRate / stride;
      const samples = new Float32Array(Math.floor(raw.length / stride));
      const differences = new Float32Array(Math.ceil(rate / 20) + 1);
      const recent: number[] = [];
      let last = -Infinity;
      let misses = 0;

      function sample(now: number) {
        session.frame = requestAnimationFrame(sample);
        if (now < blankUntil.current) {
          recent.length = 0;
          return;
        }
        if (now - last < 65) return;
        last = now;
        analyser.getFloatTimeDomainData(raw);
        for (let i = 0; i < samples.length; i++) {
          let total = 0;
          for (let j = 0; j < stride; j++) total += raw[i * stride + j];
          samples[i] = total / stride;
        }
        const pitch = detectPitch(samples, rate, differences);
        if (pitch === null) {
          if (++misses >= 3) {
            recent.length = 0;
            setHz(null);
          }
          return;
        }
        misses = 0;
        recent.push(pitch);
        if (recent.length > 3) recent.shift();
        const sorted = [...recent].sort((a, b) => a - b);
        setHz(sorted[Math.floor(sorted.length / 2)]);
      }
      for (const track of stream.getAudioTracks()) {
        track.addEventListener(
          "ended",
          () => {
            if (capture.current !== session) return;
            stop();
            setError("Microphone disconnected.");
          },
          { once: true },
        );
      }
      setStatus("listening");
      session.frame = requestAnimationFrame(sample);
    } catch (reason) {
      if (active && capture.current !== active) return;
      stop();
      setError(
        reason instanceof DOMException && reason.name === "NotAllowedError"
          ? "Microphone access was denied. Allow access and try again."
          : "Could not start the microphone. Check that it is available and try again.",
      );
    }
  }, [stop]);

  const resume = useCallback(() => {
    const context = capture.current?.context;
    if (context && context.state !== "running")
      void context.resume().catch(() => {});
  }, []);

  useEffect(() => {
    function visibility() {
      if (document.hidden) {
        stop();
        playback.current?.disconnect();
        playback.current = null;
      } else void start();
    }
    if (!document.hidden) void start();
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("click", resume);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("click", resume);
      const active = capture.current;
      capture.current = null;
      if (active) release(active);
      const speaker = output.current;
      output.current = null;
      if (speaker) void speaker.close().catch(() => {});
      playback.current?.disconnect();
      playback.current = null;
    };
  }, [resume, start, stop]);

  const play = useCallback((tones: number[], duration: number) => {
    if (!window.AudioContext) return;
    const context =
      capture.current?.context ?? (output.current ??= new AudioContext());
    void context
      .resume()
      .then(() => {
        if (context.state !== "running") return;
        blankUntil.current = performance.now() + (duration + 0.18) * 1000;
        playback.current?.disconnect();
        const bus = context.createGain();
        bus.connect(context.destination);
        playback.current = bus;
        const reference = tones.length === 1;
        const wave = reference
          ? context.createPeriodicWave(
              new Float32Array(5),
              new Float32Array([0, 1, 0.65, 0.34, 0.18]),
            )
          : null;
        const start = context.currentTime;
        tones.forEach((hz, index) => {
          const length = duration / tones.length;
          const at = start + length * index;
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.frequency.value = hz;
          if (wave) oscillator.setPeriodicWave(wave);
          gain.gain.setValueAtTime(0, at);
          gain.gain.linearRampToValueAtTime(reference ? 0.62 : 0.24, at + 0.02);
          if (reference)
            gain.gain.exponentialRampToValueAtTime(0.25, at + length * 0.75);
          gain.gain.exponentialRampToValueAtTime(0.001, at + length);
          oscillator.connect(gain).connect(bus);
          oscillator.start(at);
          oscillator.stop(at + length);
          if (index === tones.length - 1)
            oscillator.onended = () => {
              if (playback.current !== bus) return;
              bus.disconnect();
              playback.current = null;
            };
        });
      })
      .catch(() => {});
  }, []);

  return { status, hz, error, start, resume, play };
}
