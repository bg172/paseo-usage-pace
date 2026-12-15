import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, win32 } from "node:path";

export type PaseoCommand = { bin: string; prefix: string[]; electron?: boolean };

// Windows ships the CLI inside the desktop app. Execute the same runner as
// resources/bin/paseo.cmd, without cmd.exe or shell interpolation.
export function paseoCommands(
  platform = process.platform,
  executable = process.execPath,
  env = process.env,
  exists: (path: string) => boolean = existsSync,
): PaseoCommand[] {
  if (platform !== "win32") {
    return [join(homedir(), ".local", "bin", "paseo"), "/opt/homebrew/bin/paseo", "/usr/local/bin/paseo", "paseo"]
      .map((bin) => ({ bin, prefix: [] }));
  }
  const commands: PaseoCommand[] = [];
  const addDesktop = (root: string) => {
    const bin = win32.join(root, "Paseo.exe");
    const runner = win32.join(root, "resources", "app.asar.unpacked", "dist", "daemon", "node-entrypoint-runner.js");
    const cli = win32.join(root, "resources", "app.asar", "node_modules", "@getpaseo", "cli", "dist", "index.js");
    if (exists(bin) && exists(runner)) {
      commands.push({ bin, prefix: ["--disable-warning=DEP0040", runner, "node-script", cli], electron: true });
    }
  };
  // In a plugin worker process.execPath is the desktop's actual executable.
  addDesktop(win32.dirname(executable));
  if (env.PASEO_CLI) addDesktop(win32.resolve(win32.dirname(env.PASEO_CLI), "..", ".."));
  for (const dir of (env.PATH ?? env.Path ?? "").split(";").filter(Boolean)) {
    addDesktop(win32.resolve(dir, "..", ".."));
    const cli = win32.join(dir, "node_modules", "@getpaseo", "cli", "dist", "index.js");
    if (exists(cli)) {
      // npm's .cmd shim cannot be launched with execFile. Run its JS entrypoint.
      commands.push({ bin: executable, prefix: [cli], electron: /paseo\.exe$/i.test(executable) });
    }
    const bin = win32.join(dir, "paseo.exe");
    if (exists(bin)) commands.push({ bin, prefix: [] });
  }
  if (!commands.length) commands.push({ bin: "paseo", prefix: [] });
  return commands.filter((command, i, all) => all.findIndex((other) =>
    other.bin === command.bin && other.prefix.join("\0") === command.prefix.join("\0")) === i);
}
