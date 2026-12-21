import type {
  PluginButton,
  PluginButtonIconProps,
  PluginButtonRegistration,
  PluginClientContext,
} from "@getpaseo/plugin/client";
import { useRpc, useTranslation } from "@getpaseo/plugin/client";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import type { PluginText } from "@getpaseo/plugin";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Platform, View } from "react-native";
import { contrastRatio, formatRemaining, meshColors, paceColor, paceFor } from "../shared/pace";
import { paintReportRpc, ritmoConfigGetRpc, ritmoUsageRpc } from "../shared/contract";
import { messages } from "./i18n";
import { MeshFill } from "./MeshFill";
import { paintNativePill, type PillFrame } from "./native";
import { RitmoView } from "./RitmoView";
import { setPillRefresh } from "./pillRefresh";
import { periodLetter, pickFooterWindow, windowTag } from "./useRitmo";
import { paintPill, PILL_TEXT } from "./web";

// Pillola sopra il box della chat di ogni agente: "63% 3d 4h" (rimanente e tempo al rinnovo della finestra
// scelta nella schermata, la stessa della riga in fondo alla sidebar). Al tocco apre la vista completa
// in un Modal, che sui telefoni Paseo mostra come bottom sheet.
// Pillole imperative (addComposerPill) perché l'app 0.18.2 non ha addComposerPillItem:
// una registrazione per agente, seguendo l'elenco agenti come l'esempio local-plugin.
// Il comportamento è "action", non "popover": l'app disegna una freccetta su ogni pillola
// popover o menu, e l'utente non la vuole. Il Modal lo monta il componente icona della pillola
// (l'unico pezzo di React dentro la pillola) e si apre con lo store qui sotto.
const REFRESH_MS = 60_000;
const PILL_ID = "usage-left";

