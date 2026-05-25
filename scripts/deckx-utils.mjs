import { unzipSync, strFromU8 } from "fflate";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export async function readSourceFolder(folder) {
  const root = path.resolve(folder);
  const files = {};

  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === ".DS_Store") continue;
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(absolute);
        continue;
      }

      if (!entry.isFile()) continue;
      const relative = normalizePackagePath(path.relative(root, absolute));
      files[relative] = new Uint8Array(await readFile(absolute));
    }
  }

  const rootStat = await stat(root);
  if (!rootStat.isDirectory()) {
    throw new Error(`DeckX source must be a directory: ${folder}`);
  }

  await walk(root);
  return files;
}

export async function readDeckxInput(input) {
  const inputStat = await stat(input);
  if (inputStat.isDirectory()) return readSourceFolder(input);

  const bytes = new Uint8Array(await readFile(input));
  return unzipSync(bytes);
}

export function validateDeckxEntries(entries) {
  const findings = [];
  const manifestPath = locateManifest(entries);
  if (!manifestPath) {
    return {
      ok: false,
      manifest: null,
      manifestPath: null,
      findings: [{ severity: "error", path: "manifest.json", message: "Missing manifest.json." }],
    };
  }

  const manifestDir = dirname(manifestPath);
  let manifest = null;

  try {
    manifest = JSON.parse(readTextEntry(entries, manifestPath));
  } catch (error) {
    findings.push({
      severity: "error",
      path: manifestPath,
      message: `manifest.json is not valid JSON: ${error.message}`,
    });
  }

  if (!manifest) {
    return { ok: false, manifest, manifestPath, findings };
  }

  if (manifest.schemaVersion !== "deckx.deck.v1") {
    findings.push({
      severity: "error",
      path: manifestPath,
      message: `Unsupported schemaVersion: ${String(manifest.schemaVersion)}`,
    });
  }

  if (!isNonEmptyString(manifest.id)) {
    findings.push({ severity: "error", path: manifestPath, message: "Deck id is required." });
  }

  if (!isNonEmptyString(manifest.title)) {
    findings.push({ severity: "error", path: manifestPath, message: "Deck title is required." });
  }

  if (!isValidAspectRatio(manifest.aspectRatio)) {
    findings.push({
      severity: "error",
      path: manifestPath,
      message: "Deck aspectRatio must be 16:9, 4:3, or positive width/height.",
    });
  }

  if (!Array.isArray(manifest.slides) || manifest.slides.length === 0) {
    findings.push({ severity: "error", path: manifestPath, message: "Deck slides must be a non-empty array." });
  }

  validateManifestMetadata(manifest.metadata, manifestPath, manifestDir, entries, findings);

  const seenSlideIds = new Set();
  const slides = Array.isArray(manifest.slides) ? manifest.slides : [];
  let notesCount = 0;

  slides.forEach((slide, index) => {
    const label = `slide ${index + 1}`;
    if (!isNonEmptyString(slide?.id)) {
      findings.push({ severity: "error", path: manifestPath, message: `${label} is missing id.` });
    } else if (seenSlideIds.has(slide.id)) {
      findings.push({ severity: "error", path: manifestPath, message: `Duplicate slide id: ${slide.id}` });
    } else {
      seenSlideIds.add(slide.id);
    }

    if (!isNonEmptyString(slide?.source)) {
      findings.push({ severity: "error", path: manifestPath, message: `${label} is missing source.` });
      return;
    }

    const sourcePath = resolvePackagePath(manifestDir, slide.source);
    if (!entries[sourcePath]) {
      findings.push({ severity: "error", path: sourcePath, message: `${label} source file does not exist.` });
    } else {
      validateSafeHtml(readTextEntry(entries, sourcePath), sourcePath, findings);
      validatePackageReferences(readTextEntry(entries, sourcePath), dirname(sourcePath), entries, sourcePath, findings);
    }

    if (isNonEmptyString(slide?.notes)) {
      const notesPath = resolvePackagePath(manifestDir, slide.notes);
      if (!entries[notesPath]) {
        findings.push({ severity: "warning", path: notesPath, message: `${label} notes file does not exist.` });
      } else {
        notesCount += 1;
      }
    } else {
      findings.push({ severity: "warning", path: manifestPath, message: `${label} has no speaker notes.` });
    }
  });

  const cssPath = manifest.theme?.css;
  if (isNonEmptyString(cssPath)) {
    const resolvedCssPath = resolvePackagePath(manifestDir, cssPath);
    if (!entries[resolvedCssPath]) {
      findings.push({ severity: "error", path: resolvedCssPath, message: "Theme CSS file does not exist." });
    } else {
      validateCssReferences(readTextEntry(entries, resolvedCssPath), dirname(resolvedCssPath), entries, resolvedCssPath, findings);
    }
  }

  return {
    ok: findings.every((finding) => finding.severity !== "error"),
    manifest,
    manifestPath,
    findings,
    notesCoverage: {
      total: slides.length,
      withNotes: notesCount,
      missing: Math.max(0, slides.length - notesCount),
    },
  };
}

