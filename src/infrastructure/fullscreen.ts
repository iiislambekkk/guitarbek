import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { native } from "./database";

export const android = Capacitor.getPlatform() === "android";
type SafariDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type SafariElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};
export function useFullscreen(training: boolean) {
  const [focused, setFocused] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const doc = document as SafariDocument;
    const changed = () =>
      setFocused(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("webkitfullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("webkitfullscreenchange", changed);
    };
  }, []);
  useEffect(() => {
    if (!android) {
      const doc = document as SafariDocument;
      if (!training && (doc.fullscreenElement || doc.webkitFullscreenElement)) {
        Promise.resolve(
          doc.exitFullscreen
            ? doc.exitFullscreen()
            : doc.webkitExitFullscreen?.(),
        ).catch(() => setNotice("Fullscreen could not be closed."));
      }
      return;
    }
    if (!training) return;
    let active = true;
    setNotice("");
    void native
      .immersive({ enabled: true })
      .then(() => {
        if (active) setFocused(true);
      })
      .catch(() => {
        if (active) setNotice("Fullscreen is unavailable.");
      });
    return () => {
      active = false;
      void native.immersive({ enabled: false }).catch(() => {});
      setFocused(false);
    };
  }, [training]);
  useEffect(() => {
    if (!android) return;
    const listener = App.addListener("backButton", () => {
      const settings = document.querySelector<HTMLDialogElement>(
        "#fretboard-settings[open], #tuning-picker[open], .victory[open], .metro-dialog[open]",
      );
      if (settings) {
        settings.close();
        return;
      }
      if (location.hash.startsWith("#/tools/")) {
        location.hash = "/tools";
        return;
      }
      if (focused) {
        void native.immersive({ enabled: false }).then(() => setFocused(false));
        return;
      }
      if (location.hash !== "#/home") location.hash = "/home";
      else void App.minimizeApp();
    });
    return () => {
      void listener.then((l) => l.remove());
    };
  }, [focused]);
  async function toggle() {
    setNotice("");
    try {
      if (android) {
        await native.immersive({ enabled: !focused });
        setFocused(!focused);
        return;
      }
      const doc = document as SafariDocument;
      const element = doc.documentElement as SafariElement;
      if (focused) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } else if (element.requestFullscreen) await element.requestFullscreen();
      else if (element.webkitRequestFullscreen)
        await element.webkitRequestFullscreen();
      else setNotice("Fullscreen is unavailable in this browser.");
    } catch {
      setNotice("Fullscreen request was declined.");
    }
  }
  return { focused, notice, toggle };
}