type PillState = { iconSvg: string | null; color: string | null; openAgentId: string | null };
let state: PillState = { iconSvg: null, color: null, openAgentId: null };
const listeners = new Set<() => void>();
function setState(patch: Partial<PillState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getState = () => state;

function ProviderIcon({ svg, size, color }: { svg: string | null; size: number; color: string }) {
  return svg ? <Icon icon={{ svg }} size={size} color={color} /> : <Icon name="Gauge" size={size} color={color} />;
}

/**
 * Icona della pillola, che colora in pastello TUTTA la pillola: sul web aggiunge un fondo al pulsante
 * (client/web.ts), sui telefoni toglie il ritaglio allo slot dell'icona e disegna il mesh da qui
 * (client/native.ts). Se nessuna delle due strade riesce, il mesh resta in un tondino.
 */
function PaceIcon({ color, iconSvg, size, fallback }: { color: string | null; iconSvg: string | null; size: number; fallback: string }) {
  const anchor = useRef<View>(null);
  const report = useRpc(paintReportRpc);
  const reportRef = useRef(report);
  reportRef.current = report;
  const [painted, setPainted] = useState(false);
  // Telefono: il testo ha il colore che l'app da' al bottone (props.color, lo stesso del bottone "N subagent"
  // accanto: segue tema chiaro e scuro). Il fondo verde pieno solo se quel testo vi resta leggibile (contrasto >= 4.5);
  // altrimenti la pillola ha l'aspetto della gemella (fondo e bordo dell'app) e il verde resta nel tondino dell'icona.
  const native = Platform.OS !== "web";
  const solid = !native || (color !== null && (contrastRatio(fallback, color) ?? 0) >= 4.5);
  const textColor = native ? fallback : PILL_TEXT;
  const nativeFrame = useNativeFrame(anchor, color, native ? fallback : PILL_TEXT, native && solid);
  const frame = solid ? nativeFrame : null;
  useLayoutEffect(() => {
    const undo = color ? paintPill(anchor.current, meshColors(color), (message) => { reportRef.current({ report: message.slice(0, 500) }).catch(() => {}); }) : null;
    setPainted(undo !== null);
    return () => undo?.();
  }, [color]);
  const orb = color && !painted && !frame;
  return (
    <View ref={anchor} collapsable={false} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {color && frame ? (
        <View pointerEvents="none" style={{ position: "absolute", left: frame.left, top: frame.top }}>
          <MeshFill width={frame.width} height={frame.height} color={color} />
        </View>
      ) : null}
      {orb ? (
        <View style={{ position: "absolute" }}>
          <MeshFill width={16} height={16} color={color} />
        </View>
      ) : null}
      {/* View propria con zIndex: il logo resta sopra il fondo. */}
      <View style={{ zIndex: 1 }}>
        <ProviderIcon svg={iconSvg} size={orb ? 10 : size} color={!color ? fallback : orb ? PILL_TEXT : textColor} />
      </View>
    </View>
  );
}

/** Solo telefoni: riapplica ogni secondo, perche' un ridisegno dell'app puo' rimettere il ritaglio. */
function useNativeFrame(anchor: RefObject<View | null>, color: string | null, textColor: string | null, fill: boolean): PillFrame | null {
  const report = useRpc(paintReportRpc);
  const [frame, setFrame] = useState<PillFrame | null>(null);
  useEffect(() => {
    if (Platform.OS === "web" || !color) return;
    let lastReport = "";
    const apply = () => {
      const result = paintNativePill(anchor.current, fill ? textColor : null);
      setFrame((current) => (JSON.stringify(current) === JSON.stringify(result.frame) ? current : result.frame));
      if (lastReport !== result.report) {
        lastReport = result.report;
        report({ report: `${Platform.OS} ${result.report}`.slice(0, 500) }).catch(() => {});
      }
    };
    const first = setTimeout(apply, 100);
    const timer = setInterval(apply, 1_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [anchor, color, fill, textColor, report]);
  return color ? frame : null;
}

function PillIcon(props: PluginButtonIconProps) {
  const { t } = useTranslation(messages);
  const { iconSvg, color, openAgentId } = useSyncExternalStore(subscribe, getState, getState);
  const agentId = props.context === "agent" ? props.agentId : null;
  return (
    <>
      <PaceIcon color={color} iconSvg={iconSvg} size={props.size} fallback={props.color} />
      <Modal
        title={t("screen.title")}
        open={agentId !== null && openAgentId === agentId}
        onOpenChange={(open) => {
          if (!open) setState({ openAgentId: null });
        }}
      >
        <Modal.Content>
          <RitmoView theme={props.theme} layout={props.layout} embedded />
        </Modal.Content>
      </Modal>
    </>
  );
}

export function contributeComposerPill(client: PluginClientContext): () => void {
  // App più vecchie senza pillole: niente pillola, il resto del plugin continua a funzionare.
  if (typeof client.addComposerPill !== "function") return () => {};

  const pills = new Map<string, PluginButtonRegistration<PluginText>>();
  const lifetime = new AbortController();
  let stopped = false;
  let label: PluginText = "…";

  const register = (agent: { id: string; workspaceId?: string | null }) => {
    if (stopped || !agent.workspaceId || pills.has(agent.id)) return;
    const agentId = agent.id;
    const button: PluginButton<PluginText> = {
      title: messages.message("footer.title"),
      icon: PillIcon,
      label,
      behavior: { kind: "action", onPress: () => setState({ openAgentId: agentId }) },
    };
    pills.set(agentId, client.addComposerPill({ id: PILL_ID, workspaceId: agent.workspaceId, agentId, button }));
  };
  const unregister = (agentId: string) => {
    pills.get(agentId)?.remove();
    pills.delete(agentId);
  };

  const refresh = async () => {
    try {
      const [usage, config] = await Promise.all([
        client.rpc(ritmoUsageRpc, {}),
        client.rpc(ritmoConfigGetRpc, {}),
      ]);
      const choice = pickFooterWindow(usage.providers, config.config, "pill");
      const remaining = choice?.window.remainingPct ?? null;
      label =
        choice && remaining !== null
          ? `${periodLetter(choice.window) ? `${periodLetter(choice.window)}: ` : ""}${Math.round(remaining)}% ${
              // Tempo che manca al rinnovo; la durata della finestra ("7d") solo se non c'è la data.
              choice.window.resetsAt
                ? formatRemaining(choice.window.resetsAt, Date.now())
                : windowTag(choice.window)
            }`
          : messages.message("common.noData");
      const win = choice?.window;
      const pace =
        win && win.usedPct !== null
          ? paceFor(Math.max(0, win.usedPct), win.durationSec ?? 0, win.resetsAt, Date.now())
          : null;
      // L'etichetta della pillola la colora l'app: il colore del ritmo va nel tondino dell'icona.
      setState({
        iconSvg: choice?.provider.iconSvg ?? null,
        color:
          pace && pace.diffPct !== null && pace.elapsedPct !== null
            ? paceColor(pace.diffPct)
            : null,
      });
    } catch {
      // Lettura fallita: resta l'ultima etichetta buona, si riprova al giro dopo.
      return;
    }
    if (stopped) return;
    for (const pill of pills.values()) pill.update({ label });
  };

  setPillRefresh(() => void refresh());
  void refresh();
  const timer = setInterval(() => void refresh(), REFRESH_MS);

  void client.paseo.agents
    .list({ subscribe: {}, signal: lifetime.signal })
    .then(({ subscription }) => {
      subscription.subscribe({
        snapshot: ({ entries }) => {
          for (const pill of pills.values()) pill.remove();
          pills.clear();
          for (const { agent } of entries) register(agent);
        },
        update: (message) => {
          if (message.type !== "agent_update") return;
          const update = message.payload;
          if (update.kind === "remove") unregister(update.agentId);
          else register(update.agent);
        },
      });
      return undefined;
    })
    .catch((error: unknown) => {
      if (!stopped) console.error("[usage-pace] agent observation failed", error);
    });

  return () => {
    stopped = true;
    setPillRefresh(null);
    clearInterval(timer);
    lifetime.abort();
    for (const pill of pills.values()) pill.remove();
    pills.clear();
    setState({ openAgentId: null });
  };
}
