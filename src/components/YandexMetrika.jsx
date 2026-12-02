import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { ANALYTICS_CONSENT, WEBVISOR_CONSENT, readCookieConsent, useCookieConsent } from "@/lib/cookie-consent";
import { SITE_ORIGIN, createMetrikaClient, metrikaCounterId, metrikaPage } from "@/lib/yandex-metrika";

const counterId = import.meta.env.PROD && import.meta.env.MODE === "production"
  ? metrikaCounterId(import.meta.env.VITE_YANDEX_METRIKA_ID)
  : null;

export function isMetrikaConfigured() {
  return Boolean(counterId && typeof window !== "undefined" && window.location.origin === SITE_ORIGIN && window.self === window.top);
}

export function isWebvisorConfigured() {
  return isMetrikaConfigured() && import.meta.env.VITE_YANDEX_WEBVISOR === "true";
}

export default function YandexMetrika() {
  const { pathname, search, hash } = useLocation();
  const { isAuthenticated, authChecked } = useAuth();
  const authenticated = authChecked && isAuthenticated;
  const consent = useCookieConsent();
  const auth = useRef(false);
  const client = useRef(null);

  useLayoutEffect(() => {
    if (!isMetrikaConfigured()) return;
    client.current ??= createMetrikaClient(window, counterId, () => {
      const choice = readCookieConsent();
      if (choice !== ANALYTICS_CONSENT && choice !== WEBVISOR_CONSENT) return null;
      const path = metrikaPage(window.location, auth.current);
      return path && {
        path,
        key: window.location.pathname,
        replay: choice === WEBVISOR_CONSENT && isWebvisorConfigured(),
      };
    });
    const onClick = (event) => {
      if (!event.isTrusted || event.button !== 0 || event.defaultPrevented) return;
      client.current.trackLink(event.target?.closest?.("a[href]")?.href);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      client.current.stop();
    };
  }, []);

  useLayoutEffect(() => {
    auth.current = authenticated;
    client.current?.sync();
  }, [pathname, search, hash, consent, authenticated]);

  return null;
}
