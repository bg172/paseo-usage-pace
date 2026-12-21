import { Platform } from "react-native";
import { PILL_GLOW } from "../shared/pace";

// SOLO WEB (app desktop e browser): dipinge l'INTERA pillola con un mesh gradient animato.
// L'API dei plugin fino a Paseo 0.19.1 lascia disegnare solo l'icona 16x16, quindi qui si risale
// dal nodo della nostra icona al pulsante che la contiene e gli si aggiunge un fondo. Dipende dal
// DOM dell'app: se il pulsante non si trova si torna null e resta il tondino. Sui telefoni nativi
// non c'e' DOM. Da sostituire con addComposerPillItem quando esce in un rilascio.

interface DomElement {
  closest(selector: string): DomElement | null;
  querySelectorAll(selector: string): ArrayLike<DomElement>;
  contains(other: DomElement): boolean;
  parentElement: DomElement | null;
  children: ArrayLike<DomElement>;
  getBoundingClientRect(): { width: number; height: number };
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  prepend(child: DomElement): void;
  appendChild(child: DomElement): void;
  remove(): void;
  className: string;
  id: string;
  textContent: string;
  style: { setProperty(name: string, value: string, priority?: string): void; removeProperty(name: string): void };
}

interface DomDocument {
  head: DomElement;
  createElement(tag: string): DomElement;
  getElementById(id: string): DomElement | null;
}

const STYLE_ID = "usage-pace-pill-style";
const ATTR = "data-usage-pace-pill";
const MESH = "usage-pace-mesh";
// Fondo pastello (chiaro, mai pieno ne' scuro): ogni colore e' mescolato con il bianco.
export const PILL_TEXT = "#14141a";
// Dimensioni: nessuna sovrascrittura. Sul web la pillola resta grande come il bottone "N subagent" accanto (design originale);
// l'assottigliamento per il telefono vive solo in native.ts.
const pastel = (index: number) => `color-mix(in srgb,var(--c${index}) 42%,white)`;

// Tre macchie con durate diverse (7, 9 e 11 secondi): il disegno non si ripete mai uguale.
const CSS = `
[${ATTR}]{position:relative;isolation:isolate;overflow:hidden}
[${ATTR}]>:not(.${MESH}),[${ATTR}]>:not(.${MESH}) *{color:${PILL_TEXT}!important}
[${ATTR}][style*="--up-fs"]>:not(.${MESH}),[${ATTR}][style*="--up-fs"]>:not(.${MESH}) *{font-size:var(--up-fs)!important}
.${MESH}{position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:inherit;pointer-events:none;background:${PILL_GLOW ? pastel(0) : "var(--c0)"}}
.${MESH}>i{position:absolute;width:70%;height:170%;border-radius:50%;filter:blur(7px);will-change:transform}
.${MESH}>i:nth-child(1){background:${pastel(1)};left:-20%;top:-90%;animation:usage-pace-a 7s ease-in-out infinite alternate}
.${MESH}>i:nth-child(2){background:${pastel(2)};left:45%;top:10%;animation:usage-pace-b 9s ease-in-out infinite alternate}
.${MESH}>i:nth-child(3){background:${pastel(3)};left:10%;top:0;width:55%;animation:usage-pace-c 11s ease-in-out infinite alternate}
@keyframes usage-pace-a{0%{transform:translate(0,0) scale(1)}50%{transform:translate(70%,25%) scale(1.25)}100%{transform:translate(120%,5%) scale(.85)}}
@keyframes usage-pace-b{0%{transform:translate(0,0) scale(1.1)}50%{transform:translate(-75%,-45%) scale(.8)}100%{transform:translate(-110%,-10%) scale(1.3)}}
@keyframes usage-pace-c{0%{transform:translate(0,30%) scale(.9)}50%{transform:translate(80%,-55%) scale(1.2)}100%{transform:translate(-25%,-20%) scale(1)}}
@media (prefers-reduced-motion:reduce){.${MESH}>i{animation:none}}
`;

/** Dipinge la pillola che contiene `node`. Ritorna la pulizia, oppure null se non e' possibile. */
/** Il bottone piu' alto tra i fratelli (salendo fino a 4 livelli: la pillola puo' avere un contenitore proprio). */
function findTwin(pill: DomElement): { twin: DomElement | null; heights: number[]; item: DomElement | null; container: DomElement | null } {
  let from: DomElement = pill;
  for (let depth = 0; depth < 4 && from.parentElement; depth += 1) {
    const parent: DomElement = from.parentElement;
    const found = Array.from(parent.querySelectorAll('button,[role="button"]'))
      .filter((node) => node !== pill && !pill.contains(node) && !node.contains(pill))
      .map((node) => ({ node, height: node.getBoundingClientRect().height, width: node.getBoundingClientRect().width }))
      .filter((item) => item.height > 16 && item.height <= 96 && item.width > 40)
      .sort((x, y) => y.height - x.height)[0];
    if (found) return { twin: found.node, item: from, container: parent, heights: Array.from(parent.querySelectorAll('button,[role="button"]')).filter((n) => n !== pill && !pill.contains(n) && !n.contains(pill)).map((n) => Math.round(n.getBoundingClientRect().height)) };
    from = parent;
  }
  return { twin: null, heights: [], item: null, container: null };
}

