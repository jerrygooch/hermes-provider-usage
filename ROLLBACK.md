# Rollback: 0.15.0 to the last real previous version

**ROLLBACK DRILL — DRAFT**

This is the tested rollback procedure after a Provider Usage 0.15 install. The drill asked for a rollback from **0.15** to **0.14.2**. Those steps were run against this repository and against Hermes Agent **v1.1.1**. **0.14.2 is not a version in this repository**, so it cannot be a rollback target. The last real previous version is released **0.12.0**.

Provider Usage **0.15.0** is release prep on `cloud-agent/015-release` at `7ce834c8afa076069590bffe3138df5a8abb8612`. It is not merged to `main`, not tagged, and not catalogue-pinned. Released `main` remains **0.12.0** at `6a67dc32406627381b92a645ebd4529dff2dce8a`.

## Pins

`--ref` accepts a full 40-character commit SHA. Tags, branches, abbreviated SHAs, and version strings are rejected.

| Tree | Branch | Pin this SHA | Version fields |
| --- | --- | --- | --- |
| **0.15.0 release prep** | `cloud-agent/015-release` | `7ce834c8afa076069590bffe3138df5a8abb8612` | `0.15.0` |
| Released plugin | `main` | `6a67dc32406627381b92a645ebd4529dff2dce8a` | `0.12.0` |
| Requested drill target | — | — | **0.14.2 does not exist** |

`v0.12.0` is an annotated tag. The commit it names is `6a67dc32406627381b92a645ebd4529dff2dce8a`. Pin that commit, not the tag name.

Plugin id: `jg-provider-usage`. Repository: `jerrygooch/hermes-provider-usage`.

Do not point a daily profile at a branch name. Run this drill in a throwaway `HERMES_HOME`.

## Why 0.14.2 cannot be the rollback target

Repository checks on 2026-12-24:

```bash
git fetch origin --tags
git rev-parse --verify v0.14.2
git rev-parse --verify 0.14.2
git ls-remote --tags origin
```

Results:

- `v0.14.2` and `0.14.2` are not git objects.
- Remote tags are only `v0.11.0`, `v0.11.1`, and `v0.12.0`.
- GitHub releases are only Provider Usage 0.11.1 and 0.12.0.
- `CHANGELOG.md` on `main` goes through **0.12.0**. The 0.15.0 prep changelog jumps from **0.12.0** to **0.15.0**.
- Unique `package.json` versions in history are `0.3.4`, `0.3.5`, `0.4.0`, `0.4.1`, `0.5.0`, `0.10.0`–`0.10.6`, `0.11.0`, `0.11.1`, `0.12.0`, and `0.15.0`. There is no `0.13.x` and no `0.14.x`.

Live Hermes checks of the requested target:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref 0.14.2 --no-enable --yes-deps
hermes plugins install jerrygooch/hermes-provider-usage --ref v0.14.2 --no-enable --yes-deps
```

Both commands exited `1` with:

```text
Error: --ref must be a full 40-character commit SHA.
```

A made-up 40-character SHA also fails and leaves the current install in place:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref 0000000000000000000000000000000000000142 --yes-deps
```

That command exited `1` with `Git commit '0000000000000000000000000000000000000142' could not be fetched`. The installed tree stayed at `6a67dc32406627381b92a645ebd4529dff2dce8a`.

Do not invent a 0.14.2 pin.

## Confirm the trees

On the 0.15.0 tree:

```bash
python3 -c 'import json; print(json.load(open("package.json"))["version"])'
python3 -c 'import json; d=json.load(open("package-lock.json")); print(d["version"], d["packages"][""]["version"])'
grep '^version:' plugin.yaml
python3 -c 'import json; print(json.load(open("dashboard/manifest.json"))["version"])'
grep '^_PLUGIN_VERSION' dashboard/plugin_api.py
```

On `7ce834c8afa076069590bffe3138df5a8abb8612` every field reads `0.15.0`.

On `6a67dc32406627381b92a645ebd4529dff2dce8a` every field reads `0.12.0`.

Those version-field checks passed in this repository. The same fields were read again from the installed plugin directory during the live drill.

## Rollback procedure

Hermes has no dedicated `plugins rollback` command. Roll a profile back by reinstalling the released commit, or by removing the plugin and installing that commit again.

Use the explicit pin. Do not treat `hermes plugins update` as the rollback command: on Hermes Agent v1.1.1 it moved a 0.15.0 `--ref` pin to the current catalogue commit, which is released 0.12.0 today and can change later.

### 1. Use a throwaway profile

```bash
export HERMES_HOME="$(mktemp -d)"
```

Leave daily profiles unchanged. The backend is per profile. Rolling back one profile does not change another.

Confirm `jg-provider-usage` is absent, or record the current pin if this profile already has a review install:

```bash
hermes plugins list --plain
hermes plugins show jg-provider-usage
```

### 2. Install the 0.15.0 tree under test

