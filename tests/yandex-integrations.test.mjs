import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { yandexWebmasterPlugin } from "../scripts/yandex-webmaster.mjs";
import {
  SITE_ORIGIN,
  createMetrikaClient,
  metrikaCounterId,
  metrikaGoal,
  metrikaPage,
} from "../src/lib/yandex-metrika.js";

const page = (path, authenticated = true) => metrikaPage(new URL(path, SITE_ORIGIN), authenticated);

test("the counter ID and route policy accept only known production values", () => {
  assert.equal(metrikaCounterId("12345678"), 12345678);
  for (const id of ["", "0", "1e8", "123;1", "<script>"]) assert.equal(metrikaCounterId(id), null);
  assert.equal(page("/"), "/");
  assert.equal(page("/blog", false), null);
  assert.equal(page("/blog"), "/blog");
  assert.equal(page("/login?return_to=%2Fblog", false), "/login");
  assert.equal(page("/login?return_to=%2Fadmin", false), "/login");
  assert.equal(page("/admin"), "/admin");
  assert.equal(page("/profile/someone"), "/profile/member");
  assert.equal(page("/duels/private-match/round"), "/duels/match");
  assert.equal(page("/duels/challenges/private-attempt"), "/duels/challenges/attempt");
  assert.equal(page("/blog/some-post"), "/blog/article");
  assert.equal(page("/competitions/some-id/discussion"), "/competitions/detail/discussion");
  assert.equal(page("/competitions/some-id/some-sensitive-value"), "/competitions/detail");
  assert.equal(page("/competitions?section=community"), "/competitions");
  assert.equal(page("/pricing#premium-includes"), "/pricing");
  assert.equal(page("/unknown/some-route"), "/404");
  assert.equal(page("/unknown/some-route", false), null);
  for (const path of [
    "/reset-password?token=private", "/competitions/invites/accept?token=private",
    "/login?return_to=%2Fblog&token=private", "/login?email=private%40example.org",
    "/login?return_to=%2Fcompetitions%3Finvite%3Dprivate", "/verify-email?email=private%40example.org",
    "/blog?query=private", "/blog/%70rivate", "/#private",
    "https://preview.mlarena.ru/", "http://mlarena.ru/", "http://localhost:5173/",
  ]) assert.equal(page(path), null, path);
});

test("analytics recognizes each app route without logging dynamic parameters", async () => {
  const app = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
  const routes = [...app.matchAll(/<Route path="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(routes.length > 30);
  for (const route of routes) {
    const path = route === "*" ? "/not-a-route" : route.replace(/\/:\w+\?*/g, "/example-param");
    const tracked = page(path);
    assert.ok(tracked, route);
    assert.equal(tracked === "/404", route === "*", route);
    assert.ok(!tracked.includes("example-param"), route);
  }
});

test("goals are fixed identifiers, never URLs, slugs or input", () => {
  assert.equal(metrikaGoal("/", "/login?return_to=private"), "landing_login_click");
  assert.equal(metrikaGoal("/", "/competitions"), "landing_competitions_click");
  assert.equal(metrikaGoal("/blog", "/blog/post-slug"), "blog_article_click");
  assert.equal(metrikaGoal("/blog", "https://example.test/blog/post-slug"), null);
  assert.equal(metrikaGoal("/login", "/competitions"), null);
});

test("consent, SPA views, replay boundaries, and revocation configure one live counter", () => {
  const scripts = [];
  const calls = [];
  const browser = {
    document: {
      createElement: () => ({}),
      head: { appendChild: (element) => scripts.push(element) },
    },
    ym: (...args) => calls.push(args),
  };
  let view = null;
  const counter = createMetrikaClient(browser, 123, () => view);
  counter.sync();
  assert.equal(scripts.length, 0);
  view = { path: "/", key: "/", replay: false };
  counter.sync();
  counter.sync();
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, "https://mc.yandex.ru/metrika/tag.js");
  assert.equal(scripts[0].referrerPolicy, "no-referrer");
  assert.deepEqual(calls, []);
  view = null;
  scripts[0].onload();
  assert.deepEqual(calls, []);
  view = { path: "/", key: "/", replay: false };
  counter.sync();
  counter.sync();
  assert.deepEqual(calls.map((entry) => entry[1]), ["init", "hit"]);
  const options = calls[0][2];
  assert.equal(options.defer, true);
  assert.equal(options.webvisor, false);
  assert.equal(options.clickmap, false);
  assert.equal(options.trackLinks, false);
  assert.equal(options.disableYtm, true);
  assert.equal(calls[1][2], SITE_ORIGIN + "/");
  counter.trackLink("/competitions");
  assert.deepEqual(calls[2], [123, "reachGoal", "landing_competitions_click"]);
  view = { path: "/competitions", key: "/competitions", replay: false };
  counter.sync();
  assert.deepEqual(calls[3], [123, "hit", SITE_ORIGIN + "/competitions", { referer: SITE_ORIGIN + "/", title: "/competitions" }]);
  view = { ...view, replay: true };
  counter.sync();
  counter.sync();
  assert.deepEqual(calls.slice(4).map((entry) => entry[1]), ["destruct", "init"]);
  assert.equal(calls[5][2].webvisor, true);
  view = { path: "/profile/member", key: "/profile/private-id", replay: true };
  counter.sync();
  assert.deepEqual(calls.slice(6).map((entry) => entry[1]), ["destruct", "init", "hit"]);
  assert.equal(calls[7][2].webvisor, false);
  assert.equal(calls[8][2], SITE_ORIGIN + "/profile/member");
  view = { ...view, key: "/profile/another-private-id" };
  counter.sync();
  assert.equal(calls[9][2], SITE_ORIGIN + "/profile/member");
  assert.doesNotMatch(JSON.stringify(calls), /private-id/);
  view = null;
  counter.sync();
  counter.trackLink("/login");
  assert.deepEqual(calls[10], [123, "destruct"]);
  assert.equal(calls.length, 11);
});

test("Webvisor masks the document by default, including portals outside the app root", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /<body class="ym-hide-content">/);
});

test("Webmaster relies on static verification markup only when configured", () => {
  assert.deepEqual(yandexWebmasterPlugin("").transformIndexHtml(), []);
  assert.deepEqual(yandexWebmasterPlugin(" AbC123 ").transformIndexHtml(), [{
    tag: "meta", attrs: { name: "yandex-verification", content: "AbC123" }, injectTo: "head",
  }]);
  assert.throws(() => yandexWebmasterPlugin('\"/><script>'));
});

test("only the homepage is listed in the sitemap during closed testing", async () => {
  const sitemap = await readFile(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  const robots = await readFile(new URL("../public/robots.txt", import.meta.url), "utf8");
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]), [SITE_ORIGIN + "/"]);
  assert.match(robots, /^Disallow: \/$/m);
  assert.match(robots, /^Allow: \/\$$/m);
  assert.ok(robots.includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`));
});
