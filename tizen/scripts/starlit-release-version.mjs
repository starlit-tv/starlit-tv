import { readFile } from "node:fs/promises";

const tag = process.argv[2];
if (!/^v\d+\.\d+\.\d+$/.test(tag || "")) throw new Error("Expected vMAJOR.MINOR.PATCH");
const version = tag.slice(1);
for (const name of ["package.json", "appinfo.json", "package-lock.json",
  "../tv-installer/package.json", "../tv-installer/package-lock.json", "../tv-setup-server/package.json"]) {
  const value = JSON.parse(await readFile(new URL("../" + name, import.meta.url), "utf8"));
  if (value.version !== version || (value.packages && value.packages[""].version !== version)) {
    throw new Error(name + " does not match release version " + version);
  }
}
console.log("Verified all release manifests: " + version);
