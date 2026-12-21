import assert from "node:assert/strict";
import { test } from "node:test";
import { RED_START, clear, meshColors, paceColor, pastel } from "./pace.ts";

const hue = (diff: number) => Number(paceColor(diff).slice(4).split(",")[0]);

test("verde fino alla lineetta, poi vira al giallo, giallo pieno a RED_START", () => {
  assert.equal(hue(-30), 142);
  assert.equal(hue(0), 142);
  assert.ok(hue(0.5) < 142 && hue(0.5) > hue(RED_START / 2));
  assert.equal(hue(RED_START), 48);
});

test("oltre RED_START vira al rosso, rosso pieno a 2 x RED_START", () => {
  assert.ok(hue(RED_START + 1) < 48 && hue(RED_START + 1) > 0);
  assert.equal(hue(RED_START * 2), 0);
  assert.equal(hue(80), 0);
});

test("a inizio finestra senza consumo e' verde", () => {
  assert.equal(hue(0), 142);
});

test("mesh: tre tinte vicine, senza uscire dal cerchio dei colori", () => {
  assert.deepEqual(meshColors(paceColor(RED_START * 2)), ["hsl(0, 84%, 60%)", "hsl(28, 90%, 62%)", "hsl(336, 90%, 50%)"]);
});

test("pastello: stessa tinta, luminosita' vicina al bianco", () => {
  assert.equal(pastel("hsl(142, 69%, 45%)"), "hsl(142, 69%, 77%)");
});

test("trasparente: stessa tinta, alfa zero", () => {
  assert.equal(clear("hsl(142, 69%, 77%)"), "hsla(142, 69%, 77%, 0)");
});

test("contrastRatio: light text on calm green is too weak, dark text is fine", async () => {
  const { contrastRatio, paceColor } = await import("./pace.ts");
  const green = paceColor(-10);
  assert.ok((contrastRatio("#e5e5e5", green) ?? 99) < 4.5);
  assert.ok((contrastRatio("#14141a", green) ?? 0) >= 4.5);
  assert.equal(contrastRatio("transparent", green), null);
});
