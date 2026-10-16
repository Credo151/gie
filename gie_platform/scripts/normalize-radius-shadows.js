/**
 * Normalise border-radius → 4px (sauf cercles 50%) et supprime les box-shadow.
 * CSS uniquement — ne pas toucher aux fichiers JSX/JS.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..", "src");

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (entry.name.endsWith(".css")) files.push(full);
  }
  return files;
}

function normalizeCss(content) {
  let out = content;

  out = out.replace(/box-shadow:\s*[^;]+;/g, "box-shadow: none;");

  out = out.replace(/,\s*box-shadow\s+[\d.]+s\s+[^,;)]+/gi, "");
  out = out.replace(/box-shadow\s+[\d.]+s\s+[^,;)]+,\s*/gi, "");
  out = out.replace(/transition:\s*box-shadow\s+[^;]+;/g, "");

  out = out.replace(
    /border-radius:\s*(?!50%)([^;]+);/g,
    (match, value) => {
      const v = value.trim();
      if (v === "4px" || v === "0" || v === "0px") return match;
      if (/var\(--Radius-bloc/i.test(v)) return "border-radius: var(--Radius-bloc);";
      return "border-radius: 4px;";
    },
  );

  return out;
}

for (const file of walk(root)) {
  const raw = fs.readFileSync(file, "utf8");
  const next = normalizeCss(raw);
  if (next !== raw) fs.writeFileSync(file, next);
}

console.log("CSS: radius 4px + shadows removed");
