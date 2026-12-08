"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// ─── Storage keys ────────────────────────────────────────────────────────────

const KEY_SNOOZE  = "pwa-remind-after";        // "Not now" → hide for a while
const KEY_SESSION = "pwa-dismissed-session";   // × → hide for this visit only
const SNOOZE_MS   = 3 * 24 * 60 * 60 * 1000;   // 3 days

// Older versions stored sticky flags that hid the prompt forever, even after
// the app was uninstalled. Installation state is now detected live instead.
const LEGACY_KEYS = ["pwa-installed", "pwa-dismissed"];

// ─── Detection helpers ───────────────────────────────────────────────────────

/**
 * True when the page is running inside the installed app (not a browser tab).
 * Works across Chromium, Firefox, Edge and iOS Safari.
 */
function isRunningStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    // iOS Safari sets this when launched from the Home Screen
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

/**
 * Chromium-only: asks the browser whether this PWA is installed on the device,
 * even when the site is opened in a normal tab. Needs `related_applications`
 * in the manifest. Returns false where unsupported.
 */
async function isInstalledViaRelatedApps(): Promise<boolean> {
  if (!("getInstalledRelatedApps" in navigator)) return false;
  try {
    const apps = await (
      navigator as Navigator & {
        getInstalledRelatedApps: () => Promise<unknown[]>;
      }
    ).getInstalledRelatedApps();
    return apps.length > 0;
  } catch {
    return false;
  }
}

function clearLegacyFlags(): void {
  try {
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch { /* storage may be unavailable */ }
}

function isDismissedThisSession(): boolean {
  try {
    return sessionStorage.getItem(KEY_SESSION) === "1";
  } catch {
    return false;
  }
}

function dismissForSession(): void {
  try {
    sessionStorage.setItem(KEY_SESSION, "1");
  } catch { /* storage may be unavailable */ }
}

function isIOSDevice(): boolean {
  const ua = navigator.userAgent;
  return (
    /iPhone|iPad|iPod/i.test(ua) ||
    // iPadOS 13+ reports itself as a Mac
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  );
}

function isSnoozed(): boolean {
  try {
    const until = localStorage.getItem(KEY_SNOOZE);
    return until !== null && Date.now() < Number(until);
  } catch {
    return false;
  }
}

function snooze(): void {
  try {
    localStorage.setItem(KEY_SNOOZE, String(Date.now() + SNOOZE_MS));
  } catch { /* storage may be unavailable */ }
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    clearLegacyFlags();

    // Opened from the installed app — never prompt.
    if (isRunningStandalone()) return;

    let cancelled = false;
    const suppressed = () => isSnoozed() || isDismissedThisSession();

    // Hide straight away once the app is installed or launched as an app.
    const hide = () => {
      setDeferredPrompt(null);
      setVisible(false);
    };

    // Chromium fires `beforeinstallprompt` only when the PWA is NOT installed
    // (and is installable), so it is the "not installed" signal. Listen right
    // away: it can fire very early and is missed if we attach late.
    const onBeforeInstall = (e: Event) => {
      e.preventDefault(); // stop the mini-infobar; we show our own prompt
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      isInstalledViaRelatedApps().then((installed) => {
        if (cancelled || installed || suppressed()) return;
        setVisible(true);
      });
    };

    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const onDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) hide();
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", hide);
    standaloneQuery.addEventListener("change", onDisplayModeChange);

    // iOS Safari has no install event and can't tell a browser tab whether the
    // app is on the Home Screen, so show the hint whenever we're not in the app.
    const iosTimer =
      isIOSDevice() && !suppressed()
        ? window.setTimeout(() => {
            setIsIOS(true);
            setVisible(true);
          }, 1500)
        : undefined;

    return () => {
      cancelled = true;
      window.clearTimeout(iosTimer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", hide);
      standaloneQuery.removeEventListener("change", onDisplayModeChange);
    };
  }, []);

  // ── Actions ────────────────────────────────────────────────────────────────

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    // The event can only be used once, whatever the outcome.
    setDeferredPrompt(null);
    setVisible(false);
    if (outcome === "dismissed") dismissForSession();
  }

  function handleSnooze() {
    snooze();
    setVisible(false);
  }

  function handleDismiss() {
    dismissForSession();
    setVisible(false);
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Install Heritage Cooperative app"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-sm animate-in slide-in-from-bottom-4 fade-in duration-300"
    >
      <div className="relative flex flex-col gap-3 rounded-2xl border border-sage-100 bg-white/95 px-4 py-4 shadow-xl shadow-sage-900/10 backdrop-blur-md dark:border-sage-900/40 dark:bg-zinc-900/95">
        {/* Close (×) — hides for this visit only */}
        <button
          onClick={handleDismiss}
          aria-label="Close install prompt"
          className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
        >
          <X size={14} strokeWidth={2.5} />
        </button>

        {/* Icon + text */}
        <div className="flex items-center gap-3 pr-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sage-600 shadow-md shadow-sage-600/30">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="16" height="20" x="4" y="2" rx="2" ry="2" />
              <path d="M9 22V12h6v10" />
              <path d="M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01" />
            </svg>
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Heritage Cooperative
            </p>

            {isIOS ? (
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Tap{" "}
                <Share
                  className="inline-block align-text-bottom text-sage-600"
                  size={12}
                  strokeWidth={2}
                  aria-label="Share"
                />{" "}
                then{" "}
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Add to Home Screen
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Install for a faster, offline-ready experience
              </p>
            )}
          </div>
        </div>

        {/* Buttons */}
        <div className="flex gap-2">
          {!isIOS && (
            <button
              onClick={handleInstall}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sage-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sage-600/40 transition-colors hover:bg-sage-700 active:scale-95"
            >
              <Download size={14} strokeWidth={2.5} aria-hidden="true" />
              Install
            </button>
          )}
          <button
            onClick={handleSnooze}
            className="flex flex-1 items-center justify-center rounded-xl border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-50 active:scale-95 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
