import { useEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  AudioLines,
  Guitar,
  House,
  Settings2,
  Target,
  AudioWaveform,
} from "lucide-react";
import { useStore } from "./app/store";
import { modules } from "./app/modules";
import { Progress } from "./features/progress/Progress";
import { SettingsScreen } from "./features/settings/SettingsScreen";
import { Tuner } from "./features/tuner/Tuner";
import { useFullscreen } from "./infrastructure/fullscreen";
import "./style.css";

const navigation = [
  ["home", "Home", House],
  ["train", "Train", Target],
  ["tuner", "Tuner", AudioWaveform],
  ["progress", "Progress", Activity],
  ["settings", "Settings", Settings2],
] as const;
const subscribe = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};
function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [section, moduleId] = hash.slice(2).split("/");
  const route = navigation.some(([id]) => id === section) ? section : "home";
  const { data, error, load } = useStore();
  const training = route === "train" && Boolean(data?.current);
  const fullscreen = useFullscreen(training, data?.settings.focused ?? false);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    document.documentElement.dataset.theme = data?.settings.theme ?? "system";
    document.documentElement.dataset.motion = data?.settings.reduceMotion
      ? "reduce"
      : "system";
  }, [data?.settings.theme, data?.settings.reduceMotion]);
  const Entry = (modules.find((m) => m.id === moduleId) ?? modules[0]).entry;
  return (
    <div
      className={`shell ${training ? "playing" : ""} ${training && (fullscreen.focused || data?.settings.focused) ? "focused" : ""}`}
    >
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.querySelector<HTMLElement>("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <aside className="navigation">
        <a className="brand" href="#/home">
          <span>
            <AudioLines size={21} />
          </span>{" "}
          Guitarbek
        </a>
        <nav aria-label="Main navigation">
          {navigation.map(([id, label, Icon]) => (
            <a
              key={id}
              href={`#/${id}`}
              aria-current={route === id ? "page" : undefined}
            >
              <Icon size={20} />
              <span>{label}</span>
            </a>
          ))}
        </nav>
      </aside>
      <main id="main" tabIndex={-1}>
        {error && (
          <div className="storage-error" role="alert">
            {error}{" "}
            <button className="secondary" onClick={() => void load()}>
              Reload data
            </button>
          </div>
        )}
        {!data && !error && (
          <p className="empty" role="status">
            Opening local storage…
          </p>
        )}
        {data &&
          (route === "train" ? (
            <Entry fullscreen={fullscreen} />
          ) : route === "tuner" ? (
            <Tuner />
          ) : route === "settings" ? (
            <SettingsScreen />
          ) : route === "progress" ? (
            <Progress />
          ) : (
            <section className="page home">
              <h1>Training</h1>
              <p className="intro">Build confidence across the fretboard.</p>
              <div className="modules">
                {modules.map((module) => (
                  <a
                    className="module"
                    href={`#/train/${module.id}`}
                    key={module.id}
                  >
                    <span className="module-icon">
                      <Guitar size={24} />
                    </span>
                    <span>
                      <strong>{module.title}</strong>
                      <small>{module.description}</small>
                    </span>
                    <ArrowRight className="module-arrow" size={21} />
                  </a>
                ))}
              </div>
            </section>
          ))}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
