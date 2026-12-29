import { DAYS, dayOf, realOf, FEATURED, type Day, type DayCtx } from "@/data/days";
import { CHARACTER_TEMPLATES } from "@/data/character-templates";
import type { AvatarLook } from "@/data/avatar-options";
import type { AppState, Answer } from "./state";

export const meName = (s: AppState) => s.name?.trim() || "Tú";
export const isBoss = (s: AppState) => s.role === "creadora" || s.cloudRole === "owner";
export const dayCtx = (s: AppState): DayCtx => ({ s, get winner() { return winner(s); } });
export function resolve<T>(v: T | ((c: DayCtx) => T), s: AppState): T {
  return typeof v === "function" ? (v as (c: DayCtx) => T)(dayCtx(s)) : v;
}
export const optionsOf = (s: AppState, d: Day): string[] => (d.options ? resolve(d.options, s) : []);

const answerList = (value: Answer): string[] => Array.isArray(value) ? value.map(String) : [
  value !== null && typeof value === "object"
    ? ("message" in value ? value.message : "filename" in value ? value.filename : "")
    : String(value),
];
const memberName = (s: AppState, id: string) => s.cloudMembers.find((m) => m.user_id === id)?.display_name;
const answerRows = (s: AppState, n: number) => s.cloudReady ? s.cloudAnswers.filter((a) => a.day_n === n) : [];

export function tally(s: AppState, n: number): Record<string, string[]> {
  const t: Record<string, string[]> = {};
  optionsOf(s, dayOf(n)).forEach((option) => (t[option] = []));
  if (s.recapTallies?.[n]) {
    Object.entries(s.recapTallies[n]).forEach(([option, count]) => { t[option] = Array.from({ length: count }, () => ""); });
    return t;
  }
  const add = (value: Answer, name: string) => answerList(value).forEach((option) => { if (t[option]) t[option].push(name); });
  if (s.cloudReady) {
    answerRows(s, n).forEach((row) => { const name = memberName(s, row.member_id); if (name) add(row.value, name); });
  } else {
    const mine = s.r[n];
    if (mine !== undefined) add(mine, meName(s));
  }
  return t;
}
export function topOf(s: AppState, n: number): string {
  const t = tally(s, n);
  let best = "", count = 0;
  for (const option of Object.keys(t)) if (t[option].length > count) { best = option; count = t[option].length; }
  return best;
}
export const votes = (s: AppState, n: number) => topOf(s, n) ? tally(s, n)[topOf(s, n)]?.length ?? 0 : 0;
export const winner = (s: AppState): number | null => {
  const value = parseInt(topOf(s, 3), 10);
  return Number.isFinite(value) ? value : null;
};
export const weekday = (n: number) => ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][new Date(2026, 11, n).getDay()];
export function adventDayAt(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  const year = part("year"), month = part("month"), day = part("day");
  if (year < 2026 || (year === 2026 && month < 12)) return 0;
  if (year > 2026 || month > 12) return 24;
  return Math.min(day, 24);
}
export const adventDayToday = () => adventDayAt(new Date());
export const dateKnown = (s: AppState) => s.sim >= 4;
export const placeKnown = (s: AppState) => s.sim >= 15;

export const PMIN = 5000;
export const PMAX = 100000;
export const PRESETS: [number, number, string][] = [[5000, 20000, "Hasta $20.000"], [20000, 50000, "$20.000 a $50.000"], [50000, 100000, "Más de $50.000"]];
export const thousands = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const money = (n: number) => "$" + thousands(n);
export function ranges(s: AppState): [number, number][] {
  const parse = (value: Answer): [number, number] | null => Array.isArray(value) && value.length >= 2 && typeof value[0] === "number" && typeof value[1] === "number" ? [value[0], value[1]] : null;
  if (s.cloudReady) return answerRows(s, 9).map((a) => parse(a.value)).filter((v): v is [number, number] => !!v);
  const own = s.r[9];
  const value = own === undefined ? null : parse(own);
  return value ? [value] : [];
}
export const budgetMax = (s: AppState): number | null => {
  const values = ranges(s).map((range) => range[1]);
  return values.length ? Math.min(...values) : null;
};

