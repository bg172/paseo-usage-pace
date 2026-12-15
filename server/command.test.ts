import assert from "node:assert/strict";
import { test } from "node:test";
import { paseoCommands } from "./command.ts";

test("Windows desktop uses its bundled CLI even without paseo in PATH", () => {
  const root = "C:\\Program Files\\Paseo";
  const [command] = paseoCommands("win32", `${root}\\Paseo.exe`, { PATH: "C:\\Windows\\system32" },
    (path) => path === `${root}\\Paseo.exe` || path === `${root}\\resources\\app.asar.unpacked\\dist\\daemon\\node-entrypoint-runner.js`);
  assert.equal(command.bin, `${root}\\Paseo.exe`);
  assert.equal(command.electron, true);
  assert.equal(command.prefix[2], "node-script");
  assert.equal(command.prefix[3], `${root}\\resources\\app.asar\\node_modules\\@getpaseo\\cli\\dist\\index.js`);
});

test("Windows npm installation runs JS without a shell or .cmd", () => {
  const dir = "C:\\Users\\A & B\\AppData\\Roaming\\npm";
  const cli = `${dir}\\node_modules\\@getpaseo\\cli\\dist\\index.js`;
  const [command] = paseoCommands("win32", "C:\\node\\node.exe", { PATH: dir }, (path) => path === cli);
  assert.deepEqual(command, { bin: "C:\\node\\node.exe", prefix: [cli], electron: false });
});

test("macOS and Linux keep the existing command fallback", () => {
  for (const platform of ["darwin", "linux"] as const) {
    const commands = paseoCommands(platform);
    assert.equal(commands.at(-1)?.bin, "paseo");
    assert.ok(commands.every((command) => command.prefix.length === 0));
  }
});
