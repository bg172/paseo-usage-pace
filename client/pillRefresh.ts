// Ponte tra il salvataggio della scelta (useRitmo) e la pillola (composerPill): dopo un pin la
// pillola si rilegge subito, senza aspettare il giro di 60 secondi. Modulo a parte per evitare
// l'import circolare composerPill -> RitmoView -> useRitmo.
let handler: (() => void) | null = null;

export function setPillRefresh(next: (() => void) | null): void {
  handler = next;
}

export function triggerPillRefresh(): void {
  handler?.();
}