export function isDone(s: AppState, d: Day): boolean {
  if (d.type === "draw") return !!s.draw;
  const local = s.r[d.n];
  const value = local !== undefined ? local : s.cloudReady ? s.cloudAnswers.find((a) => a.day_n === d.n && a.member_id === s.cloudMemberId)?.value : undefined;
  return Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== "";
}
export const missingActivities = (s: AppState): number[] => DAYS.filter((d) => !isDone(s, d)).map((d) => d.n);
export const unlocked = (s: AppState, d: Day) => d.n <= s.sim;
export type DayStatus = "locked" | "open" | "today" | "done";
export function dayStatus(s: AppState, d: Day): DayStatus {
  if (!unlocked(s, d)) return "locked";
  return isDone(s, d) ? "done" : d.n === s.sim ? "today" : "open";
}
export const STATUS_LABEL: Record<DayStatus, string> = { locked: "Cerrada", open: "Por responder", today: "La de hoy", done: "Respondida" };

/** Participantes que realmente guardaron una respuesta en esta dinámica. */
export function responded(s: AppState, d: Day): string[] {
  if (s.cloudReady) return [...new Set(answerRows(s, d.n).map((a) => memberName(s, a.member_id)).filter((n): n is string => !!n))];
  return s.r[d.n] !== undefined ? [meName(s)] : [];
}
export const canEdit = (s: AppState, d: Day) => unlocked(s, d) && (isBoss(s) || d.n === s.sim || !isDone(s, d));
export function editNote(s: AppState, d: Day) {
  if (!canEdit(s, d)) return "cerró a las 12 de la noche";
  if (d.n === s.sim) return "puede cambiarla hasta las 12 de la noche";
  return isBoss(s) ? "cada ventanita se cambia hasta las 12 de la noche de su día" : "ya pasó, pero aún puede responder";
}

export const myLook = (s: AppState): AvatarLook => ({ ...s.av, templateId: s.characterId || s.av.templateId || CHARACTER_TEMPLATES[0].id, face: s.face || null });
export const lookOf = (s: AppState, name: string): AvatarLook => {
  const member = s.cloudMembers.find((v) => v.display_name === name);
  if (member) return { ...s.av, templateId: member.character_id, face: member.face_data };
  if (name === meName(s)) return myLook(s);
  return { ...s.av, templateId: CHARACTER_TEMPLATES[0].id, face: null };
};
export const everyone = (s: AppState) => s.cloudReady
  ? [...new Set(s.cloudMembers.map((m) => m.display_name).filter(Boolean))]
  : (s.name?.trim() ? [s.name.trim()] : []);

