import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Pause, Play, Star, Volume2, VolumeX, X } from "lucide-react";
import { readMetronome, saveMetronome } from "../../app/store";
import { metronomeSyncEvent } from "../../infrastructure/app-sync-data";
import { createMetronomeAudio, type MetronomeAudio } from "./metronome-audio";
import {
  clampBpm,
  defaultConfig,
  groupAccents,
  measure,
  sounds,
  tapTempo,
  type Accent,
  type Config,
  type Cursor,
  type Measure,
  type MetronomeData,
} from "./metronome-model";

const references = {
  half: "Half",
  quarter: "Quarter",
  dottedQuarter: "Dotted quarter",
  eighth: "Eighth",
  sixteenth: "Sixteenth",
};
const subdivisions = [
  "None",
  "Eighth notes",
  "Triplets",
  "Sixteenth notes",
  "Quintuplets",
  "Sextuplets",
  "Septuplets",
  "Thirty-second notes",
];
const signatures = [
  [4, 4],
  [3, 4],
  [6, 8],
  [5, 8],
  [7, 8],
  [7, 4],
  [9, 8],
];
const accentNames = ["Muted", "Regular", "Medium", "Strong"];
const volumeLabels = {
  master: "Master",
  strong: "Strong accents",
  medium: "Medium accents",
  regular: "Regular beats",
  subdivision: "Subdivisions",
};

