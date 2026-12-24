# Release-candidate checklist

**PROPOSAL — NOT A RELEASED VERSION**

This checklist is the Delta stack-release record for the **0.15 candidate**. Provider Usage **0.15 is not released**. The released plugin on `main` remains **0.12.0**. Nothing in this document is a tag, a catalogue pin, a version bump, or an instruction to treat `0.15` as shipped.

Daily profiles stay on released **0.12.0**. A candidate pin belongs in a throwaway or review profile.

## Status

| Item | Value |
| --- | --- |
| Label | **PROPOSAL — NOT A RELEASED VERSION** |
| Released plugin | **0.12.0** on `main` at `6a67dc32406627381b92a645ebd4529dff2dce8a` |
| Candidate name | 0.15 candidate (proposal only) |
| Version fields on this stack | `0.12.0` in `package.json`, `package-lock.json`, `plugin.yaml`, `dashboard/manifest.json`, and `_PLUGIN_VERSION` in `dashboard/plugin_api.py` |
| Changelog head | Still `## 0.12.0 — Google AI Ultra OAuth status and local 5h / 7d / 30d Hermes usage` |
| Catalogue pin | Unchanged. Do not open a pin-bump that names 0.15 as the current release. |
| Merge to `main` | Not done. This lane does not merge into `main`. |

## Consumed lanes

This stack was cut from `main` and consumes these three branches. `cloud-agent/015-release` is **not** consumed: that branch bumps version fields to `0.15.0` and writes a 0.15.0 changelog entry. This checklist does not adopt that bump.

