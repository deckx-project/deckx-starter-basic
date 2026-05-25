import { zipSync } from "fflate";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { readSourceFolder, validateDeckxEntries } from "./deckx-utils.mjs";

const [sourceFolder, outputFile] = process.argv.slice(2);

if (!sourceFolder || !outputFile) {
  console.error("Usage: node scripts/pack-deckx.mjs <source-folder> <output.deckx>");
  process.exit(2);
}

const entries = await readSourceFolder(sourceFolder);
const report = validateDeckxEntries(entries);

if (!report.ok) {
  console.error(JSON.stringify({ ok: false, findings: report.findings }, null, 2));
  process.exit(1);
}

const sortedEntries = Object.fromEntries(
  Object.entries(entries).sort(([left], [right]) => left.localeCompare(right)),
);
const packed = zipSync(sortedEntries, { level: 9, mtime: new Date("1980-01-01T00:00:00Z") });
await mkdir(path.dirname(outputFile), { recursive: true });
await writeFile(outputFile, packed);

console.log(
  JSON.stringify(
    {
      ok: true,
      source: sourceFolder,
      output: outputFile,
      files: Object.keys(sortedEntries).length,
      notesCoverage: report.notesCoverage,
    },
    null,
    2,
  ),
);
