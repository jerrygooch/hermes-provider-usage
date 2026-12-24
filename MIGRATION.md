# Migration: move a profile to Provider Usage 0.15.0

**MIGRATION NOTE — DRAFT**

This note records what a user must do to move onto Provider Usage **0.15**. The request named **0.14.2** as the starting version. Those steps were checked against this repository and run live on Hermes Agent **v1.1.1**. **0.14.2 is not a version in this repository**, so it cannot be a migration source. The last released version is **0.12.0**. Users start from the version that is actually installed, then pin the 0.15.0 commit.

Provider Usage **0.15.0** is release prep on `cloud-agent/015-release` at `7ce834c8afa076069590bffe3138df5a8abb8612`. It is not merged to `main`, not tagged, and not catalogue-pinned. Released `main` remains **0.12.0** at `6a67dc32406627381b92a645ebd4529dff2dce8a`. The Hermes catalogue entry `jg-provider-usage` still pins that same 0.12.0 commit.

Daily profiles stay on released 0.12.0 until this draft is merged and a catalogue pin exists. A 0.15.0 review pin belongs in a throwaway or review profile.

## Pins

`--ref` accepts a full 40-character commit SHA. Tags, branches, abbreviated SHAs, and version strings are rejected.

| Tree | Branch | Pin this SHA | Version fields |
| --- | --- | --- | --- |
| **0.15.0 release prep** | `cloud-agent/015-release` | `7ce834c8afa076069590bffe3138df5a8abb8612` | `0.15.0` |
| Released plugin | `main` | `6a67dc32406627381b92a645ebd4529dff2dce8a` | `0.12.0` |
| Catalogue pin today | catalogue `jg-provider-usage` | `6a67dc32406627381b92a645ebd4529dff2dce8a` | `0.12.0` |
| Previous release | tag `v0.11.1` | `3032954941fcdf72d448256e3f3a99c25cff2cf4` | `0.11.1` |
| Requested source version | — | — | **0.14.2 does not exist** |

`v0.12.0` is an annotated tag. The commit it names is `6a67dc32406627381b92a645ebd4529dff2dce8a`. Pin that commit, not the tag name.

Plugin id: `jg-provider-usage`. Repository: `jerrygooch/hermes-provider-usage`.

Do not point a daily profile at a branch name. Run a review migration in a throwaway `HERMES_HOME`.

## Why 0.14.2 cannot be the starting version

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

Live Hermes checks of the requested source:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref 0.14.2 --no-enable --yes-deps
hermes plugins install jerrygooch/hermes-provider-usage --ref v0.14.2 --no-enable --yes-deps
hermes plugins install jerrygooch/hermes-provider-usage --ref 0.15.0 --no-enable --yes-deps
```

Those commands exited `1` with:

```text
Error: --ref must be a full 40-character commit SHA.
```

A made-up 40-character SHA also fails and leaves the profile without the plugin:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref 0000000000000000000000000000000000000142 --no-enable --yes-deps
```

That command exited `1` with `Git commit '0000000000000000000000000000000000000142' could not be fetched`. `hermes plugins show jg-provider-usage` then reported that no plugin of that name was installed.

Do not invent a 0.14.2 pin.

## What 0.15.0 changes for a user

Desktop usage meters, balances, and reset behavior stay the same as released **0.12.0**. The 0.15.0 tree:

- reports version `0.15.0` in `package.json`, `package-lock.json`, `plugin.yaml`, `dashboard/manifest.json`, and `_PLUGIN_VERSION` in `dashboard/plugin_api.py`
- adds `harness/named-chat-route.mjs`, a review harness that Hermes does not load as plugin runtime
- adds install, upgrade, and rollback notes
- records the cloud survey
- carries a labeled `PROPOSAL — NOT A RECOVERED ORIGINAL` comment at the top of `desktop/plugin.js`; runtime behavior is unchanged

No settings file, credential, or `$HERMES_HOME/provider-usage/` definition has to be rewritten for this move. The plugin id stays `jg-provider-usage`. Requirements stay **stock Hermes Desktop 0.23.1 or newer**.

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

## Migration procedure

Hermes has no dedicated `plugins migrate` command. Move a profile by installing the 0.15.0 commit, using `--force` when `jg-provider-usage` is already present.

Use the explicit pin. Do not treat `hermes plugins update` as the migration command: the catalogue still pins released 0.12.0, so update leaves a 0.12.0 install in place and moves a 0.15.0 `--ref` pin back to 0.12.0.

