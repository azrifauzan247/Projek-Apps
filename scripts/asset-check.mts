// Halang gambar/fail besar dibenamkan sebagai base64 dalam HTML/kod (membazir token bila Claude membaca fail).
// Simpan aset sebagai fail berasingan dan rujuk dengan src="nama.webp".
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const MAX = 10_000; // aksara base64
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = ["public", "src"].flatMap(walk).filter((f) => /\.(html|js|ts|tsx|css)$/.test(f));
let fail = 0;
for (const f of files) {
  for (const m of readFileSync(f, "utf8").matchAll(/data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+/g)) {
    if (m[0].length > MAX) { fail++; console.log(`  GAGAL: ${f} ada base64 ${m[0].length} aksara; pindahkan ke fail berasingan`); }
  }
}
console.log(fail ? `Aset: ${fail} gagal` : "Aset: tiada base64 besar");
process.exit(fail ? 1 : 0);
