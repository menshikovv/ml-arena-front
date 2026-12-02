import { matchRoutes } from "react-router-dom";

export const SITE_ORIGIN = "https://mlarena.ru";
const TAG_URL = "https://mc.yandex.ru/metrika/tag.js";
const WEBVISOR_PATHS = new Set(["/", "/blog", "/competitions", "/duels", "/rating", "/pricing"]);
const PUBLIC_PATHS = new Set(["/", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password"]);
const ROUTES = [
  "/", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password",
  "/terms", "/privacy", "/help", "/contacts", "/contacts/cooperation", "/cooperation",
  "/blog", "/blog/:slug", "/companies", "/support",
  "/competitions", "/competitions/invites/accept", "/competitions/community/create",
  "/competitions/:id/:section?", "/duels", "/duels/matchmaking", "/duels/history", "/duels/rating",
  "/duels/challenges/:attemptId", "/duels/:id/:stage?", "/rating", "/rating/methodology",
  "/leaderboard", "/ml-passport", "/profile", "/profile/me", "/profile/:id", "/profile/edit",
  "/pricing", "/company/dashboard", "/admin",
].map((path) => ({ path }));

const COMPETITION_TABS = new Set(["overview", "data", "submit", "leaderboard", "rules", "discussion"]);
const SAFE_LOGIN_TARGETS = new Set(ROUTES
  .map(({ path }) => path)
  .filter((path) => !path.includes(":")));
const LANDING_GOALS = new Map([
  ["/login", "landing_login_click"],
  ["/competitions", "landing_competitions_click"],
  ["/duels", "landing_duels_click"],
  ["/rating", "landing_rating_click"],
  ["/ml-passport", "landing_passport_click"],
  ["/blog", "landing_blog_click"],
]);

export function metrikaCounterId(value) {
  const id = typeof value === "string" ? value.trim() : "";
  return /^[1-9]\d{0,14}$/.test(id) ? Number(id) : null;
}

export function metrikaPage(location, authenticated = false) {
  if (location.origin !== SITE_ORIGIN) return null;
  const pathname = location.pathname.replace(/\/+$/, "") || "/";
  if (!/^\/[a-z\d._/-]*$/i.test(pathname)) return null;
  const match = matchRoutes(ROUTES, { pathname })?.[0];
  const route = match?.route.path;
  if (!authenticated && !PUBLIC_PATHS.has(route)) return null;
  if (location.hash && !(route === "/pricing" && location.hash === "#premium-includes")) return null;
  if (location.search) {
    const entries = [...new URLSearchParams(location.search)];
    if (entries.length !== 1) return null;
    const [[key, value]] = entries;
    const safeRedirect = route === "/login" && key === "return_to" && SAFE_LOGIN_TARGETS.has(value);
    const safeSection = route === "/competitions" && key === "section" && value === "community";
    if (!safeRedirect && !safeSection) return null;
  }
  if (route === "/competitions/:id/:section?") {
    const section = match.params.section?.toLowerCase();
    return section && COMPETITION_TABS.has(section) ? `/competitions/detail/${section}` : "/competitions/detail";
  }
  if (route === "/duels/:id/:stage?") return "/duels/match";
  if (route === "/duels/challenges/:attemptId") return "/duels/challenges/attempt";
  if (route === "/profile/:id") return "/profile/member";
  if (route === "/blog/:slug") return "/blog/article";
  return route ?? "/404";
}

export function metrikaGoal(page, href) {
  if (!page || !href) return null;
  let url;
  try {
    url = new URL(href, SITE_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== SITE_ORIGIN) return null;
  if (page === "/") return LANDING_GOALS.get(url.pathname) ?? null;
  if (page === "/blog" && /^\/blog\/[^/]+\/?$/.test(url.pathname)) return "blog_article_click";
  return null;
}

export function createMetrikaClient(browser, counterId, currentView) {
  let script = null;
  let loaded = false;
  let watching = false;
  let runningMode = null;
  let previousKey = null;
  let previousPath = null;

  function call(method, ...args) {
    try {
      if (typeof browser.ym !== "function") return false;
      browser.ym(counterId, method, ...args);
      return true;
    } catch {
      return false;
    }
  }

  function stop() {
    watching = false;
    if (runningMode !== null) call("destruct");
    runningMode = null;
    previousKey = null;
    previousPath = null;
  }

  function sync() {
    const view = currentView();
    if (!counterId || !view) {
      stop();
      return;
    }
    watching = true;
    if (!loaded) {
      if (script) return;
      browser.ym ??= function (...args) { (browser.ym.a ??= []).push(args); };
      browser.ym.l ??= Date.now();
      script = browser.document.createElement("script");
      script.async = true;
      script.src = TAG_URL;
      script.referrerPolicy = "no-referrer";
      script.onload = () => { loaded = true; if (watching) sync(); };
      script.onerror = () => { script.remove(); script = null; };
      browser.document.head.appendChild(script);
      return;
    }
    const webvisor = Boolean(view.replay && WEBVISOR_PATHS.has(view.path));
    if (runningMode !== webvisor) {
      if (runningMode !== null) call("destruct");
      runningMode = null;
      if (call("init", {
        defer: true,
        trackLinks: false,
        clickmap: false,
        webvisor,
        ecommerce: false,
        trackHash: false,
        disableYtm: true,
        sendTitle: false,
        accurateTrackBounce: false,
      })) runningMode = webvisor;
    }
    if (runningMode !== null && view.key !== previousKey) {
      const referer = previousPath ? SITE_ORIGIN + previousPath : SITE_ORIGIN + "/";
      if (call("hit", SITE_ORIGIN + view.path, { referer, title: view.path })) {
        previousKey = view.key;
        previousPath = view.path;
      }
    }
  }

  function trackLink(href) {
    const view = currentView();
    const goal = metrikaGoal(view?.path, href);
    if (runningMode !== null && view?.key === previousKey && goal) call("reachGoal", goal);
  }

  return { sync, stop, trackLink };
}
