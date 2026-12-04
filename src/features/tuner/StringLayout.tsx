import { noteName } from "./tunings";

const headstock = new URL("./walnut-headstock.png", import.meta.url).href;

export function StringLayout({
  notes,
  selected,
  detected,
  onSelect,
}: {
  notes: number[];
  selected: number | null;
  detected?: number | null;
  onSelect: (index: number) => void;
}) {
  const split = Math.ceil(notes.length / 2);
  function key(note: number, index: number) {
    return (
      <button
        type="button"
        className="tuner-string-key"
        key={index}
        aria-label={`String ${notes.length - index}, ${noteName(note)}`}
        aria-pressed={selected === index}
        data-matched={detected === index || undefined}
        onClick={() => onSelect(index)}
      >
        {noteName(note)}
      </button>
    );
  }
  return (
    <div
      className="tuner-strings"
      data-headstock={notes.length === 6 || undefined}
      role="group"
      aria-label="Target string"
    >
      <div className="tuner-string-bank">
        {notes.slice(0, split).map(key).reverse()}
      </div>
      {notes.length === 6 && (
        <img
          className="tuner-headstock"
          src={headstock}
          alt=""
          width="480"
          height="720"
        />
      )}
      <div className="tuner-string-bank">
        {notes.slice(split).map((note, i) => key(note, i + split))}
      </div>
    </div>
  );
}
