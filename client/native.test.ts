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
  assert.deepEqual(result.frame, { left: -13, top: -9, width: 112, height: 22 });
  assert.deepEqual(pill.writes, [{ height: 22, minHeight: 0, paddingTop: 0, paddingBottom: 2, justifyContent: "center", alignItems: "center", paddingLeft: 6, paddingRight: 6, columnGap: 4 }, { marginTop: 0, marginBottom: 0 }]);
  assert.deepEqual(inner.writes, [{ overflow: "visible" }]);
  assert.deepEqual(slot.writes, [{ overflow: "visible" }]);
  assert.deepEqual(label.writes, [{ color: "#14141a", lineHeight: 16, includeFontPadding: false, textAlignVertical: "center", marginTop: 0, marginBottom: 0 }]);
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
