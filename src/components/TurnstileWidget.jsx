"use client";

import { useEffect, useRef } from "react";

const TURNSTILE_SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let turnstileLoadPromise = null;

export function getTurnstileSiteKey() {
  return (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();
}

function loadTurnstileScript() {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser only"));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileLoadPromise) return turnstileLoadPromise;

  turnstileLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${TURNSTILE_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(window.turnstile));
      existing.addEventListener("error", () => reject(new Error("Failed to load Turnstile")));
      return;
    }

    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Turnstile unavailable after script load"));
    };
    script.onerror = () => {
      turnstileLoadPromise = null;
      reject(new Error("Failed to load Turnstile script"));
    };
    document.head.appendChild(script);
  });

  return turnstileLoadPromise;
}

export default function TurnstileWidget({
  onToken,
  onExpire,
  onError,
  resetSignal = 0,
  theme = "auto",
  size = "normal",
  className = "",
}) {
  const siteKey = getTurnstileSiteKey();
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const callbacksRef = useRef({ onToken, onExpire, onError });
  callbacksRef.current = { onToken, onExpire, onError };

  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let active = true;

    loadTurnstileScript()
      .then((turnstile) => {
        if (!active || !containerRef.current || !turnstile) return;
        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme,
          size,
          callback: (token) => callbacksRef.current.onToken?.(token),
          "expired-callback": () => {
            callbacksRef.current.onToken?.("");
            callbacksRef.current.onExpire?.();
          },
          "error-callback": () => {
            callbacksRef.current.onToken?.("");
            callbacksRef.current.onError?.();
          },
        });
      })
      .catch(() => {
        if (active) callbacksRef.current.onError?.();
      });

    return () => {
      active = false;
      if (widgetIdRef.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup error
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, theme, size]);

  useEffect(() => {
    if (!resetSignal || widgetIdRef.current === null || typeof window === "undefined" || !window.turnstile) {
      return;
    }
    try {
      window.turnstile.reset(widgetIdRef.current);
      callbacksRef.current.onToken?.("");
    } catch {
      // ignore reset error
    }
  }, [resetSignal]);

  if (!siteKey) return null;

  return <div ref={containerRef} className={className} data-testid="turnstile-widget" />;
}
