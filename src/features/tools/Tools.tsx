import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Guitar,
  Maximize,
  Minimize,
  Music2,
  Settings2,
  Timer,
} from "lucide-react";
import type { MouseEvent } from "react";
import type { LucideIcon } from "lucide-react";
import { Metronome } from "./Metronome";
import { Looper } from "./Looper";
import { Explorer } from "./Explorer";
import { Melody } from "./Melody";
import "./tools.css";

const tools = [
  ["metronome", "Metronome", Timer, null],
  ["looper", "Audio Looper", AudioLines, Looper],
  ["explorer", "Fretboard Explorer", Guitar, Explorer],
  ["melody", "Melody by Ear", Music2, Melody],
] as const;

export const isToolRoute = (id: string | undefined) =>
  tools.some(([key]) => key === id);

export function ToolScreen({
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
        <a href="#/home" aria-label="Back to Home">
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
  return null;
}

export function HomeTileList({
  title,
  items,
  onNavigate,
}: {
  title: string;
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
  items: readonly (readonly [string, string, LucideIcon])[];
}) {
  return (
    <section className="home-tools" aria-label={title}>
      <h2>{title}</h2>
      <nav className="tool-nav" aria-label={title}>
        {items.map(([href, title, Icon]) => (
          <a
            href={href}
            key={href}
            onClick={(event) => onNavigate?.(href, event)}
          >
            <span className="tool-tile-icon">
              <Icon size={24} aria-hidden="true" />
            </span>
            <ArrowRight
              className="tool-tile-arrow"
              size={16}
              aria-hidden="true"
            />
            <span className="tool-tile-title">{title}</span>
          </a>
        ))}
      </nav>
    </section>
  );
}

export function ToolList() {
  return (
    <HomeTileList
      title="Tools"
      items={tools.map(([key, title, Icon]) => [`#/tools/${key}`, title, Icon])}
    />
  );
}
