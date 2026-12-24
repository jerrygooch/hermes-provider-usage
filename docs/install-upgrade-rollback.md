# Install, upgrade, and rollback

**PROPOSAL — NOT A RELEASED VERSION**

These notes cover the **0.15 candidate**. Provider Usage **0.15 is not released**. The released plugin on `main` is **0.12.0**. Version fields on every candidate branch still read `0.12.0` (`plugin.yaml`, `package.json`, `dashboard/manifest.json`, and `_PLUGIN_VERSION` in `dashboard/plugin_api.py`). Nothing here is a catalogue pin, a tagged release, or an instruction to treat `0.15` as shipped.

Daily profiles stay on released 0.12.0. A candidate pin belongs in a throwaway or review profile.

## Candidate inventory

`--ref` accepts a full 40-character commit SHA. Tags, branches, and abbreviated SHAs are rejected.

| Tree | Branch | Pin this SHA | What the tree actually is |
| --- | --- | --- | --- |
| Released plugin | `main` | `6a67dc32406627381b92a645ebd4529dff2dce8a` | Provider Usage **0.12.0**. This is the install and rollback target for daily profiles. |
| Survey base | `cursor/cloud-survey-b8dc` | `b67ddf3a317ed218a14b595bd91e7a2cc48a332f` | Survey notes on top of 0.12.0. Plugin runtime is unchanged. |
| **0.15 candidate (runtime)** | `cloud-agent/015-proposal` | `b1205d10212abaa0917d93ae5d8bd328280efd6e` | Survey tree plus one labeled comment at the top of `desktop/plugin.js`. **PROPOSAL — NOT A RECOVERED ORIGINAL.** Runtime behavior is unchanged. Version strings stay `0.12.0`. |
| 0.15 candidate (tests) | `cloud-agent/015-tests` | `acedc466407cc1b482dbf7c70cfd6e2bd9b39949` | The runtime candidate plus `harness/named-chat-route.mjs`. The harness is a review tool; Hermes does not load it as plugin runtime. |
| 0.15 candidate (docs) | `cloud-agent/015-docs` | pin the current branch tip after review | These notes, cut from `main`. Plugin runtime on this branch matches released 0.12.0. It does **not** include the proposal comment or `CLOUD-SURVEY.md`. |

The runtime candidate to pin for a plugin review is `b1205d10212abaa0917d93ae5d8bd328280efd6e`. Pin the tests SHA only when the review also needs the named-chat harness in the same tree. Do not point a daily profile at a branch name.

## Released baseline (0.12.0)

Requirements: **stock Hermes Desktop 0.23.1 or newer**, a local Hermes gateway, and a current Desktop build. No core patch, private worktree, or unmerged core commit is required.

Install the released package:

```bash
hermes plugins install jerrygooch/hermes-provider-usage
```

The unified package ships both halves: the Desktop UI and the profile backend. Hermes installs it under the profile and Desktop loads the Desktop half. The installer confirms before enabling. Add `--enable` to skip that prompt, or enable later:

```bash
hermes plugins enable jg-provider-usage
```

Fresh installs use the plugin id `jg-provider-usage`. The visible name stays **Provider Usage**.

For a reproducible install of the released 0.12.0 tree, pin the `main` commit that shipped it:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref 6a67dc32406627381b92a645ebd4529dff2dce8a
```

Hermes checks out that commit detached, verifies that `HEAD` matches the requested SHA, and records the pin. `hermes plugins list` prints the pin in its Source column (`git pinned@<sha8>`). `hermes plugins show jg-provider-usage` reports the installed plugin details. The diagnostics payload still reports plugin version `0.12.0` on every candidate tree, because the version fields were not bumped.

Recycle that profile's gateway after install. Do **not** copy files into Hermes core, apply a core patch, or hand-edit the profile plugin folder.

The backend is **per profile**. Run the install once for each profile that should expose usage. Installing in one profile does not enable or modify another.

## Install the 0.15 candidate

**PROPOSAL — NOT A RELEASED VERSION**

Use a throwaway or review profile. Do not describe the result as Provider Usage 0.15 released.

Runtime candidate:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref b1205d10212abaa0917d93ae5d8bd328280efd6e
```

Tests candidate, when the review needs the named-chat harness in the installed tree:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref acedc466407cc1b482dbf7c70cfd6e2bd9b39949
```

If `jg-provider-usage` is already installed in that profile, add `--force`:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref b1205d10212abaa0917d93ae5d8bd328280efd6e
```

After the candidate install:

- `hermes plugins list` should show the pinned candidate SHA.
- In-tree version strings remain `0.12.0`.
- `desktop/plugin.js` on the runtime and tests candidates starts with the labeled proposal comment. That comment is not a recovered original, and commit `3766b7c` is not in this repository.
- Recycle that profile's gateway.

## Upgrade

**PROPOSAL — NOT A RELEASED VERSION**

There is **no released 0.15** to upgrade to. Do not bump `plugin.yaml`, `package.json`, `dashboard/manifest.json`, or `_PLUGIN_VERSION` to `0.15` as part of this candidate. Do not open a catalogue pin-bump that names 0.15 as the current release.

Released upgrade path, after a real catalogue pin has moved:

```bash
hermes plugins update jg-provider-usage
```

Catalogue installs re-pin to the reviewed catalogue SHA. Nothing in this plugin self-updates. See [catalog-release.md](catalog-release.md).

If the install was pinned with `--ref`, `hermes plugins update` **refuses to move** that pin. Move a pinned install only by choosing a new exact commit:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref <40-character-commit-sha>
```

A forced reinstall from the same source replaces plugin code and keeps untracked and git-ignored files. Edits to tracked files are copied to `~/.hermes/plugins-backup/<name>-<sha>/`. A reinstall from a different source starts clean. Recycle the profile gateway after the reinstall.

To move a review profile from released 0.12.0 onto the runtime candidate:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref b1205d10212abaa0917d93ae5d8bd328280efd6e
```

That move is a candidate review install. It is not an upgrade to a released 0.15.

## Rollback

**PROPOSAL — NOT A RELEASED VERSION**

Hermes has no dedicated `plugins rollback` command. Roll back by reinstalling a known released commit, or by removing the plugin and installing the released pin again.

Return a profile to released **0.12.0**:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref 6a67dc32406627381b92a645ebd4529dff2dce8a
```

If the candidate install came from a different source, or the tree should start clean:

```bash
hermes plugins remove jg-provider-usage
hermes plugins install jerrygooch/hermes-provider-usage --ref 6a67dc32406627381b92a645ebd4529dff2dce8a
```

`remove` aliases include `rm` and `uninstall`. Recycle that profile's gateway after rollback. Repeat per profile; rolling back one profile does not change another.

Declarative definitions under `$HERMES_HOME/provider-usage/` are profile data, not plugin code. A code rollback does not rewrite those files. Leave them in place unless you are deliberately resetting the profile.

To stop using the plugin without deleting it:

```bash
hermes plugins disable jg-provider-usage
```

## What this candidate does not do

- It does not release Provider Usage 0.15.
- It does not change the released version fields from `0.12.0`.
- It does not recover commit `3766b7c`.
- It does not publish a catalogue entry or move a catalogue pin.
- It does not merge to `main`.
