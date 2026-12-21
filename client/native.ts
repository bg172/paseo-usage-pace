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

const describe = (rect: Rect | undefined) =>
  rect ? `${Math.round(rect.x)},${Math.round(rect.y)} ${Math.round(rect.width)}x${Math.round(rect.height)}` : "?";

export function paintNativePill(node: unknown, textColor: string): NativePaint {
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
      if (rect && rect.height >= 24 && rect.height <= 56 && rect.width > own.width + 16 && rect.width <= 320) break;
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
    const slot = wrappers[wrappers.length - 1] ?? anchor;
    const siblings = Array.from(pill.children ?? []);
    for (const sibling of siblings) {
      if (sibling !== slot) sibling.setNativeProps?.({ style: { color: textColor } });
    }
    return {
      frame: { left: rect.x - own.x, top: rect.y - own.y, width: rect.width, height: rect.height },
      report: `${report} painted ${Math.round(rect.width)}x${Math.round(rect.height)} figli ${siblings.length}`,
    };
  } catch (error) {
    return { frame: null, report: `errore ${error instanceof Error ? error.message : String(error)}` };
  }
}
