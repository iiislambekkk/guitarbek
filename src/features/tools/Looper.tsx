import { useEffect, useRef, useState } from "react";
import { FileAudio, Pause, Play, Upload } from "lucide-react";

type Loop = { start: number; end: number; speed: number; volume: number };
const timeLabel = (time: number) =>
  `${Math.floor(time / 60)}:${(time % 60).toFixed(2).padStart(5, "0")}`;

export function Looper() {
  const audio = useRef<AudioContext | undefined>(undefined);
  const buffer = useRef<AudioBuffer | undefined>(undefined);
  const source = useRef<AudioBufferSourceNode | undefined>(undefined);
  const anchor = useRef({ time: 0, offset: 0 });
  const generation = useRef(0);
  const pendingPlay = useRef(0);
  const [track, setTrack] = useState<{
    name: string;
    duration: number;
    peaks: number[];
  }>();
  const [loop, setLoop] = useState<Loop>({
    start: 0,
    end: 0,
    speed: 1,
    volume: 0.8,
  });
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function stopSource() {
    source.current?.stop();
    source.current?.disconnect();
    source.current = undefined;
  }

  useEffect(
    () => () => {
      generation.current += 1;
      pendingPlay.current += 1;
      if (audio.current) void audio.current.close().catch(() => {});
    },
    [],
  );

  useEffect(() => {
    if (!playing) return;
    let frame: number;
    function tick() {
      if (source.current && audio.current) {
        const elapsed =
          (audio.current.currentTime - anchor.current.time) * loop.speed;
        setPosition(
          loop.start +
            ((anchor.current.offset - loop.start + elapsed) %
              (loop.end - loop.start)),
        );
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loop]);

  async function load(file: File) {
    const request = ++generation.current;
    pendingPlay.current += 1;
    stopSource();
    setPlaying(false);
    setLoading(true);
    setError("");
    try {
      const context = (audio.current ??= new AudioContext());
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (request !== generation.current) return;
      if (decoded.duration <= 0) throw new Error("Empty audio file");
      const channel = decoded.getChannelData(0);
      const peaks = Array.from({ length: 96 }, (_, index) => {
        const first = Math.floor((index * channel.length) / 96);
        const last = Math.floor(((index + 1) * channel.length) / 96);
        const stride = Math.max(1, Math.floor((last - first) / 256));
        let peak = 0;
        for (let sample = first; sample < last; sample += stride)
          peak = Math.max(peak, Math.abs(channel[sample]));
        return peak;
      });
      buffer.current = decoded;
      setTrack({ name: file.name, duration: decoded.duration, peaks });
      setLoop((current) => ({ ...current, start: 0, end: decoded.duration }));
      setPosition(0);
    } catch {
      if (request === generation.current)
        setError(
          "Could not open this audio file. Try a supported format such as MP3 or WAV.",
        );
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }

  function playAt(settings: Loop, offset: number) {
    const context = audio.current;
    if (!context || !buffer.current) return;
    stopSource();
    const node = context.createBufferSource();
    const gain = context.createGain();
    node.buffer = buffer.current;
    node.loop = true;
    node.loopStart = settings.start;
    node.loopEnd = settings.end;
    node.playbackRate.value = settings.speed;
    gain.gain.value = settings.volume;
    node.connect(gain).connect(context.destination);
    anchor.current = { time: context.currentTime, offset };
    node.start(anchor.current.time, offset);
    source.current = node;
  }

  async function toggle() {
    if (playing) {
      pendingPlay.current += 1;
      stopSource();
      setPlaying(false);
      return;
    }
    const request = ++pendingPlay.current;
    try {
      await audio.current?.resume();
      if (request !== pendingPlay.current) return;
      playAt(loop, position);
      setPlaying(true);
    } catch {
      if (request === pendingPlay.current)
        setError("Could not start audio playback.");
    }
  }

  function configure(settings: Loop, cursor = position) {
    pendingPlay.current += 1;
    const offset =
      cursor >= settings.start && cursor < settings.end
        ? cursor
        : settings.start;
    setLoop(settings);
    setPosition(offset);
    if (playing) playAt(settings, offset);
  }

  const gap = Math.min(0.05, track?.duration ?? 0.05);
  return (
    <section className="tool-card tool-stack">
      <label className="tool-upload">
        <Upload size={20} />{" "}
        {loading ? "Decoding audio…" : "Choose an audio file"}
        <input
          type="file"
          accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void load(file);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {track && (
        <>
          <div className="tool-track">
            <FileAudio size={19} />
            <strong>{track.name}</strong>
            <span>{timeLabel(track.duration)}</span>
          </div>
          <div className="tool-wave" aria-hidden="true">
            {track.peaks.map((peak, index) => (
              <i
                key={index}
                data-selected={
                  ((index + 0.5) / track.peaks.length) * track.duration >=
                    loop.start &&
                  ((index + 0.5) / track.peaks.length) * track.duration <
                    loop.end
                }
                style={{ height: `${Math.max(5, peak * 100)}%` }}
              />
            ))}
            <b style={{ left: `${(position / track.duration) * 100}%` }} />
          </div>
          <fieldset className="loop-controls" disabled={loading}>
            <legend>Loop playback</legend>
            <div className="tool-actions">
              <button className="tool-primary" onClick={() => void toggle()}>
                {playing ? <Pause size={18} /> : <Play size={18} />}
                {playing ? "Pause" : "Play loop"}
              </button>
              <button
                onClick={() =>
                  configure({ ...loop, start: 0, end: track.duration }, 0)
                }
              >
                Reset region
              </button>
              <span>{timeLabel(position)}</span>
            </div>
            <label>
              Playhead{" "}
              <input
                type="range"
                min={loop.start}
                max={loop.end}
                step="any"
                value={position}
                onChange={(e) =>
                  configure(
                    loop,
                    Math.min(
                      loop.end - Math.min(0.001, gap / 2),
                      e.target.valueAsNumber,
                    ),
                  )
                }
              />
            </label>
            <div className="tool-controls">
              <label>
                A · {timeLabel(loop.start)}{" "}
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, loop.end - gap)}
                  step="any"
                  value={loop.start}
                  onChange={(e) =>
                    configure({ ...loop, start: e.target.valueAsNumber })
                  }
                />
              </label>
              <label>
                B · {timeLabel(loop.end)}{" "}
                <input
                  type="range"
                  min={Math.min(track.duration, loop.start + gap)}
                  max={track.duration}
                  step="any"
                  value={loop.end}
                  onChange={(e) =>
                    configure({ ...loop, end: e.target.valueAsNumber })
                  }
                />
              </label>
              <button
                disabled={position > loop.end - gap}
                onClick={() => configure({ ...loop, start: position })}
              >
                Set A at playhead
              </button>
              <button
                disabled={position < loop.start + gap}
                onClick={() => configure({ ...loop, end: position })}
              >
                Set B at playhead
              </button>
              <label>
                Speed · {Math.round(loop.speed * 100)}%{" "}
                <input
                  type="range"
                  min={0.25}
                  max={2}
                  step={0.05}
                  value={loop.speed}
                  onChange={(e) =>
                    configure({ ...loop, speed: e.target.valueAsNumber })
                  }
                />
              </label>
              <label>
                Volume · {Math.round(loop.volume * 100)}%{" "}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={loop.volume}
                  onChange={(e) =>
                    configure({ ...loop, volume: e.target.valueAsNumber })
                  }
                />
              </label>
            </div>
          </fieldset>
        </>
      )}
    </section>
  );
}