| Lane | Branch | Consumed SHA | Draft PR | What landed on this stack |
| --- | --- | --- | --- | --- |
| Proposal | `cloud-agent/015-proposal` | `b1205d10212abaa0917d93ae5d8bd328280efd6e` | [#4](https://github.com/jerrygooch/hermes-provider-usage/pull/4) | `CLOUD-SURVEY.md` and one labeled comment at the top of `desktop/plugin.js`. **PROPOSAL — NOT A RECOVERED ORIGINAL.** Runtime behavior is unchanged. |
| Docs | `cloud-agent/015-docs` | `2d2ceb8944a387b682789a08fe0c403867d522cd` | [#6](https://github.com/jerrygooch/hermes-provider-usage/pull/6) | `docs/install-upgrade-rollback.md`, plus README and hackathon-guide pointers. Cut from `main`; plugin runtime on that branch matches released 0.12.0. |
| Tests | `cloud-agent/015-tests` | `acedc466407cc1b482dbf7c70cfd6e2bd9b39949` | [#5](https://github.com/jerrygooch/hermes-provider-usage/pull/5) | `harness/named-chat-route.mjs`. Hermes does not load this harness as plugin runtime. |

`--ref` accepts a full 40-character commit SHA. Tags, branches, and abbreviated SHAs are rejected. Pin a review profile to an exact consumed SHA, or to the stack-release tip after this draft is reviewed. Do not point a daily profile at a branch name.

Install, upgrade, and rollback notes for the candidate live in [install-upgrade-rollback.md](install-upgrade-rollback.md). Those notes still describe 0.15 as unreleased.

## Candidate inventory on this stack

- Released rollback target: `main` `6a67dc32406627381b92a645ebd4529dff2dce8a` (**0.12.0**).
- Runtime proposal pin: `b1205d10212abaa0917d93ae5d8bd328280efd6e`. `desktop/plugin.js` starts with `PROPOSAL — NOT A RECOVERED ORIGINAL`. Commit `3766b7c` is not in this repository.
- Tests pin: `acedc466407cc1b482dbf7c70cfd6e2bd9b39949` when the review also needs the named-chat harness in the same tree.
- Docs pin: `2d2ceb8944a387b682789a08fe0c403867d522cd`.
- Combined stack: proposal + docs + tests, version strings still `0.12.0`.

## Gates recorded on this cloud checkout

Recorded against the combined stack **before** this checklist file was added. This machine has Node and `python3`. It does not have a `python` command, `httpx`, `fastapi`, `hermes_cli`, a Hermes agent tree, or the `hermes` CLI.

| Gate | Result |
| --- | --- |
| `node --check desktop/plugin.js` | Pass |
| `npm ci` | Pass |
| Five Node suites under `tests/` with `--experimental-vm-modules` | Pass |
| `node --experimental-vm-modules harness/named-chat-route.mjs` | Pass (`named_chat_route_harness=PASS`) |
| `python3 -m py_compile dashboard/plugin_api.py dashboard/reset_service.py` | Pass |
| `git diff --check` against `main` | Pass |
| Version fields agree with each other | Pass: all read `0.12.0` |
| `python3 -m unittest discover -s tests -p "test_*.py"` | Fail: 81 tests, 54 errors, 1 skip. Backend import needs `httpx`. |
| `python3 scripts/validate_definition.py dashboard/definitions/catalog` | Fail: same `httpx` import |
| `npm run check` / `bash scripts/validate.sh` | Not completed here: both call `python`, which is absent, and the Python suite needs Hermes-host packages |
| `hermes plugins validate` | Not run: `hermes` CLI is absent |
| Visual harness rebuild | Not run: needs `HERMES_AGENT_ROOT`, that tree’s `esbuild`, and Chrome paths from the harness scripts |

The named-chat harness checks that a named chat keeps its own `session.info` route, that switching named chats does not inherit the previous chat’s provider, and that opening usage navigates to `/jg-provider-usage` without rewriting that path with a chat provider.

## Checklist before any future real release

Complete these only when a maintainer decides to ship a real version. Until then, leave every box as a candidate review item. Do not treat a checked Node gate as a release.

1. **Keep the proposal label until a real release exists.** Every candidate note, PR title, and install instruction stays **PROPOSAL — NOT A RELEASED VERSION**. Do not write that 0.15 is released.
2. **Leave version fields at `0.12.0` on this candidate.** Do not bump `package.json`, `package-lock.json`, `plugin.yaml`, `dashboard/manifest.json`, or `_PLUGIN_VERSION` as part of this stack. A later real release still has to bump all of those places together; see [catalog-release.md](catalog-release.md).
3. **Leave `CHANGELOG.md` on the 0.12.0 head** until a real release entry is written for a version that is actually shipping.
4. **Re-run the Node gates** on the stack tip: `node --check desktop/plugin.js`, the five Node suites, and `node --experimental-vm-modules harness/named-chat-route.mjs`.
5. **Run the Python suite on a Hermes host** that provides `httpx`, `fastapi`, and the Hermes runtime (`hermes_cli` / `agent`). This cloud checkout cannot finish that gate.
6. **Validate the catalogue pin** with `hermes plugins validate <plugin dir>` from a Hermes install. It must print `Validation passed.` Read the warnings; disclose them in any later pin-bump PR.
7. **Review the labeled `plugin.js` comment.** It is a proposal marker, not a recovered original, and it does not change runtime behavior. Decide whether a real release keeps or drops that comment.
8. **Review install, upgrade, and rollback notes** in [install-upgrade-rollback.md](install-upgrade-rollback.md). Daily profiles stay on `6a67dc32406627381b92a645ebd4529dff2dce8a` until a real catalogue pin moves.
9. **Do not merge this stack into `main` from this lane.** Do not push to `main`. Do not tag. Do not move a catalogue pin.
10. **Do not consume `cloud-agent/015-release` into this proposal stack** unless a later decision explicitly adopts its version bump. That branch currently prepares `0.15.0` strings; this checklist does not.

## What this candidate does not do

- It does not release Provider Usage 0.15.
- It does not change the released version fields from `0.12.0`.
- It does not recover commit `3766b7c`.
- It does not publish a catalogue entry or move a catalogue pin.
- It does not merge to `main`.
- It does not treat `cloud-agent/015-release` as the source of truth for this stack.

## Known gaps carried from the consumed survey

These items come from `CLOUD-SURVEY.md` on the proposal lane. They are review notes, not a claim that the plugin cannot install.

- Hackathon gallery captures are labeled plugin **0.10.0** in `assets/hackathon/manifest.json`.
- Several docs still describe the 0.10 / 0.11 line.
- `assets/hackathon/gallery.html` no longer matches the manifest hash and byte size.
- Google AI Ultra OAuth status and local 5-hour / 7-day / 30-day windows have no matching gallery shot.
- This repository has no `.github/workflows/` CI.
- Python dependencies are assumed to come from a Hermes install; the repo vendors none.
