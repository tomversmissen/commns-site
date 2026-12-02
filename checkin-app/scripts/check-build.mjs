// Runs after `vite build`. Fails the build if the fake backend or a third party URL ended up in the bundle.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const dist = new URL("../dist/", import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    statSync(p).isDirectory() ? walk(p) : files.push(p);
  }
})(dist);

const problems = [];
for (const f of files) {
  if (!/\.(js|css|html)$/.test(f)) continue;
  const text = readFileSync(f, "utf8");
  if (text.includes("__COMMNS_MOCK_BACKEND__")) problems.push(`${f}: contains the mock backend`);
  for (const host of ["fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net", "unpkg.com"]) {
    if (text.includes(host)) problems.push(`${f}: references ${host}`);
  }
}

if (problems.length) {
  console.error("Build check failed:\n" + problems.join("\n"));
  process.exit(1);
}
console.log(`Build check ok (${files.length} files, no mock backend, no third party hosts).`);