Skip this step when the profile is already on the 0.15.0 pin.

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref 7ce834c8afa076069590bffe3138df5a8abb8612 --enable --yes-deps
```

`--enable` skips the interactive enable prompt. `--yes-deps` answers the non-interactive dependency prompt.

Live result on Hermes Agent v1.1.1:

- install exit `0`
- `hermes plugins list --plain` row: `enabled catalog:community@7ce834c8 0.15.0 jg-provider-usage`
- `hermes plugins show jg-provider-usage` reported `jg-provider-usage v0.15.0`
- installed `HEAD` and `.install-metadata.json` revision: `7ce834c8afa076069590bffe3138df5a8abb8612`
- installed version fields all read `0.15.0`
- `hermes plugins validate "$HERMES_HOME/plugins/jg-provider-usage"` printed `Validation passed.`

On this Hermes build the Source column prints `catalog:community@<sha8>` for this pin. Confirm the full SHA in the installed tree or in `$HERMES_HOME/plugins/.install-metadata.json`.

### 3. Reinstall the released 0.12.0 pin

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref 6a67dc32406627381b92a645ebd4529dff2dce8a --enable --yes-deps
```

Live result:

- exit `0`
- list row: `enabled catalog:community@6a67dc32 0.12.0 jg-provider-usage`
- show reported `jg-provider-usage v0.12.0`
- installed `HEAD`: `6a67dc32406627381b92a645ebd4529dff2dce8a`
- metadata: `"pinned": true`, `"revision": "6a67dc32406627381b92a645ebd4529dff2dce8a"`
- installed `package.json`, `plugin.yaml`, `dashboard/manifest.json`, and `_PLUGIN_VERSION` all read `0.12.0`
- `CHANGELOG.md` in the installed tree starts at `## 0.12.0`
- validate printed `Validation passed.`

A forced reinstall from the same source replaces plugin code. The live drill kept the plugin enabled.

### 4. Start clean when the tree should be reset

```bash
hermes plugins remove jg-provider-usage
hermes plugins install jerrygooch/hermes-provider-usage --ref 6a67dc32406627381b92a645ebd4529dff2dce8a --enable --yes-deps
```

`remove` aliases include `rm` and `uninstall`.

Live result, starting from a fresh 0.15.0 pin:

- remove exit `0`; `jg-provider-usage` was then absent from `hermes plugins list --plain`
- reinstall exit `0`
- list row returned to `enabled catalog:community@6a67dc32 0.12.0 jg-provider-usage`
- installed version fields and `HEAD` again matched released 0.12.0

### 5. Recycle the profile gateway

Recycle that profile's gateway after rollback. This drill did not start Hermes Desktop. After `hermes plugins disable jg-provider-usage`, the CLI reported that no running gateway answered and named `hermes gateway restart`.

Declarative definitions under `$HERMES_HOME/provider-usage/` are profile data, not plugin code. A code rollback does not rewrite those files. Leave them in place unless you are deliberately resetting the profile.

To stop using the plugin without deleting it:

```bash
hermes plugins disable jg-provider-usage
```

Live result: exit `0`, list row `disabled catalog:community@6a67dc32 0.12.0 jg-provider-usage`.

## Observed `hermes plugins update` behavior

Older notes in this repository say `hermes plugins update` refuses to move a `--ref` pin. That was not what Hermes Agent v1.1.1 did in this drill.

With the profile pinned to 0.15.0 `7ce834c8afa076069590bffe3138df5a8abb8612`:

```bash
hermes plugins update jg-provider-usage
```

printed `Plugin jg-provider-usage updated to 6a67dc32.` and the installed tree became released 0.12.0. After that catalogue move, the same update command printed `Plugin jg-provider-usage is already at catalog pin 6a67dc32.`

Use `--force --ref 6a67dc32406627381b92a645ebd4529dff2dce8a` when the rollback target must stay the released 0.12.0 commit named here.

## What was tested

| Check | Result |
| --- | --- |
| 0.15.0 version fields on `7ce834c8afa076069590bffe3138df5a8abb8612` | Pass |
| 0.12.0 version fields on `6a67dc32406627381b92a645ebd4529dff2dce8a` | Pass |
| 0.14.2 tag, commit, changelog entry, release, and `package.json` version | Absent |
| `--ref 0.14.2` and `--ref v0.14.2` | Fail closed, exit `1` |
| Live install of the 0.15.0 pin into a throwaway `HERMES_HOME` | Pass, version `0.15.0` |
| Live rollback with `--force --ref` to 0.12.0 | Pass, version `0.12.0` |
| Live clean remove and reinstall of the 0.12.0 pin | Pass, version `0.12.0` |
| `hermes plugins validate` on the 0.15.0 and rolled-back 0.12.0 trees | `Validation passed.` |
| Default `~/.hermes` profile | `jg-provider-usage` stayed absent |

Validate warnings on both trees were the known manifest-only capability-probe skip and private-core-import findings. Those warnings did not fail validation.

## What this drill does not do

- It does not invent a 0.14.2 release, tag, or commit.
- It does not merge Provider Usage 0.15.0 to `main`.
- It does not change released `main` version fields from `0.12.0`.
- It does not tag a release or move a catalogue pin.
- It does not treat a 0.15.0 review pin as a released catalogue install.

Related notes: [docs/install-upgrade-rollback.md](docs/install-upgrade-rollback.md).