export function paintPill(node: unknown, colors: readonly [string, string, string], onReport?: (message: string) => void): (() => void) | null {
  if (Platform.OS !== "web") return null;
  const doc = (globalThis as unknown as { document?: DomDocument }).document;
  const element = node as DomElement | null;
  const pill = typeof element?.closest === "function" ? element.closest('button,[role="button"]') : null;
  if (!doc || !pill) return null;

  let style = doc.getElementById(STYLE_ID);
  if (!style) {
    style = doc.createElement("style");
    style.id = STYLE_ID;
    doc.head.appendChild(style);
  }
  style.textContent = CSS;

  const mesh = doc.createElement("div");
  mesh.className = MESH;
  mesh.setAttribute("aria-hidden", "true");
  // --c0 e' il fondo, le altre tre le macchie (il fondo torna anche come terza macchia).
  [colors[0], colors[1], colors[2], colors[0]].forEach((color, index) => mesh.style.setProperty(`--c${index}`, color));
  if (PILL_GLOW) for (let i = 0; i < 3; i += 1) mesh.appendChild(doc.createElement("i"));
  pill.setAttribute(ATTR, "");
  pill.prepend(mesh);

  // Gemella dei bottoni accanto ("N heartbeat", "N subagent"): altezza, raggio e corpo del testo copiati dal piu'
  // alto, dal bottone reale. Si riapplica ogni secondo perche' l'app puo' ridisegnare il pulsante (e perche' alla
  // prima passata il layout puo' non essere pronto). Se le misure sono gia' uguali non si tocca nulla.
  const OWN = ["height", "min-height", "max-height", "box-sizing", "border-radius", "--up-fs", "align-items", "align-self"];
  const read = (node: DomElement) => (globalThis as unknown as { getComputedStyle?(node: DomElement): { borderRadius: string; fontSize: string; height: string; boxSizing: string; display: string } }).getComputedStyle?.(node);
  let orderedItem: DomElement | null = null;
  let lastSignature = "";
  let lastLogAt = 0;
  const log = (message: string) => {
    const now = Date.now();
    if (!onReport || message === lastSignature || now - lastLogAt < 10_000) return;
    lastSignature = message;
    lastLogAt = now;
    onReport(message);
  };
  const sync = () => {
    const { twin, heights, item, container } = findTwin(pill);
    // Sempre a sinistra della riga: il contenitore diretto della pillola passa davanti con `order:-1` (CSS flex), qualunque
    // sia il numero di bottoni che l'app aggiunge o toglie. Si riapplica ogni secondo; l'ordine DOM di React non si tocca.
    let ordered = "no-row";
    if (item && container) {
      const display = read(container)?.display ?? "";
      if (display.includes("flex")) {
        item.style.setProperty("order", "-1", "important");
        orderedItem = item;
        ordered = "first";
      } else ordered = `not-flex(${display})`;
    }
    const mine = read(pill);
    const own = pill.getBoundingClientRect().height;
    const head = `web pill h=${Math.round(own)} css=${mine?.height ?? "?"} box=${mine?.boxSizing ?? "?"} r=${mine?.borderRadius ?? "?"} fs=${mine?.fontSize ?? "?"} order=${ordered} parentH=${Math.round(pill.parentElement?.getBoundingClientRect().height ?? 0)} cands=[${heights.join(",")}]`;
    if (!twin) return log(`${head} twin=none applied=none (no sibling button found)`);
    const wanted = twin.getBoundingClientRect().height;
    const css = read(twin);
    if (Math.abs(own - wanted) <= 1) return log(`${head} twin=${Math.round(wanted)} applied=none (same height)`);
    // border-box: l'altezza misurata comprende bordo e padding; max-height/align-self: il contenitore non deve ridurla.
    pill.style.setProperty("box-sizing", "border-box", "important");
    pill.style.setProperty("height", `${wanted}px`, "important");
    pill.style.setProperty("min-height", `${wanted}px`, "important");
    pill.style.setProperty("max-height", "none", "important");
    pill.style.setProperty("align-self", "center", "important");
    pill.style.setProperty("align-items", "center", "important");
    if (css?.borderRadius) pill.style.setProperty("border-radius", css.borderRadius, "important");
    if (css?.fontSize) pill.style.setProperty("--up-fs", css.fontSize);
    const after = Math.round(pill.getBoundingClientRect().height);
    log(`${head} twin=${Math.round(wanted)} applied=h${Math.round(wanted)},r=${css?.borderRadius ?? "?"},fs=${css?.fontSize ?? "?"} after=${after}${Math.abs(after - wanted) > 1 ? " NOT-TAKEN" : ""}`);
  };
  sync();
  const timer = setInterval(sync, 1000);

  return () => {
    clearInterval(timer);
    orderedItem?.style.removeProperty("order");
    for (const name of OWN) pill.style.removeProperty(name);
    mesh.remove();
    pill.removeAttribute(ATTR);
  };
}
