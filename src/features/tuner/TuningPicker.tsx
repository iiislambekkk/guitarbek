import { Check, Pencil, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  customTuningsKey,
  noteName,
  parseNotes,
  presetGroups,
  presetTunings,
  type Tuning,
} from "./tunings";

export const chromatic = "chromatic";
const standard = presetTunings[0];
type Draft = { id?: string; name: string; notes: string };

function searchKey(text: string) {
  return text.toLowerCase().replaceAll("♭", "b").replaceAll("♯", "#").trim();
}

export function TuningPicker({
  current,
  custom,
  onCustom,
  onSelect,
  onClose,
}: {
  current?: Tuning;
  custom: Tuning[];
  onCustom: (tunings: Tuning[]) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const selected = current?.id ?? chromatic;
  const groups = [
    { name: "My tunings", tunings: custom },
    {
      name: "Chromatic",
      tunings: [{ id: chromatic, name: "Chromatic", notes: [] }],
    },
    ...presetGroups,
  ]
    .map(({ name, tunings }) => ({
      name,
      tunings: tunings.filter((item) =>
        searchKey(
          `${item.name} ${name} ${item.notes.map(noteName).join(" ")}`,
        ).includes(searchKey(query)),
      ),
    }))
    .filter(({ tunings }) => tunings.length);

  function choose(id: string) {
    onSelect(id);
    dialog.current?.close();
  }

  function edit(item?: Tuning) {
    setMessage("");
    setDraft({
      id: item?.id,
      name: item?.name ?? "",
      notes: (item ?? current ?? standard).notes.map(noteName).join(" "),
    });
    dialog.current?.scrollTo(0, 0);
  }

  function persist(next: Tuning[]) {
    try {
      localStorage.setItem(customTuningsKey, JSON.stringify(next));
      onCustom(next);
      return true;
    } catch {
      setMessage("Could not save custom tunings on this device.");
      return false;
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const name = draft.name.trim();
    const notes = parseNotes(draft.notes);
    if (!name || !notes) {
      setMessage(
        "Enter a name and 4–8 valid notes with octaves, from E0 to B6.",
      );
      return;
    }
    const entry = {
      id: draft.id ?? `custom-${crypto.randomUUID()}`,
      name,
      notes,
    };
    const next = draft.id
      ? custom.map((item) => (item.id === draft.id ? entry : item))
      : [...custom, entry];
    if (persist(next)) choose(entry.id);
  }

  return (
    <dialog
      id="tuning-picker"
      className="tuning-picker"
      aria-labelledby="tuning-picker-title"
      ref={dialog}
      onClose={onClose}
    >
      <header className="tuning-picker-head">
        <div className="tuning-picker-bar">
          <h2 id="tuning-picker-title">
            {draft
              ? draft.id
                ? "Edit tuning"
                : "Custom tuning"
              : "Select tuning"}
          </h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close tuning picker"
            onClick={() => dialog.current?.close()}
            autoFocus
          >
            <X size={22} />
          </button>
        </div>
        {!draft && (
          <div className="tuning-picker-tools">
            <label className="tuning-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search tunings"
                placeholder="Search tunings"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <button className="secondary" onClick={() => edit()}>
              <Plus size={18} /> Custom tuning
            </button>
          </div>
        )}
      </header>
      <div className="tuning-picker-content">
        {draft ? (
          <form className="tuner-editor" onSubmit={save}>
            <label>
              Name
              <input
                required
                maxLength={50}
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            </label>
            <label>
              String notes
              <input
                required
                maxLength={80}
                value={draft.notes}
                aria-describedby="tuning-note-help"
                onChange={(event) =>
                  setDraft({ ...draft, notes: event.target.value })
                }
              />
            </label>
            <p id="tuning-note-help">
              Enter 4–8 strings from thickest to thinnest, e.g. D2 A2 D3 G3 A3
              D4.
            </p>
            {message && (
              <p className="error-text" role="alert">
                {message}
              </p>
            )}
            <div className="tuner-custom-actions">
              <button className="primary">Save tuning</button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDraft(null);
                  setMessage("");
                }}
              >
                Cancel
              </button>
              {draft.id && (
                <button
                  type="button"
                  className="quiet error-text"
                  onClick={() => {
                    if (!persist(custom.filter(({ id }) => id !== draft.id)))
                      return;
                    if (draft.id === selected) onSelect(standard.id);
                    setDraft(null);
                    setMessage("");
                    setQuery("");
                  }}
                >
                  Delete tuning
                </button>
              )}
            </div>
          </form>
        ) : groups.length ? (
          groups.map(({ name, tunings }) => (
            <section key={name} className="tuning-group">
              <h3>{name}</h3>
              {tunings.map((item) => (
                <div className="tuning-option" key={item.id}>
                  <button
                    className="tuning-choice"
                    aria-label={item.name}
                    aria-pressed={selected === item.id}
                    onClick={() => choose(item.id)}
                  >
                    <span>
                      <strong>{item.name}</strong>
                      <span className="tuning-notes" aria-hidden="true">
                        {item.notes.map((note, index) => (
                          <span key={index}>{noteName(note)}</span>
                        ))}
                      </span>
                    </span>
                    {selected === item.id && <Check size={22} />}
                  </button>
                  {item.id.startsWith("custom-") && (
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => edit(item)}
                    >
                      <Pencil size={17} />
                    </button>
                  )}
                </div>
              ))}
            </section>
          ))
        ) : (
          <p role="status">No tunings found.</p>
        )}
      </div>
    </dialog>
  );
}
