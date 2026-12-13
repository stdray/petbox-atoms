#!/usr/bin/env node
// gen-index.mjs — build atoms.json from the skill sources in this repo.
//
// The index is DERIVED, never hand-edited: every skill directory under skills/ contributes one
// atom of kind "skill" whose payload points back at its SKILL.md (and any sibling assets), so a
// consumer (petbox-wire `catalog pull`) materializes exactly the bytes committed here.
//
//   node scripts/gen-index.mjs           # write atoms.json
//   node scripts/gen-index.mjs --check   # exit 1 when atoms.json is stale (CI / pre-tag)
//
// Format (petbox-wire phase 4/5 atom catalog):
//   { "atoms": [ { id, kind, version, cost, depends_on, payload: { path, digestMode,
//                  needsWorkspace, extraFiles? } } ] }
//
// WHAT IS DELIBERATELY NOT INDEXED:
//   - roles. A role atom's payload would be a full definition (tier/capabilities/spawn), and
//     petbox-wire still renders roles from its OWN definition cascade — a catalog role resolves
//     as data and is then refused as "not renderable". Shipping role stubs nobody can deliver
//     would only produce that refusal, so roles are out until the phase that renders them.
//   - profiles. `kind: profile` does not exist in the atom format (atoms.ts ATOM_KINDS), so
//     profiles/*.json stay plain example manifests, not index entries.
//
// Zero dependencies, deterministic output (sorted by id, no timestamps).

import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS_DIR = join(ROOT, "skills");
const INDEX_PATH = join(ROOT, "atoms.json");

/** Assets shipped next to SKILL.md (filename-only; anything else here is not part of delivery). */
function siblingAssets(skillDir) {
  return readdirSync(skillDir)
    .filter((name) => name !== "SKILL.md" && !name.startsWith("."))
    .filter((name) => {
      try {
        return statSync(join(skillDir, name)).isFile();
      } catch {
        return false;
      }
    })
    .sort();
}

/** Frontmatter block of a SKILL.md, or null. */
function frontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  return m ? m[1] : null;
}

/** A frontmatter scalar: single-line (`key: value`) or folded/literal block (`key: >-`). */
function scalar(fm, key) {
  const block = fm.match(new RegExp(`^${key}:[ \\t]*[|>][-+]?[ \\t]*\\r?\\n((?:[ \\t]+\\S.*\\r?\\n?)+)`, "m"));
  if (block) {
    return block[1]
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .join(" ")
      .trim();
  }
  const single = fm.match(new RegExp(`^${key}:[ \\t]*(.+?)\\r?$`, "m"));
  return single ? single[1].trim() : null;
}

function skillAtoms() {
  let entries;
  try {
    entries = readdirSync(SKILLS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    throw new Error(`gen-index: no skills/ directory at ${SKILLS_DIR}`);
  }
  const atoms = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const id = entry.name;
    const skillDir = join(SKILLS_DIR, id);
    const skillMd = join(skillDir, "SKILL.md");
    const raw = readFileSync(skillMd, "utf8");
    const fm = frontmatter(raw);
    if (fm === null) throw new Error(`gen-index: skills/${id}/SKILL.md has no YAML frontmatter`);
    const name = scalar(fm, "name");
    if (name !== id) {
      // The delivered directory IS the atom id (petbox-wire writes .claude/skills/<id>/), so a
      // frontmatter name that disagrees would ship a copy under a name it does not claim.
      throw new Error(`gen-index: skills/${id}/SKILL.md declares name: ${name ?? "(none)"} — must equal its directory name`);
    }
    const description = scalar(fm, "description");
    if (!description) throw new Error(`gen-index: skills/${id}/SKILL.md has no description`);
    const digestRaw = scalar(fm, "petbox-digest");
    const digestMode = digestRaw === "auto" ? "auto" : "manual";
    const assets = siblingAssets(skillDir);
    const payload = {
      // Path is relative to the catalog root — what `catalog pull` + materialization resolve.
      path: ["skills", id, "SKILL.md"].join("/"),
      description,
      digestMode,
      // {{WORKSPACE}} in a body is the one placeholder that needs a live workspace probe.
      needsWorkspace: raw.includes("{{WORKSPACE}}"),
      ...(assets.length > 0 ? { extraFiles: assets } : {}),
    };
    atoms.push({
      id,
      kind: "skill",
      version: "1",
      // Same ruler petbox-wire uses for its kit atoms (delivery-components.ts estimateTokens):
      // chars/4 of the template body — a size estimate, not a per-session price.
      cost: Math.round(raw.length / 4),
      depends_on: [],
      payload,
    });
  }
  return { atoms };
}

function render(index) {
  const rel = (p) => relative(ROOT, p).split(sep).join("/");
  void rel;
  return `${JSON.stringify(index, null, 2)}\n`;
}

const index = skillAtoms();
const text = render(index);
const check = process.argv.includes("--check");

if (check) {
  let current = null;
  try {
    current = readFileSync(INDEX_PATH, "utf8");
  } catch {
    current = null;
  }
  if (current !== text) {
    console.error(`gen-index: atoms.json is STALE — run: node scripts/gen-index.mjs`);
    process.exit(1);
  }
  console.log(`gen-index: atoms.json up to date (${index.atoms.length} atom(s))`);
  process.exit(0);
}

writeFileSync(INDEX_PATH, text, "utf8");
console.log(`gen-index: wrote atoms.json — ${index.atoms.length} skill atom(s): ${index.atoms.map((a) => a.id).join(", ")}`);
