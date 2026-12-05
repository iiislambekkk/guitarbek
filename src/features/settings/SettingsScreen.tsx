import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { configure, useStore } from "../../app/store";
import { modules } from "../../app/modules";
import {
  backupSettings,
  exportData,
  importData,
  native,
} from "../../infrastructure/database";
import { android } from "../../infrastructure/fullscreen";
import {
  connectCloud,
  disconnectCloud,
  runCloudSync,
  useCloudSync,
} from "../../infrastructure/cloud-sync";
import type { Settings } from "../fretboard-trainer/model";

export function SettingsScreen() {
  const { data, update, busy } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const cloud = useCloudSync();
  const [workerUrl, setWorkerUrl] = useState("");
  const [syncKey, setSyncKey] = useState("");
  if (!data) return null;
  const settings = data.settings;
  const change = (values: Partial<Settings>) =>
    void update((s) => configure(s, { ...s.settings, ...values }));
  function download() {
    if (!data) return;
    if (android) {
      void native
        .shareBackup({ json: exportData(data) })
        .catch(() => setMessage("Could not export backup."));
      return;
    }
    const url = URL.createObjectURL(
      new Blob([exportData(data)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "guitarbek-backup.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function upload(file: File) {
    try {
      const json = await file.text();
      const imported = backupSettings(json);
      const replace = window.confirm(
        "Apply preferences from this backup? Cancel keeps your current preferences and still imports history.",
      );
      await update((s) => {
        const merged = importData(s, json);
        return replace ? configure(merged, imported) : merged;
      });
      setMessage(
        useStore.getState().error
          ? "Import could not be saved."
          : "Backup imported. Existing round IDs were preserved.",
      );
    } catch {
      setMessage("This file is not a valid Guitarbek backup.");
    }
  }
  const options: {
    key: "focused" | "reduceMotion";
    label: string;
  }[] = [
    ...(android
      ? []
      : [{ key: "focused" as const, label: "Start in focused layout" }]),
    { key: "reduceMotion", label: "Reduce motion" },
  ];
  return (
    <section className="page">
      <h1>Settings</h1>
      <fieldset disabled={busy}>
        <h2>App preferences</h2>
        <label className="setting-row">
          Startup page
          <select
            value={settings.startupPage}
            onChange={(e) =>
              change({ startupPage: e.target.value as Settings["startupPage"] })
            }
          >
            <option value="home">Home</option>
            <option value="tuner">Tuner</option>
            <option value="settings">Settings</option>
            {modules.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label className="setting-row">
          Theme
          <select
            value={settings.theme}
            onChange={(e) =>
              change({ theme: e.target.value as Settings["theme"] })
            }
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        {options.map(({ key, label }) => (
          <label className="setting-row" key={key}>
            {label}
            <input
              type="checkbox"
              checked={settings[key]}
              onChange={(e) => change({ [key]: e.target.checked })}
            />
          </label>
        ))}
        <h2>Backup</h2>
        <div className="backup-actions">
          <button className="secondary" onClick={download}>
            <Download size={17} /> Export JSON
          </button>
          <button className="secondary" onClick={() => input.current?.click()}>
            <Upload size={17} /> Import JSON
          </button>
        </div>
        <input
          ref={input}
          hidden
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
        <p role="status">{message}</p>
      </fieldset>
      <fieldset disabled={busy || cloud.busy}>
        <h2>Cloud sync</h2>
        <p>
          Sync settings, tunings, metronome presets, and training progress
          across your devices.
        </p>
        {cloud.url ? (
          <>
            <p>{cloud.url}</p>
            <div className="backup-actions">
              <button className="secondary" onClick={() => void runCloudSync()}>
                Sync now
              </button>
              <button className="secondary" onClick={disconnectCloud}>
                Disconnect
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              connectCloud(workerUrl, syncKey);
              if (useCloudSync.getState().url) setSyncKey("");
            }}
          >
            <label className="setting-row">
              Worker URL
              <input
                type="url"
                value={workerUrl}
                onChange={(event) => setWorkerUrl(event.target.value)}
                required
              />
            </label>
            <label className="setting-row">
              Sync key
              <input
                type="password"
                value={syncKey}
                onChange={(event) => setSyncKey(event.target.value)}
                autoComplete="off"
                required
              />
            </label>
            <button className="secondary" type="submit">
              Connect
            </button>
          </form>
        )}
        <p role="status">
          {cloud.busy ? "Syncing settings and progress…" : cloud.message}
        </p>
      </fieldset>
    </section>
  );
}
