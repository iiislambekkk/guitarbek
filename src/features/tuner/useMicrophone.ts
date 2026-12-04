import { useEffect, useRef, useState } from "react";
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
  const [status, setStatus] = useState<"off" | "starting" | "listening">("off");
  const [hz, setHz] = useState<number | null>(null);
  const [error, setError] = useState("");

  function stop() {
    const active = capture.current;
    capture.current = null;
    if (active) release(active);
    setStatus("off");
    setHz(null);
  }

  useEffect(() => {
    function hide() {
      if (document.hidden) stop();
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      const active = capture.current;
      capture.current = null;
      if (active) release(active);
    };
  }, []);

  async function start() {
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
      const session = { context } as Capture;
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
            if (capture.current === session) session.stream = stream;
            else stream.getTracks().forEach((track) => track.stop());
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
  }

  return { status, hz, error, start, stop };
}
