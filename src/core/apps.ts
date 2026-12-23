import type { InstalledApp } from "./types";
import { distance, fold } from "./text";

const HIDDEN = /^(uninstall|deinstall|kaldır)\b|\b(faqs?|website|documentation|manuals?|release notes|module docs|support center)\b/i;

/** Başlat menüsündeki kaldırma araçlarını ve web kısayollarını listeden çıkarır. */
export function launchable(apps: InstalledApp[]): InstalledApp[] {
  const seen = new Set<string>();
  return apps.filter((a) => {
    if (!a.name || HIDDEN.test(a.name) || /^https?:/i.test(a.id) || /\.(txt|html?|url)$/i.test(a.id)) return false;
    const key = fold(a.name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function score(query: string, name: string): number {
  if (name === query) return 100;
  const compactQ = query.replace(/ /g, "");
  const compactN = name.replace(/ /g, "");
  if (compactN === compactQ) return 95;
  if (name.startsWith(query + " ")) return 80 - Math.min(20, name.length - query.length) / 2;
  const nameWords = name.split(" ");
  const queryWords = query.split(" ");
  if (queryWords.every((w) => nameWords.includes(w))) return 65 - (nameWords.length - queryWords.length);
  if (query.length >= 4 && compactN.startsWith(compactQ)) return 55;
  if (query.length >= 5 && distance(compactQ, compactN) <= (compactQ.length >= 9 ? 2 : 1)) return 50;
  return 0;
}

/** İsme en çok benzeyen uygulama; emin olunamıyorsa `undefined`. */
export function findApp<T extends { name: string }>(query: string, apps: T[]): T | undefined {
  const q = fold(query);
  if (!q) return undefined;
  let best: T | undefined;
  let bestScore = 0;
  for (const app of apps) {
    const s = score(q, fold(app.name));
    if (s > bestScore) {
      best = app;
      bestScore = s;
    }
  }
  return best;
}

/** Yanında site seçilebilen uygulamalar */
export const isBrowser = (name: string): boolean => /\b(chrome|chromium|firefox|edge|opera|brave|vivaldi|yandex|browser|tarayici)\b/.test(fold(name));

export interface OpenWindow {
  hwnd: string;
  title: string;
  process: string;
  description: string;
}

/**
 * Kapatılacak pencereler. Tarayıcıda "Discord" sekmesi açıkken "Discord'u kapat"
 * tarayıcıyı kapatmamalı; bu yüzden başlık ancak tamamı ya da son parçası eşleşirse sayılır.
 */
export function windowsOf<T extends OpenWindow>(query: string, windows: T[]): T[] {
  const q = fold(query);
  if (!q) return [];
  const byProcess = windows.filter((w) => {
    const names = [w.process, w.description].map(fold).filter(Boolean);
    return names.some((n) => score(q, n) >= 50 || (n.length >= 4 && score(n, q) >= 60));
  });
  if (byProcess.length) return byProcess;
  return windows.filter((w) => {
    // Mağaza uygulamalarının penceresi ortak bir süreçte (ApplicationFrameHost) durur; onları ancak başlık tanıtır.
    if (fold(w.process) === "applicationframehost") return score(q, fold(w.title)) >= 65;
    const parts = w.title.split(/\s[-–—|]\s/);
    return [w.title, parts[parts.length - 1]!].some((t) => score(q, fold(t)) >= 95);
  });
}
