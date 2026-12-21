// Calcolo del ritmo di consumo. Funzioni pure: nessuna rete, nessun DOM, nessun React Native.
// Non producono testo per l'utente: le frasi le scrive il client con le traduzioni (client/i18n.ts).

export interface PaceResult {
  /** Dove dovresti essere se consumassi in modo uniforme nella finestra, da 0 a 100. Null senza resetsAt. */
  elapsedPct: number | null;
  /** Percentuale usata meno elapsedPct. Negativa o zero vuol dire in vantaggio. */
  diffPct: number | null;
}

const NONE: PaceResult = { elapsedPct: null, diffPct: null };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Eccesso sul ritmo (punti percentuali della finestra) da cui il colore comincia a virare al rosso:
 * 20 minuti sulla finestra da 5 ore (20/300). Vale lo stesso rapporto per le altre finestre
 * (es. circa 11 ore su 7 giorni).
 */
export const RED_START = (20 / 300) * 100;

/**
 * Colore del consumo rispetto al ritmo lineare (richiesta dell'utente, 6 dicembre 2026):
 * verde finche' non supera la lineetta; appena la supera comincia a diventare giallo, giallo pieno
 * a RED_START punti di eccesso; oltre comincia a diventare rosso, rosso pieno a 2 x RED_START.
 * Si interpola la tinta (HSL), cosi' i passaggi restano saturi.
 */
/** Mesh animato nella pillola della sessione: spento (richiesta dell'utente, 21 dicembre 2026: «effetto luminoso»), resta il fondo pastello piatto. */
export const PILL_GLOW = false;

const GREEN_HUE = 142;
// Un solo verde per sidebar, schermata e pillola (richiesta dell'utente, 21 dicembre 2026).
const GREEN = { sat: 64, light: 38 };

export function paceColor(diffPct: number): string {
  const green = GREEN;
  if (diffPct <= 0) return `hsl(${GREEN_HUE}, ${green.sat}%, ${green.light}%)`;
  if (diffPct <= RED_START) {
    const t = diffPct / RED_START;
    return `hsl(${Math.round(GREEN_HUE - t * (GREEN_HUE - 48))}, ${Math.round(green.sat + t * (96 - green.sat))}%, ${Math.round(green.light + t * (53 - green.light))}%)`;
  }
  const t = clamp((diffPct - RED_START) / RED_START, 0, 1);
  return `hsl(${Math.round(48 - t * 48)}, ${Math.round(96 - t * 12)}%, ${Math.round(53 + t * 7)}%)`;
}

/** Versione pastello di un colore hsl(): la luminosita' si avvicina al bianco, come il color-mix del web. */
export function pastel(color: string): string {
  const [hue, saturation, light] = color.slice(4, -1).split(",").map((part) => Number.parseFloat(part)) as [number, number, number];
  return `hsl(${hue}, ${saturation}%, ${Math.round(100 - (100 - light) * 0.42)}%)`;
}

/** Lo stesso colore hsl() del tutto trasparente: un gradiente verso 'transparent' sporcherebbe la tinta. */
export function clear(color: string): string {
  return color.replace("hsl(", "hsla(").replace(/\)$/, ", 0)");
}

/** Tre tinte vicine per il mesh gradient: il colore del ritmo, una verso il verde, una verso il rosso. */
export function meshColors(color: string): [string, string, string] {
  const hue = Number(color.slice(4).split(",")[0]);
  // Le macchie vicine seguono la saturazione del colore (verde calmo = macchie calme), al massimo 90%.
  const sat = Math.min(90, Number.parseFloat(color.split(",")[1] ?? "90") + 10);
  const at = (shift: number, light: number) => `hsl(${(hue + shift + 360) % 360}, ${sat}%, ${light}%)`;
  return [color, at(28, 62), at(-24, 50)];
}

export function paceFor(
  usedPct: number,
  durationSec: number,
  resetsAt: string | null,
  nowMs: number,
): PaceResult {
  if (!resetsAt || durationSec <= 0) return NONE;
  const resetMs = Date.parse(resetsAt);
  if (Number.isNaN(resetMs)) return NONE;
  const remainingSec = (resetMs - nowMs) / 1000;
  const elapsedPct = clamp(((durationSec - remainingSec) / durationSec) * 100, 0, 100);
  return { elapsedPct, diffPct: usedPct - elapsedPct };
}

/**
 * Tempo mancante al reset in forma abbreviata universale, per esempio "5d 13h", "1h 50m" o "12m".
 * Scelta: d, h, m valgono in tutte le lingue, quindi non servono traduzioni per le unita.
 */
export function formatRemaining(resetsAt: string, nowMs: number): string {
  const resetMs = Date.parse(resetsAt);
  if (Number.isNaN(resetMs)) return "";
  const totalMin = Math.max(0, Math.floor((resetMs - nowMs) / 60000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const minutes = totalMin % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/** Colore CSS (#rgb, #rrggbb, rgb(), rgba(), hsl()) in [r,g,b] 0-255, oppure null se non lo capisce. */
export function parseColor(input: string): [number, number, number] | null {
  const text = input.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/.exec(text);
  if (hex) {
    const h = hex[1] as string;
    const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
  }
  const nums = (text.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  if (text.startsWith("rgb") && nums.length >= 3) return [nums[0] as number, nums[1] as number, nums[2] as number];
  if (text.startsWith("hsl") && nums.length >= 3) {
    const h = (((nums[0] as number) % 360) + 360) % 360;
    const s = (nums[1] as number) / 100;
    const l = (nums[2] as number) / 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return [f(0), f(8), f(4)];
  }
  return null;
}

const luminance = ([r, g, b]: [number, number, number]) => {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/** Rapporto di contrasto WCAG tra due colori CSS, oppure null se uno non si legge. */
export function contrastRatio(a: string, b: string): number | null {
  const ca = parseColor(a);
  const cb = parseColor(b);
  if (!ca || !cb) return null;
  const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
