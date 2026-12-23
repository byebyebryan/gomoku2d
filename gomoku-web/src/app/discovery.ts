import { useEffect } from "react";

import pages from "./public_pages.json";

const origin = "https://gomoku2d.byebyebryan.com";
type Opening = "game" | "guide" | "rules" | "developer";
const openings = new Map<string, Opening>([
  ["/", "game"],
  ["/guide/", "guide"],
  ["/rules/", "rules"],
  ["/dev/", "developer"],
]);

type Signals = Navigator & { globalPrivacyControl?: boolean };
type PrivacyWindow = Window & { doNotTrack?: string };
type Prerender = Document & { prerendering?: boolean };

function send(code: Opening | "new-game") {
  if (!import.meta.env.PROD || import.meta.env.BASE_URL !== "/" ||
      location.origin !== origin || window.top !== window ||
      (navigator as Signals).globalPrivacyControl || navigator.doNotTrack === "1" ||
      (window as PrivacyWindow).doNotTrack === "1" || (document as Prerender).prerendering) return;
  try {
    void fetch("https://yupu-events.byebyebryan.com/api/event", {
      method: "POST", body: code, keepalive: true, credentials: "omit",
      referrerPolicy: "no-referrer", redirect: "error",
    }).catch(() => {});
  } catch { /* Blocked requests must never interrupt play. */ }
}

// No board, account or route arguments can cross the game boundary.
export function countNewGame() {
  if (/^\/match\/local\/?$/.test(location.pathname)) send("new-game");
}

function setTag(name: string, content?: string) {
  const attr = name.startsWith("og:") ? "property" : "name";
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
  if (!content) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attr, name);
    document.head.append(element);
  }
  element.content = content;
}

// Keep server-built social metadata in sync after a client-side transition.
// Page components continue to own localized document titles.
export function updateHead(path: string) {
  const page = pages.find(item => item.path === path);
  const url = page && origin + page.path;
  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (url) {
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = url;
  } else canonical?.remove();
  const title = page?.title ?? "Gomoku2D";
  const description = page?.description ?? "Play Gomoku and Renju in your browser.";
  setTag("description", description);
  setTag("og:title", title);
  setTag("og:description", description);
  setTag("og:url", url);
  setTag("twitter:title", title);
  setTag("twitter:description", description);
  setTag("robots", page ? "index,follow" : "noindex,nofollow");
}

export function useDiscovery(pathname: string) {
  const path = pathname.endsWith("/") ? pathname : pathname + "/";
  useEffect(() => {
    updateHead(path);
    const code = openings.get(path);
    if (!code) return;
    const visit = () => send(code);
    if ((document as Prerender).prerendering) {
      document.addEventListener("prerenderingchange", visit, { once: true });
      return () => document.removeEventListener("prerenderingchange", visit);
    }
    visit();
  }, [path]);
}
