import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  Guitar,
  House,
  Settings2,
  AudioWaveform,
  Wrench,
} from "lucide-react";
import { useStore } from "./app/store";
import { modules } from "./app/modules";
import { Progress } from "./features/progress/Progress";
import { SettingsScreen } from "./features/settings/SettingsScreen";
import { Tuner } from "./features/tuner/Tuner";
import { isToolRoute, Tools } from "./features/tools/Tools";
import { android, useFullscreen } from "./infrastructure/fullscreen";
import "./style.css";

const wordmark = new URL("./assets/guitarbek-wordmark.png", import.meta.url).href;

const navigation = [
  ["home", "Home", House],
  ["tuner", "Tuner", AudioWaveform],
  ["tools", "Tools", Wrench],
  ["progress", "Progress", Activity],
  ["settings", "Settings", Settings2],
] as const;
const subscribe = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};
function Brand({ className }: { className: string }) {
  return (
    <a className={`brand ${className}`} href="#/home">
      <img src={wordmark} alt="Guitarbek" width={620} height={138} />
    </a>
  );
}

function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const { data, error, load } = useStore();
  const startupPage = data?.settings.startupPage;
  const [section, tool] = hash ? hash.slice(2).split("/") : [startupPage];
  const Entry = modules.find((module) => module.id === section)?.entry;
  const route = navigation.some(([id]) => id === section) ? section : "home";
  const training = Boolean(Entry && data?.current);
  const toolOpen = route === "tools" && isToolRoute(tool);
  const fullscreen = useFullscreen(training || toolOpen);
  useEffect(() => {
    void load();
  }, [load]);
  useLayoutEffect(() => {
    if (!startupPage || location.hash) return;
    history.replaceState(history.state, "", `#/${startupPage}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, [startupPage]);
  useEffect(() => {
    document.documentElement.dataset.theme = data?.settings.theme ?? "system";
    document.documentElement.dataset.motion = data?.settings.reduceMotion
      ? "reduce"
      : "system";
  }, [data?.settings.theme, data?.settings.reduceMotion]);
  return (
    <div
      className={`shell ${toolOpen ? "tool-open" : ""} ${training ? "playing" : ""} ${training && (fullscreen.focused || (!android && data?.settings.focused)) ? "focused" : ""}`}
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
        <Brand className="sidebar-brand" />
        <nav aria-label="Main navigation">
          {navigation.map(([id, label, Icon]) => (
            <a
              key={id}
              href={`#/${id}`}
              aria-current={!Entry && route === id ? "page" : undefined}
            >
              <Icon size={20} />
              <span>{label}</span>
            </a>
          ))}
        </nav>
      </aside>
      <main id="main" tabIndex={-1}>
        {!Entry && route === "home" && <Brand className="mobile-brand" />}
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
          (Entry ? (
            <Entry fullscreen={fullscreen} />
          ) : route === "tuner" ? (
            <Tuner />
          ) : route === "tools" ? (
            <Tools id={tool} fullscreen={fullscreen} />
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
                    href={`#/${module.id}`}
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
