import { readDeckxInput, validateDeckxEntries } from "./deckx-utils.mjs";

const [input] = process.argv.slice(2);

if (!input) {
  console.error("Usage: node scripts/validate-deckx.mjs <source-folder-or-file.deckx>");
  process.exit(2);
}

const entries = await readDeckxInput(input);
const report = validateDeckxEntries(entries);
const errorCount = report.findings.filter((finding) => finding.severity === "error").length;
const warningCount = report.findings.filter((finding) => finding.severity === "warning").length;

console.log(
  JSON.stringify(
    {
      ok: report.ok,
      input,
      manifestPath: report.manifestPath,
      deckId: report.manifest?.id ?? null,
      slides: Array.isArray(report.manifest?.slides) ? report.manifest.slides.length : 0,
      notesCoverage: report.notesCoverage,
      errorCount,
      warningCount,
      findings: report.findings,
    },
    null,
    2,
  ),
);

if (!report.ok) {
  process.exit(1);
}
