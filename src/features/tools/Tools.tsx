import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Guitar,
  Maximize,
  Minimize,
  Settings2,
  Timer,
} from "lucide-react";
import { Metronome } from "./Metronome";
import { Looper } from "./Looper";
import { Explorer } from "./Explorer";
import "./tools.css";

const tools = [
  ["metronome", "Metronome", Timer, null],
  ["looper", "Audio Looper", AudioLines, Looper],
  ["explorer", "Fretboard Explorer", Guitar, Explorer],
] as const;

export const isToolRoute = (id: string | undefined) =>
  tools.some(([key]) => key === id);

export function Tools({
  id,
  fullscreen,
}: {
  id: string | undefined;
  fullscreen: { focused: boolean; notice: string; toggle: () => Promise<void> };
}) {
  const active = tools.find(([key]) => key === id);
  if (active) {
    const [, title, Icon, Panel] = active;
    const header = (settings?: () => void) => (
      <header className="tool-screen-header">
        <a href="#/tools" aria-label="Back to Tools">
          <ArrowLeft size={22} />
        </a>
        <h1>
          <Icon size={19} aria-hidden="true" /> {title}
        </h1>
        <div className="tool-actions">
          <button
            aria-label={
              fullscreen.focused ? "Exit fullscreen" : "Enter fullscreen"
            }
            onClick={() => void fullscreen.toggle()}
          >
            {fullscreen.focused ? (
              <Minimize size={19} />
            ) : (
              <Maximize size={19} />
            )}
          </button>
          {settings && (
            <button aria-label="Metronome settings" onClick={settings}>
              <Settings2 size={19} />
            </button>
          )}
        </div>
      </header>
    );
    return (
      <section
        className={`page tools-page tool-screen ${id === "metronome" ? "metronome-screen" : ""}`}
      >
        {fullscreen.notice && <p role="status">{fullscreen.notice}</p>}
        {Panel ? (
          <>
            {header()}
            <Panel />
          </>
        ) : (
          <Metronome header={header} />
        )}
      </section>
    );
  }
  return (
    <section className="page tools-page">
      <h1>Tools</h1>
      <nav className="tool-nav" aria-label="Practice tools">
        {tools.map(([key, title, Icon]) => (
          <a href={`#/tools/${key}`} key={key}>
            <Icon size={19} aria-hidden="true" />
            {title}
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        ))}
      </nav>
    </section>
  );
}
