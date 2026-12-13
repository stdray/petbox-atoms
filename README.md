# petbox-atoms

A versioned **atom catalog** for [PetBox](https://github.com/stdray/petbox) users: the skills and
example profiles that `petbox-wire` can pull into a project, independently of the wire package
release cycle. Fork it, point your machine at your fork, ship your own atoms.

Nothing here is executable on its own. A catalog is DATA: one `atoms.json` index plus the files it
points at. `petbox-wire catalog pull` clones it into `~/.petbox/catalogs/public`, validates the
index with the same loader its resolver uses, and `petbox-wire apply --profile <name>` then delivers
the atoms a profile selects.

## Layout

```
atoms.json                 generated index (do not hand-edit — see "Updating")
skills/<id>/SKILL.md       one skill atom per directory; <id> IS the atom id
skills/<id>/*.mjs          sibling assets shipped next to SKILL.md (e.g. validate-body.mjs)
profiles/minimal.json      example atom profile: orchestrator + worker + explore, methodology
profiles/full.json         example atom profile: every core role + the auto-digest skills
scripts/gen-index.mjs      regenerates atoms.json from skills/*/SKILL.md frontmatter
```

Skill bodies are copied **verbatim** from the PetBox wire kit's templates. They carry
`{{PROJECT}}`, `{{WORKSPACE}}` and `{{ENV_VAR}}` placeholders on purpose: those are substituted at
materialization time, per project, by `petbox-wire`. Do not hardcode a project name into them.

The index carries `kind: "skill"` atoms only. Roles are absent by design — `petbox-wire` still
renders roles from its own definition cascade, so a catalog role would resolve as data and then be
refused as undeliverable. `profiles/*.json` are example manifests, not atoms: the atom format has no
`kind: profile`.

## Use it

```bash
# into ~/.petbox/catalogs/public (or $PETBOX_CATALOG_DIR)
npx petbox-wire catalog pull https://github.com/stdray/petbox-atoms

# into ~/.petbox/overlay (or $PETBOX_OVERLAY_DIR) — the private-catalog tier
npx petbox-wire catalog pull https://github.com/you/your-private-overlay --overlay

# see what a profile would deliver; missing required atoms exit 1
npx petbox-wire profile show minimal

# deliver it
npx petbox-wire apply --profile minimal
```

**Profiles are not pulled into place.** `catalog pull` clones a catalog and indexes its `skills/`;
`profiles/*.json` here are EXAMPLE manifests living inside the clone, and the profile loader only
looks at `~/.petbox/profiles/<name>.json` and (for an overlay catalog) `<overlay>/profiles/<name>.json`.
So either copy one over:

```bash
cp ~/.petbox/catalogs/public/profiles/minimal.json ~/.petbox/profiles/minimal.json
npx petbox-wire profile show minimal
```

…or pull your own catalog with `--overlay`, in which case its `profiles/` land in
`~/.petbox/overlay/profiles/` — a location the loader already searches, with no copying.

Layer precedence, lowest first: the kit bundled in `petbox-wire` → public catalog → overlay →
`~/.petbox/atoms`. An absent layer has no opinion; a present-but-broken one (unreadable or invalid
`atoms.json`) fails loudly, naming the file.

### Repeat pulls

A second `catalog pull` is `git pull --ff-only` inside the cache. A cache with local changes is
**refused**, naming the path — your edits are never overwritten. Delete the cache directory (or
commit/discard inside it) to continue.

A broken catalog is refused before it becomes the cache: a fresh pull leaves the cache uncreated,
an update rolls the cache back to the previously valid commit.

## Fork and subscribe

1. Fork this repo (or `gh repo create --clone` a private one).
2. Edit or add `skills/<id>/SKILL.md` — the directory name must equal the frontmatter `name:`.
3. `node scripts/gen-index.mjs` and commit the regenerated `atoms.json`.
4. Tag (`git tag v2 && git push --tags`) if you want pinned references.
5. On any machine: `npx petbox-wire catalog pull <your fork url>`.

Keep your catalog directory name == atom id: `petbox-wire` materializes
`.claude/skills/<id>/SKILL.md` and refuses a payload that lives under a differently named folder.

### Private overlay

Your own skills do not belong in a public repo. Make a private one:

```bash
gh repo create your-org/petbox-overlay --private --clone
# add skills/ + atoms.json exactly as here (this repo's scripts/gen-index.mjs works unchanged)
npx petbox-wire catalog pull git@github.com:your-org/petbox-overlay.git --overlay
```

The overlay layer wins over the public catalog, so a private skill with the same id replaces the
public one. `--overlay` also reads `~/.petbox/overlay/profiles/` as a profile fallback.

## Updating

```bash
node scripts/gen-index.mjs           # regenerate atoms.json from skills/*/SKILL.md
node scripts/gen-index.mjs --check   # exit 1 when atoms.json is stale (use in CI/pre-tag)
git commit -am "feat: <atom change>" && git tag v<N> && git push --follow-tags
```

`gen-index.mjs` derives, per skill: `id` (directory name), `version` (`1`), `cost` (chars/4 of the
body — the same estimate ruler `petbox-wire` uses), `description` (frontmatter), `digestMode`
(frontmatter `petbox-digest: auto|manual`, default `manual`), `needsWorkspace` (body uses
`{{WORKSPACE}}`), and `extraFiles` (any sibling asset).

## License

MIT — see [LICENSE](./LICENSE).
