import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  BookOpen,
  House,
  Dumbbell,
  Settings2,
  AudioWaveform,
} from "lucide-react";
import { useStore } from "./app/store";
import { startCloudSync } from "./infrastructure/cloud-sync";
import { modules } from "./app/modules";
import { SettingsScreen } from "./features/settings/SettingsScreen";
import { Training } from "./features/training/Training";
import { Tuner } from "./features/tuner/Tuner";
import {
  HomeTileList,
  isToolRoute,
  ToolList,
  ToolScreen,
} from "./features/tools/Tools";
import {
  android,
  isMobileBrowser,
  useFullscreen,
} from "./infrastructure/fullscreen";
import "./style.css";

const Workbook = lazy(async () => {
  const { Workbook } = await import("./features/fretboard-workbook/Workbook");
  return { default: Workbook };
});

const navigation = [
  ["home", "Home", House],
  ["training", "Training", Dumbbell],
  ["tuner", "Tuner", AudioWaveform],
  ["settings", "Settings", Settings2],
] as const;
const subscribe = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};
function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const { data, error, load } = useStore();
  const ready = data !== null;
  const startupPage = data?.settings.startupPage;
  const [section, tool, workbookStep] = hash
    ? hash.slice(2).split("/")
    : [startupPage];
  const Entry = modules.find((module) => module.id === section)?.entry;
  const route = navigation.some(([id]) => id === section) ? section : "home";
  const training = Boolean(
    data && Entry && (section !== "fretboard" || data.current),
  );
  const toolOpen = section === "tools" && isToolRoute(tool);
  const fullscreen = useFullscreen(training || toolOpen);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (ready) return startCloudSync();
  }, [ready]);
  useLayoutEffect(() => {
    const destination =
      hash === "#/progress"
        ? "fretboard"
        : hash === "#/tools"
          ? "home"
          : !hash
            ? startupPage
            : undefined;
    if (!destination) return;
    history.replaceState(history.state, "", `#/${destination}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, [hash, startupPage]);
  useEffect(() => {
    document.documentElement.dataset.theme = data?.settings.theme ?? "system";
    document.documentElement.dataset.motion = data?.settings.reduceMotion
      ? "reduce"
      : "system";
  }, [data?.settings.theme, data?.settings.reduceMotion]);
  return (
    <div
      className={`shell ${section === "workbook" && tool ? "workbook-session" : ""} ${toolOpen ? "tool-open" : ""} ${training ? "playing" : ""} ${training && (fullscreen.focused || (!android && data?.settings.focused)) ? "focused" : ""}`}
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
              aria-current={!Entry && route === id ? "page" : undefined}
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
        {data && <Training visible={route === "training"} />}
        {data &&
          route !== "training" &&
          (Entry ? (
            <Entry fullscreen={fullscreen} />
          ) : route === "tuner" ? (
            <Tuner />
          ) : toolOpen ? (
            <ToolScreen id={tool} fullscreen={fullscreen} />
          ) : section === "workbook" ? (
            <Suspense
              fallback={
                <p className="empty" role="status">
                  Opening workbook…
                </p>
              }
            >
              <Workbook chapterId={tool} stepId={workbookStep} />
            </Suspense>
          ) : route === "settings" ? (
            <SettingsScreen />
          ) : (
            <section className="page home">
              <HomeTileList
                title="Practise"
                onNavigate={(href, event) => {
                  if (
                    href !== "#/note-finder" ||
                    !isMobileBrowser() ||
                    event.defaultPrevented ||
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  )
                    return;
                  event.preventDefault();
                  location.hash = href;
                  void fullscreen.toggle(true);
                }}
                items={[
                  ...modules.map(
                    ({ id, title, icon }) => [`#/${id}`, title, icon] as const,
                  ),
                  ["#/workbook", "Fretboard Workbook", BookOpen],
                ]}
              />
              <ToolList />
            </section>
          ))}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