### 1. Use a throwaway profile

```bash
export HERMES_HOME="$(mktemp -d)"
```

Leave daily profiles unchanged. The backend is per profile. Migrating one profile does not change another.

Confirm `jg-provider-usage` is absent, or record the current pin if this profile already has an install:

```bash
hermes plugins list --plain
hermes plugins show jg-provider-usage
```

### 2. Identify the installed version

Read the list row and the installed tree:

```bash
hermes plugins list --plain
hermes plugins show jg-provider-usage
python3 -c 'import json, os; print(json.load(open(os.path.join(os.environ["HERMES_HOME"], "plugins/jg-provider-usage/package.json")))["version"])'
```

Typical starting points that exist today:

| What you have | How it got there | Version you should see |
| --- | --- | --- |
| Catalogue install | `hermes plugins install jg-provider-usage` | `0.12.0` at `6a67dc32` |
| Unpinned Git install | `hermes plugins install jerrygooch/hermes-provider-usage` | `0.12.0` at `main` `6a67dc32` |
| Released pin | `--ref 6a67dc32406627381b92a645ebd4529dff2dce8a` | `0.12.0` |
| Older release pin | `--ref 3032954941fcdf72d448256e3f3a99c25cff2cf4` | `0.11.1` |
| No plugin | fresh profile | absent |

If the installed version is already `0.15.0` at `7ce834c8afa076069590bffe3138df5a8abb8612`, skip to step 5.

If a profile still has the older unrelated plugin id `provider-usage`, disable or remove that plugin yourself. This package does not adopt, edit, or migrate another plugin's profile config or state.

### 3. Install the 0.15.0 pin on a profile that does not have the plugin

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref 7ce834c8afa076069590bffe3138df5a8abb8612 --enable --yes-deps
```

`--enable` skips the interactive enable prompt. `--yes-deps` answers the non-interactive dependency prompt.

Live result on Hermes Agent v1.1.1:

- install exit `0`
- `hermes plugins list --plain` row: `enabled catalog:community@7ce834c8 0.15.0 jg-provider-usage`
- installed `HEAD`: `7ce834c8afa076069590bffe3138df5a8abb8612`
- installed `package.json` read `0.15.0`

On this Hermes build the Source column prints `catalog:community@<sha8>` for this pin. Confirm the full SHA in the installed tree or in `$HERMES_HOME/plugins/.install-metadata.json`.

A Git `--ref` install is a custom source. Hermes prints `Warning: custom (unreviewed) source — not from the Hermes catalog.` That warning is expected until a reviewed catalogue pin names 0.15.0.

### 4. Move an existing install onto the 0.15.0 pin

`--force` is required when `jg-provider-usage` is already installed. Without it, Hermes exits `1` with `Plugin 'jg-provider-usage' already exists` and leaves the current pin in place.

From a catalogue 0.12.0 install:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref 7ce834c8afa076069590bffe3138df5a8abb8612 --enable --yes-deps
```

Live result, starting from `hermes plugins install jg-provider-usage`:

- catalogue install exit `0`; list row `enabled catalog:community@6a67dc32 0.12.0 jg-provider-usage`
- installed `HEAD` and metadata revision: `6a67dc32406627381b92a645ebd4529dff2dce8a`
- installed version fields all read `0.12.0`
- forced 0.15.0 reinstall exit `0`
- list row: `enabled catalog:community@7ce834c8 0.15.0 jg-provider-usage`
- show reported `jg-provider-usage v0.15.0`
- installed `HEAD`: `7ce834c8afa076069590bffe3138df5a8abb8612`
- metadata: `"pinned": true`, `"revision": "7ce834c8afa076069590bffe3138df5a8abb8612"`
- installed `package.json`, `package-lock.json`, `plugin.yaml`, `dashboard/manifest.json`, and `_PLUGIN_VERSION` all read `0.15.0`
- `CHANGELOG.md` in the installed tree starts at `## 0.15.0`
- the plugin stayed enabled
- `hermes plugins validate "$HERMES_HOME/plugins/jg-provider-usage"` printed `Validation passed.`

The same `--force --ref` command moved a 0.11.1 pin (`3032954941fcdf72d448256e3f3a99c25cff2cf4`) to 0.15.0. Live result: list row `enabled catalog:community@7ce834c8 0.15.0 jg-provider-usage`, installed `package.json` `0.15.0`.