function validateManifestMetadata(metadata, manifestPath, manifestDir, entries, findings) {
  if (metadata === undefined) return;

  if (!isObject(metadata)) {
    findings.push({ severity: "error", path: manifestPath, message: "Deck metadata must be an object." });
    return;
  }

  [
    "version",
    "description",
    "language",
    "license",
    "homepage",
    "repository",
    "thumbnail",
    "createdAt",
    "updatedAt",
  ].forEach((key) => {
    if (metadata[key] !== undefined && typeof metadata[key] !== "string") {
      findings.push({ severity: "error", path: manifestPath, message: `metadata.${key} must be a string.` });
    }
  });

  if (metadata.tags !== undefined && (!Array.isArray(metadata.tags) || metadata.tags.some((tag) => typeof tag !== "string"))) {
    findings.push({ severity: "error", path: manifestPath, message: "metadata.tags must be an array of strings." });
  }

  if (metadata.authors !== undefined) {
    if (!Array.isArray(metadata.authors)) {
      findings.push({ severity: "error", path: manifestPath, message: "metadata.authors must be an array." });
    } else {
      metadata.authors.forEach((author, index) => {
        if (!isObject(author) || !isNonEmptyString(author.name)) {
          findings.push({ severity: "error", path: manifestPath, message: `metadata.authors[${index}] must include name.` });
        }
      });
    }
  }

  if (metadata.generator !== undefined && (!isObject(metadata.generator) || !isNonEmptyString(metadata.generator.name))) {
    findings.push({ severity: "error", path: manifestPath, message: "metadata.generator must include name." });
  }

  if (metadata.custom !== undefined && !isObject(metadata.custom)) {
    findings.push({ severity: "error", path: manifestPath, message: "metadata.custom must be an object." });
  }

  if (isNonEmptyString(metadata.thumbnail)) {
    if (isExternalReference(metadata.thumbnail)) {
      findings.push({ severity: "error", path: manifestPath, message: `External metadata thumbnail is not allowed: ${metadata.thumbnail}` });
      return;
    }

    const thumbnailPath = resolvePackagePath(manifestDir, metadata.thumbnail);
    if (!entries[thumbnailPath]) {
      findings.push({ severity: "error", path: thumbnailPath, message: "Metadata thumbnail file does not exist." });
    }
  }
}

export function normalizePackagePath(value) {
  const raw = value.replaceAll("\\", "/");
  if (!raw || raw.startsWith("/") || raw.includes("\0")) {
    throw new Error(`Invalid package path: ${value}`);
  }

  const parts = [];
  for (const part of raw.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) throw new Error(`Package path escapes root: ${value}`);
      parts.pop();
      continue;
    }
    parts.push(part);
  }

  if (parts.length === 0) throw new Error(`Invalid package path: ${value}`);
  return parts.join("/");
}

export function readTextEntry(entries, entryPath) {
  const entry = entries[entryPath];
  if (!entry) throw new Error(`Missing package entry: ${entryPath}`);
  return strFromU8(entry);
}

function locateManifest(entries) {
  if (entries["manifest.json"]) return "manifest.json";

  const candidates = Object.keys(entries).filter((entryPath) => entryPath.endsWith("/manifest.json"));
  if (candidates.length !== 1) return null;
  return candidates[0];
}

function validateSafeHtml(html, sourcePath, findings) {
  if (/<\/?(html|head|body)\b/i.test(html)) {
    findings.push({ severity: "error", path: sourcePath, message: "Slide HTML must be a fragment, not a full document." });
  }

  if (/<script\b/i.test(html)) {
    findings.push({ severity: "error", path: sourcePath, message: "Safe DeckX slides cannot include <script>." });
  }

  if (/\son[a-z]+\s*=/i.test(html)) {
    findings.push({ severity: "error", path: sourcePath, message: "Safe DeckX slides cannot include inline event handlers." });
  }
}

function validatePackageReferences(html, baseDir, entries, sourcePath, findings) {
  const attrPattern = /\s(?:src|href|poster)=["']([^"']+)["']/gi;
  for (const match of html.matchAll(attrPattern)) {
    const reference = match[1].trim();
    if (isIgnorableReference(reference)) continue;
    if (isExternalReference(reference)) {
      findings.push({ severity: "error", path: sourcePath, message: `External asset reference is not allowed: ${reference}` });
      continue;
    }

    const resolved = resolvePackagePath(baseDir, reference);
    if (!entries[resolved]) {
      findings.push({ severity: "warning", path: sourcePath, message: `Referenced asset does not exist: ${reference}` });
    }
  }
}

function validateCssReferences(css, baseDir, entries, sourcePath, findings) {
  const urlPattern = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  for (const match of css.matchAll(urlPattern)) {
    const reference = match[2].trim();
    if (isIgnorableReference(reference)) continue;
    if (isExternalReference(reference)) {
      findings.push({ severity: "error", path: sourcePath, message: `External CSS asset reference is not allowed: ${reference}` });
      continue;
    }

    const resolved = resolvePackagePath(baseDir, reference);
    if (!entries[resolved]) {
      findings.push({ severity: "warning", path: sourcePath, message: `Referenced CSS asset does not exist: ${reference}` });
    }
  }
}

function resolvePackagePath(baseDir, relativePath) {
  const cleanRelative = relativePath.split("#")[0].split("?")[0];
  return normalizePackagePath([baseDir, cleanRelative].filter(Boolean).join("/"));
}

function dirname(entryPath) {
  const index = entryPath.lastIndexOf("/");
  return index === -1 ? "" : entryPath.slice(0, index);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidAspectRatio(value) {
  if (value === "16:9" || value === "4:3") return true;
  return (
    typeof value === "object" &&
    value !== null &&
    Number.isFinite(value.width) &&
    Number.isFinite(value.height) &&
    value.width > 0 &&
    value.height > 0
  );
}

function isIgnorableReference(value) {
  return value.startsWith("#") || value.startsWith("data:") || value.startsWith("blob:") || value.startsWith("mailto:") || value.startsWith("tel:");
}

function isExternalReference(value) {
  return /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("//");
}