export function Metronome({
  header,
}: {
  header: (settings: () => void) => ReactNode;
}) {
  const [data, setData] = useState<MetronomeData>(
    () => readMetronome() ?? { last: defaultConfig, presets: [] },
  );
  const latest = useRef(data);
  const deferredConfig = useRef<Config | undefined>(undefined);
  const config = data.last;
  const engine = useRef<MetronomeAudio | undefined>(undefined);
  const request = useRef(0);
  const taps = useRef<number[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const meterDetail = useRef<HTMLDetailsElement>(null);
  const [running, setRunning] = useState(false);
  const [pulse, setPulse] = useState<Cursor>();
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<string>();
  const [sheet, setSheet] = useState<
    "Sound" | "Mixed meter" | "Presets" | "Favorites"
  >("Sound");
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [songTitles, setSongTitles] = useState("");
  const [songEdit, setSongEdit] = useState<{
    bpm: number;
    song: string;
    name: string;
    tempo: string;
  }>();
  const [editable, setEditable] = useState(0);
  const [customSubdivisions, setCustomSubdivisions] = useState(
    config.subdivisions > 8,
  );
  const activeIndex = Math.min(editable, config.sequence.length - 1);
  const current = config.mixed ? config.sequence[activeIndex] : config.measure;

  useEffect(
    () => () => {
      request.current++;
      engine.current?.dispose();
      engine.current = undefined;
    },
    [],
  );

  useEffect(() => {
    const refresh = () => {
      const synced = readMetronome();
      if (!synced) return;
      deferredConfig.current = running ? synced.last : undefined;
      const next = {
        ...synced,
        last: running ? latest.current.last : synced.last,
      };
      latest.current = next;
      setData(next);
      if (!running) setCustomSubdivisions(next.last.subdivisions > 8);
    };
    window.addEventListener(metronomeSyncEvent, refresh);
    return () => window.removeEventListener(metronomeSyncEvent, refresh);
  }, [running]);

  function applyDeferredConfig() {
    if (!deferredConfig.current) return;
    const next = { ...latest.current, last: deferredConfig.current };
    deferredConfig.current = undefined;
    latest.current = next;
    setData(next);
    setCustomSubdivisions(next.last.subdivisions > 8);
  }

  function save(value: MetronomeData) {
    latest.current = value;
    setData(value);
    saveMetronome({ ...value, last: deferredConfig.current ?? value.last });
  }

  function change(update: Partial<Config>) {
    deferredConfig.current = undefined;
    const last = { ...latest.current.last, ...update };
    engine.current?.configure(last);
    save({ ...latest.current, last });
  }

  function tempo(value: number) {
    const bpm = clampBpm(value);
    if (bpm === latest.current.last.bpm) return;
    change({ bpm });
  }

  function tap() {
    const result = tapTempo(taps.current, performance.now());
    taps.current = result.timestamps;
    if (result.bpm !== undefined) tempo(result.bpm);
  }

  function audio() {
    return (engine.current ??= createMetronomeAudio(setPulse, () => {
      setRunning(false);
      setPulse(undefined);
      applyDeferredConfig();
      setError("Audio was interrupted. Press Start to resume.");
    }));
  }

  async function toggle() {
    const id = ++request.current;
    setError("");
    if (running) {
      engine.current?.stop();
      setRunning(false);
      setPulse(undefined);
      applyDeferredConfig();
      return;
    }
    setRunning(true);
    try {
      if (await audio().start(latest.current.last)) return;
      if (id === request.current) {
        setRunning(false);
        applyDeferredConfig();
      }
    } catch {
      if (id === request.current) {
        setRunning(false);
        applyDeferredConfig();
        setError("Audio playback could not start.");
      }
    }
  }

  function updateMeasure(value: Measure, index = activeIndex) {
    if (config.mixed)
      change({
        sequence: config.sequence.map((item, i) =>
          i === index ? value : item,
        ),
      });
    else change({ measure: value });
  }

  function open(panel: typeof sheet) {
    setSheet(panel);
    setError("");
    dialog.current?.showModal();
  }

  function updateFavorite(
    bpm: number,
    song: string,
    update?: { name: string; bpm: number },
  ) {
    const currentData = latest.current;
    const matches = (item: MetronomeData["presets"][number]) =>
      item.config.bpm === bpm && item.name === song;
    const selectedPreset = currentData.presets.find(
      (item) => item.id === selected,
    );
    if (selectedPreset && matches(selectedPreset)) {
      if (!update) setSelected("");
      setName(update?.name ?? "");
    }
    save({
      ...currentData,
      presets: !update
        ? currentData.presets.filter((item) => !matches(item))
        : currentData.presets.map((item) =>
            matches(item)
              ? {
                  ...item,
                  name: update.name,
                  config: { ...item.config, bpm: update.bpm },
                }
              : item,
          ),
    });
    setSongEdit(undefined);
  }

  const preset = data.presets.find(({ id }) => id === selected);
  const title = name.trim();
  const songs = songTitles
    .split(/\r?\n/)
    .map((song) => song.trim())
    .filter(Boolean);
  const favorites = new Map<number, Set<string>>();
  if (sheet === "Favorites") {
    for (const item of data.presets) {
      const bpm = item.config.bpm;
      const titles = favorites.get(bpm) ?? new Set<string>();
      titles.add(item.name);
      favorites.set(bpm, titles);
    }
  }
  const currentSignature = `${current.beats}/${current.unit}`;
  return (
    <>
      {header(() => open("Sound"))}
      <div className="metro">
        <span className="metro-bpm-caption" aria-hidden="true">
          BPM
        </span>
        <div className="metro-tempo">
          <StepButton
            label="Decrease tempo"
            step={() => tempo(latest.current.last.bpm - 1)}
          >
            −
          </StepButton>
          <label className="metro-bpm">
            <input
              aria-label="BPM"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={3}
              value={draft ?? config.bpm}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const text = e.target.value;
                if (!/^\d{0,3}$/.test(text)) return;
                setDraft(text);
                if (Number(text) >= 20 && Number(text) <= 400)
                  tempo(Number(text));
              }}
              onBlur={() => {
                if (draft) tempo(Number(draft));
                setDraft(undefined);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </label>
          <StepButton
            label="Increase tempo"
            step={() => tempo(latest.current.last.bpm + 1)}
          >
            +
          </StepButton>
        </div>
        <TempoWheel bpm={config.bpm} change={tempo} />
        <div className="metro-rhythm">
          <BeatButtons
            value={current}
            active={
              !config.mixed || pulse?.measureIndex === activeIndex
                ? pulse?.beat
                : undefined
            }
            onChange={updateMeasure}
          />
          <div className="tool-controls">
            <label>
              Time signature
              <select
                value={
                  signatures.some(([a, b]) => currentSignature === `${a}/${b}`)
                    ? currentSignature
                    : "custom"
                }
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    if (config.mixed) open("Mixed meter");
                    else if (meterDetail.current)
                      meterDetail.current.open = true;
                    e.target.value = currentSignature;
                    return;
                  }
                  const [beats, unit] = e.target.value.split("/").map(Number);
                  updateMeasure({
                    ...measure(beats, unit),
                    repeats: current.repeats,
                  });
                }}
              >
                {signatures.map(([a, b]) => (
                  <option key={`${a}/${b}`}>
                    {a}/{b}
                  </option>
                ))}
                <option value="custom">
                  Custom
                  {!signatures.some(
                    ([a, b]) => currentSignature === `${a}/${b}`,
                  )
                    ? ` · ${currentSignature}`
                    : ""}
                </option>
              </select>
            </label>
            <label>
              Subdivision
              <select
                value={customSubdivisions ? "custom" : config.subdivisions}
                onChange={(e) => {
                  setCustomSubdivisions(e.target.value === "custom");
                  if (e.target.value !== "custom")
                    change({ subdivisions: Number(e.target.value) });
                }}
              >
                {subdivisions.map((label, index) => (
                  <option value={index + 1} key={label}>
                    {label}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
            </label>
            {customSubdivisions && (
              <label>
                Parts per beat
                <NumberOptions
                  value={config.subdivisions}
                  max={32}
                  onChange={(value) => change({ subdivisions: value })}
                />
              </label>
            )}
          </div>
          <details className="metro-detail" ref={meterDetail}>
            <summary>Meter &amp; grouping</summary>
            {!config.mixed && (
              <MeasureSettings
                key={`${current.beats}/${current.unit}:${current.grouping}`}
                value={current}
                onChange={updateMeasure}
              />
            )}
            {config.mixed && (
              <button onClick={() => open("Mixed meter")}>
                Edit mixed sequence
              </button>
            )}
          </details>
          {config.mixed && (
            <p className="metro-position">
              Meter {activeIndex + 1}/{config.sequence.length}
              {pulse
                ? ` · Playing meter ${pulse.measureIndex + 1}, repeat ${pulse.repeat + 1}`
                : ""}
            </p>
          )}
        </div>
        <label className="metro-volume">
          <Volume2 size={17} aria-hidden="true" />
          <input
            aria-label="Master volume"
            type="range"
            min={0}
            max={100}
            value={config.volume.master}
            onChange={(e) =>
              change({
                volume: {
                  ...config.volume,
                  master: e.currentTarget.valueAsNumber,
                },
              })
            }
          />
          <span>{config.volume.master}%</span>
        </label>
        <div className="metro-actions tool-actions">
          <button
            className="metro-favorites-button"
            onClick={() => open("Favorites")}
          >
            <Star size={17} aria-hidden="true" />
            Favorites
          </button>
          <button aria-label="Tap Tempo" onClick={tap}>
            TAP
          </button>
          <button className="tool-primary" onClick={() => void toggle()}>
            {running ? (
              <Pause size={26} fill="currentColor" />
            ) : (
              <Play size={26} fill="currentColor" />
            )}
            {running ? "Stop" : "Start"}
          </button>
        </div>
        {error && !dialog.current?.open && <p role="alert">{error}</p>}
        <dialog
          className="metro-dialog"
          ref={dialog}
          aria-labelledby="metro-dialog-title"
          onClose={() => setSongEdit(undefined)}
        >
          <header className="metro-dialog-head">
            <h2 id="metro-dialog-title">{sheet}</h2>
            <button
              aria-label="Close settings"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </header>
          <div className="tool-actions metro-settings-nav">
            {(["Sound", "Mixed meter", "Presets", "Favorites"] as const).map(
              (panel) => (
                <button
                  key={panel}
                  aria-pressed={sheet === panel}
                  onClick={() => setSheet(panel)}
                >
                  {panel}
                </button>
              ),
            )}
          </div>
          <fieldset className="metro-dialog-controls">
            {sheet === "Sound" && (
              <>
                <div className="tool-actions">
                  <label>
                    Click sound{" "}
                    <select
                      value={config.sound}
                      onChange={(e) =>
                        change({ sound: e.target.value as Config["sound"] })
                      }
                    >
                      {sounds.map((sound) => (
                        <option key={sound}>{sound}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={() =>
                      void audio()
                        .preview(config)
                        .catch(() => setError("Could not play the preview."))
                    }
                  >
                    Preview
                  </button>
                </div>
                <div className="tool-controls">
                  <label>
                    BPM reference
                    <select
                      value={config.reference}
                      onChange={(e) =>
                        change({
                          reference: e.target.value as Config["reference"],
                        })
                      }
                    >
                      {Object.entries(references).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {Object.entries(volumeLabels).map(([key, label]) => {
                    const channel = key as keyof Config["volume"];
                    return (
                      <label key={key}>
                        {label} · {config.volume[channel]}%
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={config.volume[channel]}
                          onChange={(e) =>
                            change({
                              volume: {
                                ...config.volume,
                                [channel]: e.target.valueAsNumber,
                              },
                            })
                          }
                        />
                      </label>
                    );
                  })}
                  <label>
                    Swing · {config.swing}%
                    <input
                      type="range"
                      min={50}
                      max={75}
                      value={config.swing}
                      disabled={config.subdivisions % 2 !== 0}
                      onChange={(e) =>
                        change({ swing: e.target.valueAsNumber })
                      }
                    />
                  </label>
                </div>
              </>
            )}
            {sheet === "Mixed meter" && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={config.mixed}
                    onChange={(e) => {
                      const mixed = e.target.checked;
                      setEditable(0);
                      change({ mixed });
                    }}
                  />{" "}
                  Use mixed-meter sequence
                </label>
                {config.sequence.map((item, index) => (
                  <details className="metro-detail" key={index}>
                    <summary>
                      Meter {index + 1} · {item.beats}/{item.unit} ×{" "}
                      {item.repeats}
                    </summary>
                    <MeasureSettings
                      key={`${index}-${item.grouping}`}
                      value={item}
                      onChange={(value) =>
                        change({
                          sequence: config.sequence.map((entry, i) =>
                            i === index ? value : entry,
                          ),
                        })
                      }
                    />
                    <label>
                      Measures{" "}
                      <NumberOptions
                        value={item.repeats}
                        max={32}
                        onChange={(repeats) =>
                          change({
                            sequence: config.sequence.map((entry, i) =>
                              i === index ? { ...entry, repeats } : entry,
                            ),
                          })
                        }
                      />
                    </label>
                    <BeatButtons
                      value={item}
                      onChange={(value) =>
                        change({
                          sequence: config.sequence.map((entry, i) =>
                            i === index ? value : entry,
                          ),
                        })
                      }
                    />
                    <div className="tool-actions">
                      {[-1, 1].map((direction) => (
                        <button
                          key={direction}
                          disabled={!config.sequence[index + direction]}
                          onClick={() => {
                            const sequence = [...config.sequence];
                            [sequence[index], sequence[index + direction]] = [
                              sequence[index + direction],
                              sequence[index],
                            ];
                            change({ sequence });
                          }}
                        >
                          {direction < 0 ? "Move up" : "Move down"}
                        </button>
                      ))}
                      <button
                        onClick={() =>
                          change({
                            sequence: [
                              ...config.sequence.slice(0, index + 1),
                              item,
                              ...config.sequence.slice(index + 1),
                            ],
                          })
                        }
                      >
                        Duplicate
                      </button>
                      <button
                        disabled={config.sequence.length === 1}
                        onClick={() =>
                          change({
                            sequence: config.sequence.filter(
                              (_, i) => i !== index,
                            ),
                          })
                        }
                      >
                        Remove
                      </button>
                      <button
                        disabled={!config.mixed}
                        onClick={() => {
                          setEditable(index);
                          dialog.current?.close();
                        }}
                      >
                        Show on main screen
                      </button>
                    </div>
                  </details>
                ))}
                <button
                  onClick={() =>
                    change({
                      sequence: [...config.sequence, { ...config.measure }],
                    })
                  }
                >
                  Add meter
                </button>
              </>
            )}
            {sheet === "Favorites" && (
              <>
                <form
                  className="metro-favorites"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const currentData = latest.current;
                    const saved = favorites.get(currentData.last.bpm);
                    const additions = [...new Set(songs)]
                      .filter((song) => !saved?.has(song))
                      .map((song) => ({
                        id: crypto.randomUUID(),
                        name: song,
                        config: currentData.last,
                      }));
                    if (additions.length) {
                      save({
                        ...currentData,
                        presets: [...currentData.presets, ...additions],
                      });
                    }
                    setSongTitles("");
                  }}
                >
                  <label>
                    Song titles (one per line)
                    <textarea
                      rows={3}
                      value={songTitles}
                      onChange={(event) => setSongTitles(event.target.value)}
                    />
                  </label>
                  <button disabled={!songs.length}>
                    Save at {config.bpm} BPM
                  </button>
                </form>
                {[...favorites]
                  .sort(([a], [b]) => a - b)
                  .map(([bpm, titles]) => (
                    <section className="metro-favorite" key={bpm}>
                      <button
                        onClick={() => {
                          tempo(bpm);
                          dialog.current?.close();
                        }}
                      >
                        {bpm} BPM
                      </button>
                      <ul>
                        {[...titles].map((song) => {
                          const edit =
                            songEdit?.bpm === bpm && songEdit.song === song
                              ? songEdit
                              : undefined;
                          const newName = edit?.name.trim() ?? "";
                          const newBpm = Number(edit?.tempo);
                          const validBpm =
                            Number.isInteger(newBpm) &&
                            newBpm === clampBpm(newBpm);
                          const duplicate =
                            (newName !== song || newBpm !== bpm) &&
                            favorites.get(newBpm)?.has(newName);
                          const canSave = newName && validBpm && !duplicate;
                          return (
                            <li key={song}>
                              {edit ? (
                                <form
                                  className="tool-actions"
                                  onSubmit={(event) => {
                                    event.preventDefault();
                                    if (canSave)
                                      updateFavorite(bpm, song, {
                                        name: newName,
                                        bpm: newBpm,
                                      });
                                  }}
                                >
                                  <input
                                    autoFocus
                                    aria-label="Song title"
                                    value={edit.name}
                                    onChange={(event) =>
                                      setSongEdit({
                                        ...edit,
                                        name: event.target.value,
                                      })
                                    }
                                  />
                                  <label>
                                    Song BPM
                                    <input
                                      type="number"
                                      min={20}
                                      max={400}
                                      required
                                      value={edit.tempo}
                                      onChange={(event) =>
                                        setSongEdit({
                                          ...edit,
                                          tempo: event.target.value,
                                        })
                                      }
                                    />
                                  </label>
                                  <button disabled={!canSave}>Save</button>
                                  <button
                                    type="button"
                                    onClick={() => setSongEdit(undefined)}
                                  >
                                    Cancel
                                  </button>
                                  {duplicate && (
                                    <small>
                                      This song is already saved at {newBpm}{" "}
                                      BPM.
                                    </small>
                                  )}
                                </form>
                              ) : (
                                <>
                                  <span>{song}</span>
                                  <div className="tool-actions">
                                    <button
                                      aria-label={`Edit ${song}`}
                                      onClick={() =>
                                        setSongEdit({
                                          bpm,
                                          song,
                                          name: song,
                                          tempo: String(bpm),
                                        })
                                      }
                                    >
                                      Edit
                                    </button>
                                    <button
                                      aria-label={`Delete ${song}`}
                                      onClick={() => {
                                        if (
                                          window.confirm(
                                            `Delete “${song}” from ${bpm} BPM?`,
                                          )
                                        )
                                          updateFavorite(bpm, song);
                                      }}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
              </>
            )}
            {sheet === "Presets" && (
              <>
                <label>
                  Saved preset{" "}
                  <select
                    value={selected}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      setName(
                        data.presets.find(({ id }) => id === e.target.value)
                          ?.name ?? "",
                      );
                    }}
                  >
                    <option value="">New preset</option>
                    {data.presets.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Preset name{" "}
                  <input
                    value={name}
                    maxLength={64}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <div className="tool-actions">
                  <button
                    disabled={!title}
                    onClick={() => {
                      const id = crypto.randomUUID();
                      save({
                        ...data,
                        presets: [...data.presets, { id, name: title, config }],
                      });
                      setSelected(id);
                    }}
                  >
                    Save new
                  </button>
                  <button
                    disabled={!preset}
                    onClick={() => {
                      if (!preset) return;
                      setEditable(0);
                      setCustomSubdivisions(preset.config.subdivisions > 8);
                      change(preset.config);
                      dialog.current?.close();
                    }}
                  >
                    Load
                  </button>
                  <button
                    disabled={!preset || !title}
                    onClick={() =>
                      save({
                        ...data,
                        presets: data.presets.map((item) =>
                          item.id === selected
                            ? { ...item, name: title }
                            : item,
                        ),
                      })
                    }
                  >
                    Rename
                  </button>
                  <button
                    disabled={!preset}
                    onClick={() =>
                      save({
                        ...data,
                        presets: data.presets.map((item) =>
                          item.id === selected ? { ...item, config } : item,
                        ),
                      })
                    }
                  >
                    Update from current
                  </button>
                  <button
                    disabled={!preset}
                    onClick={() => {
                      if (
                        !preset ||
                        !window.confirm(`Delete “${preset.name}”?`)
                      )
                        return;
                      save({
                        ...data,
                        presets: data.presets.filter(
                          ({ id }) => id !== selected,
                        ),
                      });
                      setSelected("");
                      setName("");
                    }}
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </fieldset>
          {error && <p role="alert">{error}</p>}
        </dialog>
      </div>
    </>
  );
}

const wheelStep = 52;
const tempos = Array.from({ length: 381 }, (_, index) => index + 20);

function TempoWheel({
  bpm,
  change,
}: {
  bpm: number;
  change: (value: number) => void;
}) {
  const wheel = useRef<HTMLDivElement>(null);
  const valueAt = (offset: number) => clampBpm(20 + offset / wheelStep);

  useLayoutEffect(() => {
    const element = wheel.current!;
    if (valueAt(element.scrollLeft) !== bpm)
      element.scrollLeft = (bpm - 20) * wheelStep;
  }, [bpm]);

  useEffect(() => {
    const element = wheel.current!;
    function scroll(event: WheelEvent) {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY))
        return;
      event.preventDefault();
      element.scrollLeft =
        (valueAt(element.scrollLeft) - 20 + Math.sign(event.deltaY)) *
        wheelStep;
    }
    element.addEventListener("wheel", scroll, { passive: false });
    return () => element.removeEventListener("wheel", scroll);
  }, []);

  return (
    <div className="metro-slider tempo-wheel-track">
      <div
        ref={wheel}
        className="tempo-wheel"
        role="spinbutton"
        tabIndex={0}
        aria-label="BPM wheel"
        aria-valuemin={20}
        aria-valuemax={400}
        aria-valuenow={bpm}
        onScroll={(event) => change(valueAt(event.currentTarget.scrollLeft))}
        onKeyDown={(event) => {
          const values: Record<string, number> = {
            ArrowLeft: bpm - 1,
            ArrowDown: bpm - 1,
            ArrowRight: bpm + 1,
            ArrowUp: bpm + 1,
            Home: 20,
            End: 400,
          };
          if (!Object.hasOwn(values, event.key)) return;
          event.preventDefault();
          change(values[event.key]);
        }}
      >
        {tempos.map((value) => (
          <span
            aria-hidden="true"
            key={value}
            data-selected={value === bpm}
            onClick={() => change(value)}
          >
            {value}
          </span>
        ))}
      </div>
    </div>
  );
}

function StepButton({
  label,
  step,
  children,
}: {
  label: string;
  step: () => void;
  children: string;
}) {
  const timer = useRef(0);
  const latest = useRef(step);
  latest.current = step;
  function cancel() {
    clearTimeout(timer.current);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  function repeat() {
    latest.current();
    timer.current = window.setTimeout(repeat, 65);
  }
  return (
    <button
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        step();
        timer.current = window.setTimeout(repeat, 340);
      }}
      onLostPointerCapture={cancel}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onClick={(e) => {
        if (e.detail === 0) step();
      }}
    >
      {children}
    </button>
  );
}

function NumberOptions({
  value,
  max,
  disabled,
  onChange,
}: {
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (n: number) => void;
}) {
  return (
    <select
      disabled={disabled}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {Array.from({ length: max }, (_, i) => (
        <option key={i}>{i + 1}</option>
      ))}
    </select>
  );
}

function MeasureSettings({
  value,
  disabled,
  onChange,
}: {
  value: Measure;
  disabled?: boolean;
  onChange: (value: Measure) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const invalid = draft !== undefined && !groupAccents(draft, value.beats);
  return (
    <div className="tool-controls metro-measure-controls">
      <label>
        Numerator
        <NumberOptions
          disabled={disabled}
          value={value.beats}
          max={32}
          onChange={(beats) => {
            setDraft(undefined);
            onChange({ ...measure(beats, value.unit), repeats: value.repeats });
          }}
        />
      </label>
      <label>
        Denominator
        <select
          disabled={disabled}
          value={value.unit}
          onChange={(e) => onChange({ ...value, unit: Number(e.target.value) })}
        >
          {[2, 4, 8, 16, 32].map((unit) => (
            <option key={unit}>{unit}</option>
          ))}
        </select>
      </label>
      <label>
        Grouping{" "}
        <input
          disabled={disabled}
          value={draft ?? value.grouping}
          aria-invalid={invalid}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            const accents =
              draft === undefined
                ? undefined
                : groupAccents(draft, value.beats);
            if (accents && draft !== undefined) {
              onChange({
                ...value,
                grouping: draft.split("+").map(Number).join("+"),
                accents,
              });
              setDraft(undefined);
            }
          }}
        />
      </label>
      {invalid && <small>Groups must add up to {value.beats}.</small>}
    </div>
  );
}

function BeatButtons({
  value,
  active,
  disabled,
  onChange,
}: {
  value: Measure;
  active?: number;
  disabled?: boolean;
  onChange: (value: Measure) => void;
}) {
  return (
    <div className="metro-beats" aria-label="Beat accents">
      {value.accents.map((accent, index) => (
        <button
          key={index}
          data-accent={accent}
          data-active={index === active}
          disabled={disabled}
          aria-label={`Beat ${index + 1}, ${accentNames[accent]}`}
          title={accentNames[accent]}
          onClick={() =>
            onChange({
              ...value,
              accents: value.accents.map((entry, beat) =>
                beat === index ? (((entry + 3) % 4) as Accent) : entry,
              ),
            })
          }
        >
          <span className="metro-beat-dot">
            {accent === 0 && <VolumeX size={14} aria-hidden="true" />}
          </span>
          <span>{index + 1}</span>
        </button>
      ))}
    </div>
  );
}