An unpinned `jerrygooch/hermes-provider-usage` install landed on released `main` `6a67dc32406627381b92a645ebd4529dff2dce8a` with version `0.12.0` and list source `git`. Move that tree with the same `--force --ref` command.

A forced reinstall from the same repository replaces plugin code. Declarative definitions under `$HERMES_HOME/provider-usage/` are profile data, not plugin code. Leave them in place.

### 5. Recycle the profile gateway

Recycle that profile's gateway after the move. This drill did not start Hermes Desktop. After plugin commands, the CLI named `hermes gateway restart` when no running gateway answered.

Repeat steps 2–5 for each profile that should expose 0.15.0. Installing in one profile does not enable or modify another.

### 6. Confirm the migrated profile

```bash
hermes plugins list --plain
hermes plugins show jg-provider-usage
hermes plugins validate "$HERMES_HOME/plugins/jg-provider-usage"
```

Expect version `0.15.0` and pin `7ce834c8afa076069590bffe3138df5a8abb8612`. Validate warnings on this tree were the known manifest-only capability-probe skip and private-core-import findings. Those warnings did not fail validation.

## Do not run `hermes plugins update` to reach 0.15.0

The catalogue entry still pins released 0.12.0. Live results on Hermes Agent v1.1.1:

With the profile on catalogue 0.12.0:

```bash
hermes plugins update jg-provider-usage
```

printed `Plugin jg-provider-usage is already at catalog pin 6a67dc32.` The installed tree stayed at `0.12.0`.

With the profile pinned to 0.15.0 `7ce834c8afa076069590bffe3138df5a8abb8612`:

```bash
hermes plugins update jg-provider-usage
```

printed `Plugin jg-provider-usage updated to 6a67dc32.` The installed tree became released 0.12.0, and metadata again recorded the catalogue pin `6a67dc32406627381b92a645ebd4529dff2dce8a`.

After a 0.15.0 review pin, leave `hermes plugins update` unused until a reviewed catalogue pin names 0.15.0. To stay on 0.15.0, keep the explicit `--ref` pin.

`--yes` applies only to `hermes plugins update` with no plugin name. A named update does not take `--yes`.

## After a real 0.15.0 release

When `main` and the catalogue pin both name 0.15.0, a catalogue install can move with:

```bash
hermes plugins update jg-provider-usage
```

Until that pin exists, the released upgrade command does not install 0.15.0. Do not open a catalogue pin-bump that names 0.15.0 as the current release until this draft is merged. See [docs/catalog-release.md](docs/catalog-release.md).

## What was tested

| Check | Result |
| --- | --- |
| 0.15.0 version fields on `7ce834c8afa076069590bffe3138df5a8abb8612` | Pass |
| 0.12.0 version fields on `6a67dc32406627381b92a645ebd4529dff2dce8a` | Pass |
| 0.14.2 tag, commit, changelog entry, release, and `package.json` version | Absent |
| `--ref 0.14.2`, `--ref v0.14.2`, and `--ref 0.15.0` | Fail closed, exit `1` |
| Live catalogue install of `jg-provider-usage` | Pass, version `0.12.0` |
| Live `hermes plugins update` on that 0.12.0 catalogue install | Stayed at catalogue pin `6a67dc32` |
| Live migrate from catalogue 0.12.0 to the 0.15.0 pin with `--force --ref` | Pass, version `0.15.0` |
| Live migrate from 0.11.1 pin to the 0.15.0 pin | Pass, version `0.15.0` |
| Live fresh install of the 0.15.0 pin | Pass, version `0.15.0` |
| Reinstall of a different pin without `--force` | Fail closed, exit `1`; 0.15.0 pin stayed |
| Unpinned `jerrygooch/hermes-provider-usage` install | Pass, version `0.12.0` at `main` |
| Live `hermes plugins update` after the 0.15.0 pin | Moved back to catalogue 0.12.0 |
| `hermes plugins validate` on the migrated 0.15.0 tree | `Validation passed.` |
| Bootstrap Hermes home | `jg-provider-usage` stayed absent |

## What this note does not do

- It does not invent a 0.14.2 release, tag, or commit.
- It does not merge Provider Usage 0.15.0 to `main`.
- It does not change released `main` version fields from `0.12.0`.
- It does not tag a release or move a catalogue pin.
- It does not treat a 0.15.0 review pin as a released catalogue install.

Related notes: [docs/install-upgrade-rollback.md](docs/install-upgrade-rollback.md).
