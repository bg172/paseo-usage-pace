// SOLO TELEFONI NATIVI: toglie il ritaglio allo slot dell'icona, cosi' il mesh disegnato dentro
// l'icona puo' coprire l'INTERA pillola. L'app iOS di Paseo (React Native 0.86, nuova architettura)
// espone sui ref le API dei nodi (parentElement, getBoundingClientRect) e setNativeProps. Dipende
// dalla struttura della pillola: se qualcosa non torna si ritorna frame null e resta il tondino.

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface NativeNode {
  parentElement?: NativeNode | null;
  children?: ArrayLike<NativeNode>;
  getBoundingClientRect?(): Rect;
  setNativeProps?(props: { style: Record<string, unknown> }): void;
}

export interface PillFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface NativePaint {
  frame: PillFrame | null;
  /** Cosa si e' trovato, per i log del plugin (nessun dato dell'utente). */
  report: string;
}

// Altezza minima accettata per la pillola. Era 24: una pillola alta 22 (altezza forzata dalle versioni
// precedenti, che setNativeProps lascia sul nodo) non veniva piu' riconosciuta, il fondo verde spariva e il testo
// restava col colore del tema (chiaro/grigio su scuro).
const MIN_PILL_HEIGHT = 16;

const describe = (rect: Rect | undefined) =>
  rect ? `${Math.round(rect.x)},${Math.round(rect.y)} ${Math.round(rect.width)}x${Math.round(rect.height)}` : "?";

// React Native non ha `order`: la pillola va a sinistra con traslazioni orizzontali (pillola a x0, gli altri a seguire).
// Le traslazioni gia' applicate si ricordano per risalire alla posizione di layout (si assume che getBoundingClientRect
// le includa). Ricalcolato ogni secondo, quindi segue i bottoni che l'app aggiunge o toglie.
const shifts = new WeakMap<NativeNode, number>();
const gaps = new WeakMap<NativeNode, number>();
function moveFirst(item: NativeNode, container: NativeNode): string {
  const nodes = Array.from(container.children ?? [])
    .map((node) => {
      const box = node.getBoundingClientRect?.();
      return box && box.width > 0 && box.height > 0 ? { node, box, base: box.x - (shifts.get(node) ?? 0) } : null;
    })
    .filter((entry): entry is { node: NativeNode; box: Rect; base: number } => entry !== null)
    .sort((a, b) => a.base - b.base);
  const mine = nodes.find((entry) => entry.node === item);
  if (!mine || nodes.length < 2) return "alone";
  if (!gaps.has(container)) {
    const [first, second] = nodes as [typeof mine, typeof mine];
    gaps.set(container, Math.max(0, second.base - (first.base + first.box.width)));
  }
  const gap = gaps.get(container) ?? 0;
  const left = (nodes[0] as typeof mine).base;
  let x = left;
  const rest = nodes.filter((entry) => entry !== mine);
  let moved = 0;
  for (const entry of [mine, ...rest]) {
    const shift = x - entry.base;
    x += entry.box.width + gap;
    if (Math.abs(shift - (shifts.get(entry.node) ?? 0)) > 0.5) {
      shifts.set(entry.node, shift);
      entry.node.setNativeProps?.({ style: { transform: [{ translateX: shift }] } });
      moved += 1;
    }
  }
  return `first moved=${moved}`;
}

export function paintNativePill(node: unknown, textColor: string | null): NativePaint {
  try {
    const anchor = node as NativeNode | null;
    const own = anchor?.getBoundingClientRect?.();
    if (!own || own.width > 24 || own.height > 24) return { frame: null, report: "anchor unavailable" };
    // Paseo 0.21 wraps custom icons in several 14/16px views. Find the
    // nearest pill by its bounds instead of assuming exactly two parents.
    const wrappers: NativeNode[] = [];
    const bounds: string[] = [];
    let pill = anchor?.parentElement;
    let rect: Rect | undefined;
    for (let depth = 0; pill && depth < 8; depth += 1) {
      rect = pill.getBoundingClientRect?.();
      bounds.push(describe(rect));
      if (rect && rect.height >= MIN_PILL_HEIGHT && rect.height <= 56 && rect.width > own.width + 16 && rect.width <= 320) break;
      // Do not escape into the composer or another large surface.
      if (rect && (rect.height > 56 || rect.width > 320)) { pill = null; break; }
      wrappers.push(pill);
      pill = pill.parentElement;
      rect = undefined;
    }
    const report = `anchor ${describe(own)} ancestors ${bounds.join(" > ")}`;
    if (!pill || !rect || wrappers.some((node) => typeof node.setNativeProps !== "function")) {
      return { frame: null, report };
    }
    for (const wrapper of wrappers) wrapper.setNativeProps!({ style: { overflow: "visible" } });
    // Gemella del bottone "N subagent" accanto: stessa altezza e ovale pieno, letti dal nodo reale (non costanti).
    // Il fratello piu' alto (sale fino a 3 livelli: la pillola puo' stare in un contenitore proprio).
    let twin: NativeNode | undefined;
    let item: NativeNode | undefined;
    let container: NativeNode | undefined;
    let from: NativeNode = pill;
    for (let depth = 0; depth < 3 && !twin && from.parentElement; depth += 1) {
      const parent: NativeNode = from.parentElement;
      const mine = from;
      const tallest = Array.from(parent.children ?? [])
        .filter((node) => node !== mine)
        .map((node) => ({ node, box: node.getBoundingClientRect?.() }))
        .filter((item): item is { node: NativeNode; box: Rect } => !!item.box && item.box.height >= MIN_PILL_HEIGHT && item.box.height <= 96 && item.box.width > 40)
        .sort((x, y) => y.box.height - x.box.height)[0];
      twin = tallest?.node;
      if (twin) { item = mine; container = parent; }
      from = parent;
    }
    const twinHeight = twin?.getBoundingClientRect?.().height;
    const height = twinHeight ?? rect.height;
    if (twinHeight !== undefined && Math.abs(twinHeight - rect.height) > 0.5) {
      pill.setNativeProps?.({ style: { height: twinHeight, minHeight: twinHeight, borderRadius: twinHeight / 2 } });
    }
    const order = item && container ? moveFirst(item, container) : "no-row";
    const slot = wrappers[wrappers.length - 1] ?? anchor;
    const siblings = Array.from(pill.children ?? []);
    for (const sibling of siblings) {
      if (sibling !== slot && textColor) sibling.setNativeProps?.({ style: { color: textColor } });
    }
    return {
      frame: { left: rect.x - own.x, top: rect.y - own.y, width: rect.width, height },
      report: `${report} painted ${Math.round(rect.width)}x${Math.round(rect.height)} twin ${twinHeight === undefined ? "?" : Math.round(twinHeight)} figli ${siblings.length} order ${order}`,
    };
  } catch (error) {
    return { frame: null, report: `errore ${error instanceof Error ? error.message : String(error)}` };
  }
}