export interface PhotoItem { src?: string; by: string; day?: number; vid?: boolean; play?: boolean }
export function answerText(value: Answer): string {
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value)) return value.map(String).join(", ");
  return "message" in value ? value.message : value.filename;
}
export function personalYearAnswers(s: AppState): { memberId: string; name: string; value: string }[] {
  if (s.cloudReady) return s.cloudAnswers
    .filter((answer) => answer.day_n === 1 && typeof answer.value === "string")
    .flatMap((answer) => {
      const member = s.cloudMembers.find((item) => item.user_id === answer.member_id);
      return member ? [{ memberId: member.user_id, name: member.display_name, value: answer.value as string }] : [];
    });
  const value = s.r[1];
  return typeof value === "string" ? [{ memberId: s.cloudMemberId || "local", name: meName(s), value }] : [];
}
export const featOptions = (s: AppState, n: number) => responded(s, dayOf(n));
export function featOf(s: AppState, n: number) {
  const options = featOptions(s, n);
  return options.includes(s.feat[n]) ? s.feat[n] : options[0] || "";
}
const answerFor = (s: AppState, n: number, name: string): Answer | undefined => {
  if (s.cloudReady) return answerRows(s, n).find((a) => memberName(s, a.member_id) === name)?.value;
  return name === meName(s) ? s.r[n] : undefined;
};
export function personalAnswer(s: AppState, n: number, memberId = s.cloudMemberId || "local"): string | undefined {
  if (s.cloudReady) {
    const value = answerRows(s, n).find((answer) => answer.member_id === memberId)?.value;
    return typeof value === "string" ? value : undefined;
  }
  const value = s.r[n];
  return typeof value === "string" ? value : undefined;
}
export function answerEntries(s: AppState, n: number): { memberId: string; name: string; value: string }[] {
  if (s.cloudReady) return answerRows(s, n).flatMap((answer) => {
    const name = memberName(s, answer.member_id);
    return name && typeof answer.value === "string"
      ? [{ memberId: answer.member_id, name, value: answer.value }]
      : [];
  });
  const value = s.r[n];
  return typeof value === "string" ? [{ memberId: s.cloudMemberId || "local", name: meName(s), value }] : [];
}
export function featText(s: AppState, n: number): [string, string] {
  const name = featOf(s, n), value = name ? answerFor(s, n, name) : undefined;
  return [name, value === undefined ? "" : answerList(value).join(", ")];
}
export function featPhoto(s: AppState, n: number): PhotoItem {
  const by = featOf(s, n), value = by ? answerFor(s, n, by) : undefined;
  return { ...(typeof value === "string" && /^data:image\//i.test(value) ? { src: value } : {}), by, day: n };
}
export const allPhotos = (s: AppState, n: number): PhotoItem[] => {
  const rows = s.cloudReady
    ? answerRows(s, n).flatMap((a) => {
        const by = memberName(s, a.member_id);
        return by && typeof a.value === "string" && /^data:image\//i.test(a.value) ? [{ src: a.value, by, day: n }] : [];
      })
    : typeof s.r[n] === "string" && /^data:image\//i.test(s.r[n] as string) ? [{ src: s.r[n] as string, by: meName(s), day: n }] : [];
  return rows;
};
export function retoPhotos(s: AppState): PhotoItem[] {
  const out: PhotoItem[] = [];
  [2, 7, 19, 22].filter((n) => n <= s.sim).forEach((n) => out.push(...allPhotos(s, n)));
  return out;
}
export { FEATURED };

export function placeParts(p: string): [string, string] {
  p = String(p || "").trim();
  let m = p.match(/^casa de (.+)$/i);
  if (m) return ["en casa de", m[1]];
  m = p.match(/^(la finca|el apartamento|el apto|la casa|el patio|la terraza) de (.+)$/i);
  if (m) return ["en " + m[1].toLowerCase() + " de", m[2]];
  if (/^(donde|en) /i.test(p)) return ["", p];
  return ["en", p.replace(/^(La|El|Los|Las) /, (a) => a.toLowerCase())];
}
export function planLine(s: AppState) {
  const [pre, place] = placeParts(topOf(s, 15));
  return [topOf(s, 12), pre, place].filter(Boolean).join(" ");
}

export function derange(names: string[]): Record<string, string> {
  const all = [...new Set(names.filter(Boolean))];
  if (all.length < 2) return {};
  const shuffled = all.slice();
  for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  if (shuffled.some((name, i) => name === all[i])) return derange(all);
  return Object.fromEntries(all.map((name, i) => [name, shuffled[i]]));
}
export const secretGiver = (s: AppState) => (s.drawP ? Object.keys(s.drawP).find((k) => s.drawP![k] === meName(s)) : undefined);

export type NextInfo = { kind: "open"; d: Day } | { kind: "wait"; d: Day } | { kind: "end" };
export function nextInfo(s: AppState, n: number): NextInfo {
  const open = DAYS.find((x) => x.n > n && unlocked(s, x) && !isDone(s, x));
  if (open) return { kind: "open", d: open };
  if (s.sim < 24) return { kind: "wait", d: dayOf(s.sim + 1) };
  return { kind: "end" };
}
export function untilMidnight() {
  const now = new Date(); const m = new Date(now); m.setHours(24, 0, 0, 0);
  const t = Math.max(0, Math.floor((m.getTime() - now.getTime()) / 1000));
  const p = (v: number) => String(v).padStart(2, "0");
  return p(Math.floor(t / 3600)) + ":" + p(Math.floor((t % 3600) / 60)) + ":" + p(t % 60);
}
export const normWord = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export const videoLocked = (s: AppState) => s.sim < 24;
export const giftWatchKey = (s: AppState) => `${s.cloudRoomId || s.room}:${s.cloudMemberId || s.name || "local"}`;
export const hasWatchedGift = (s: AppState) => s.watchedGiftFor === giftWatchKey(s);
export { realOf };
