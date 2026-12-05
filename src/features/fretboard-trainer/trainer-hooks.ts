import { useEffect, useRef } from "react";
import { coordinates } from "../../shared/music";
import { android } from "../../infrastructure/fullscreen";
import { native } from "../../infrastructure/database";
import type { Settings } from "./model";

const openStringMidi = [64, 59, 55, 50, 45, 40];

async function soundNote(context: AudioContext, key: number) {
  if (context.state !== "running") await context.resume();
  const { string, fret } = coordinates(key);
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime;
  oscillator.type = "triangle";
  oscillator.frequency.value =
    440 * 2 ** ((openStringMidi[string] + fret - 69) / 12);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(0.14, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + 0.35);
  oscillator.onended = () => gain.disconnect();
}

export function useTrainerOrientation(
  orientation: Settings["trainerOrientation"] | undefined,
) {
  useEffect(() => {
    if (android && orientation)
      void native.trainingOrientation({ orientation }).catch(() => {});
  }, [orientation]);
  useEffect(() => {
    if (!android) return;
    return () => {
      void native
        .trainingOrientation({ orientation: "system" })
        .catch(() => {});
    };
  }, []);
}

export function useSelectionSound(enabled: boolean | undefined) {
  const audio = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      void audio.current?.close().catch(() => {});
      audio.current = null;
    },
    [],
  );
  return (key: number) => {
    if (!enabled || !window.AudioContext) return;
    try {
      audio.current ??= new AudioContext();
      void soundNote(audio.current, key).catch(() => {});
    } catch {
      // Audio availability does not affect note selection.
    }
  };
}
