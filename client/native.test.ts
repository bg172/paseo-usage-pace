import assert from "node:assert/strict";
import { test } from "node:test";
import { paintNativePill } from "./native.ts";

interface TestNode {
  parentElement: TestNode | null;
  children: TestNode[];
  writes: Record<string, unknown>[];
  getBoundingClientRect(): { x: number; y: number; width: number; height: number };
  setNativeProps(props: { style: Record<string, unknown> }): void;
}
function node(x: number, y: number, width: number, height: number): TestNode {
  return {
    parentElement: null,
    children: [],
    writes: [] as Record<string, unknown>[],
    getBoundingClientRect: () => ({ x, y, width, height }),
    setNativeProps(props: { style: Record<string, unknown> }) { this.writes.push(props.style); },
  };
}
function nest(child: ReturnType<typeof node>, parent: ReturnType<typeof node>) {
  child.parentElement = parent;
  parent.children.push(child);
  return parent;
}

test("iPhone 0.21 extra icon wrappers do not hide the full pill background", () => {
  const anchor = node(225, 727, 14, 14);
  const inner = nest(anchor, node(225, 727, 14, 14));
  const slot = nest(inner, node(224, 726, 16, 16));
  const pill = nest(slot, node(212, 718, 112, 32));
  const label = node(248, 727, 64, 14);
  nest(label, pill);
  const result = paintNativePill(anchor, "#14141a");
  assert.deepEqual(result.frame, { left: -13, top: -9, width: 112, height: 32 });
  assert.deepEqual(inner.writes, [{ overflow: "visible" }]);
  assert.deepEqual(slot.writes, [{ overflow: "visible" }]);
  assert.deepEqual(label.writes, [{ color: "#14141a" }]);
});

test("older native hierarchy still paints the pill", () => {
  const anchor = node(20, 20, 16, 16);
  const slot = nest(anchor, node(20, 20, 16, 16));
  nest(slot, node(8, 12, 104, 32));
  assert.equal(paintNativePill(anchor, "black").frame?.width, 104);
});

test("missing pill never expands the mesh onto the composer", () => {
  const anchor = node(20, 20, 14, 14);
  const slot = nest(anchor, node(20, 20, 16, 16));
  const composer = nest(slot, node(0, 0, 390, 180));
  assert.equal(paintNativePill(anchor, "black").frame, null);
  assert.deepEqual(slot.writes, []);
  assert.deepEqual(composer.writes, []);
});

test("a 22 px pill is still found and takes the height of the neighbouring subagent button", () => {
  const anchor = node(127, 675, 14, 14);
  const slot = nest(anchor, node(126, 674, 16, 16));
  const pill = nest(slot, node(118, 672, 128, 22));
  const row = nest(pill, node(16, 672, 237, 22));
  const button = node(16, 672, 100, 32);
  button.parentElement = row;
  row.children.push(button);
  const result = paintNativePill(anchor, "#14141a");
  assert.deepEqual(result.frame, { left: -9, top: -3, width: 128, height: 32 });
  assert.deepEqual(pill.writes[0], { height: 32, minHeight: 32, borderRadius: 16 });
  // Ordine: la pillola passa a sinistra (x 16) e il bottone scorre a destra della sua larghezza (128) piu' lo spazio (2).
  assert.deepEqual(pill.writes[1], { transform: [{ translateX: -102 }] });
  assert.deepEqual(button.writes, [{ transform: [{ translateX: 130 }] }]);
});
