import { useSyncExternalStore } from "react";

export const CONSENT_KEY = "ml-arena-cookie-consent";
export const ANALYTICS_CONSENT = "metrika";
export const WEBVISOR_CONSENT = "metrika-webvisor";
const CHANGE_EVENT = "ml-arena:cookie-consent";
export const COOKIE_SETTINGS_EVENT = "ml-arena:cookie-settings";
let sessionChoice = null;

export function readCookieConsent() {
  if (sessionChoice !== null) return sessionChoice;
  try {
    return window.localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
}

export function setCookieConsent(value) {
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
    sessionChoice = null;
  } catch {
    sessionChoice = value;
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: value }));
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
}

function subscribe(notify) {
  const onStorage = (event) => {
    if (event.key === CONSENT_KEY || event.key === null) {
      sessionChoice = null;
      notify();
    }
  };
  window.addEventListener(CHANGE_EVENT, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCookieConsent() {
  return useSyncExternalStore(subscribe, readCookieConsent, () => null);
}
