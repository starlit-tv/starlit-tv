"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { createRequire } = require("node:module");
const { gunzipSync } = require("node:zlib");
const { arMembers, tarTextEntry } = require("../src/ipk.cjs");

const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 2 && args[0] === "--windows-bundle"));
const app = path.resolve(__dirname, "..");
const bundle = args[1] && path.resolve(args[1]);
const deps = bundle
  ? path.join(bundle, "resources", "app.asar.unpacked", "node_modules")
  : path.join(app, "node_modules");
const executable = bundle ? path.join(bundle, "Starlit TV Installer.exe") : process.execPath;
const manifest = path.join(deps, "@webos-tools", "cli", "package.json");
const cli = createRequire(manifest);
const pkg = JSON.parse(fs.readFileSync(manifest, "utf8"));
assert.equal(pkg.name, "@webos-tools/cli");
assert.equal(pkg.version, "3.2.6");
assert.equal(pkg.scripts?.postinstall, undefined);
assert.ok(fs.existsSync(path.join(path.dirname(manifest), "LICENSE")));
assert.ok(fs.existsSync(path.join(path.dirname(manifest), "STARLIT-REPACK-NOTICE.txt")));
assert.ok(!fs.existsSync(path.join(path.dirname(manifest), "npm-shrinkwrap.json")));

function installed(from, name, version) {
  let dir = path.dirname(from.resolve(name));
  for (;;) {
    const marker = path.join(dir, "package.json");
    if (fs.existsSync(marker)) {
      const found = JSON.parse(fs.readFileSync(marker, "utf8"));
      if (found.name === name) {
        assert.equal(found.version, version, marker);
        assert.ok(path.relative(deps, marker).split(path.sep)[0] !== "..", name + " resolved outside bundled dependencies");
        return createRequire(marker);
      }
    }
    const prior = dir;
    dir = path.dirname(dir);
    assert.notEqual(dir, prior, "Missing package metadata: " + name);
  }
}
const express = installed(cli, "express", "5.3.0");
const parser = installed(cli, "body-parser", "2.4.0");
installed(express, "body-parser", "2.4.0");
installed(express, "proxy-addr", "2.0.8");
installed(express, "qs", "6.16.1");
installed(parser, "qs", "6.16.1");
const glob14 = installed(installed(cli, "rimraf", "6.1.4"), "glob", "14.0.6");
installed(installed(glob14, "minimatch", "11.0.10"), "brace-expansion", "5.0.12");
installed(cli, "tar", "8.1.3");
installed(cli, "terser", "5.51.4");
for (const name of ["combined-stream", "fstream", "temp"]) {
  assert.ok(!Object.hasOwn(pkg.dependencies, name), "Obsolete packager dependency: " + name);
}
assert.ok(!fs.existsSync(path.join(path.dirname(manifest), "lib/tar-filter-pack.js")));

function runCli(command, args, home) {
  const result = spawnSync(executable, [path.join(path.dirname(manifest), pkg.bin[command]), ...args], {
    cwd: home,
    env: { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, XDG_CONFIG_HOME: home,
      ...(bundle ? { ELECTRON_RUN_AS_NODE: "1" } : {}) },
    encoding: "utf8", shell: false, windowsHide: true, timeout: 30_000, maxBuffer: 2 ** 18,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, command + ": " + result.stderr);
  return result.stdout + result.stderr;
}

function verifyPackaging(home) {
  const source = path.join(home, "fixture");
  const output = path.join(home, "output");
  fs.mkdirSync(source);
  fs.mkdirSync(output);
  const appinfo = { id: "app.starlit.fixture", version: "1.0.0", vendor: "Starlit",
    type: "web", main: "index.html", title: "Packaging fixture", icon: "icon.png" };
  fs.writeFileSync(path.join(source, "appinfo.json"), JSON.stringify(appinfo));
  fs.writeFileSync(path.join(source, "index.html"), '<html><body><script src="main.js"></script></body></html>');
  fs.writeFileSync(path.join(source, "main.js"), "function fixture() { return 42; } fixture();");
  fs.writeFileSync(path.join(source, "icon.png"), Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=", "base64"));
  runCli("ares-package", [source, "--outdir", output], home);
  const ipk = path.join(output, "app.starlit.fixture_1.0.0_all.ipk");
  const members = arMembers(fs.readFileSync(ipk));
  assert.equal(members.get("debian-binary").toString(), "2.0\n");
  assert.ok(members.has("control.tar.gz"));
  const archived = JSON.parse(tarTextEntry(gunzipSync(members.get("data.tar.gz")), "appinfo.json"));
  assert.equal(archived.id, appinfo.id);
  assert.equal(archived.version, appinfo.version);
  assert.match(runCli("ares-package", ["--info", ipk], home), /app\.starlit\.fixture/);
  console.log("Verified real LG IPK creation and inspection");
}
const home = fs.mkdtempSync(path.join(os.tmpdir(), "starlit-lg-cli-check-"));
try {
  const commands = ["ares-setup-device", "ares-novacom", "ares-install", "ares-launch", "ares-device"];
  if (!bundle) commands.push("ares-package");
  for (const command of commands) {
    assert.equal(pkg.bin[command], "bin/" + command + ".js");
    const help = runCli(command, ["--help"], home);
    assert.match(help, /usage|help/i, command);
    if (command === "ares-device") assert.match(help, /--system-info/);
  }
  if (!bundle) verifyPackaging(home);
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}
console.log(bundle ? "Verified packaged Windows LG dependency graph and CLI help" : "Verified LG dependency graph and CLI help");
