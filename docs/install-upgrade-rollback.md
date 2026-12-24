# Install, upgrade, and rollback

**PROPOSAL — NOT A RELEASED VERSION**

These notes document a **0.15 proposal**. Provider Usage **0.15 is not released**. The released plugin on `main` is **0.12.0**. Version fields in this tree stay `0.12.0` (`plugin.yaml`, `package.json`, `dashboard/manifest.json`, and `_PLUGIN_VERSION` in `dashboard/plugin_api.py`). Nothing in this document is a catalogue pin, a tagged release, or an instruction to treat `0.15` as shipped.

The proposal exists so reviewers can read a planned install, upgrade, and rollback path before any 0.15 work is published. Until a later release actually lands, install and upgrade against the released 0.12.0 tree.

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

`--ref` accepts a full 40-character commit SHA. Tags, branches, and abbreviated SHAs are not a substitute for that pin.

Recycle that profile's gateway after install. Do **not** copy files into Hermes core, apply a core patch, or hand-edit the profile plugin folder.

The backend is **per profile**. Run the install once for each profile that should expose usage. Installing in one profile does not enable or modify another.

Confirm the installed plugin with `hermes plugins list` (source and pin) and, where the host provides it, `hermes plugins show jg-provider-usage`. The released diagnostics payload reports plugin version `0.12.0`.

## Upgrade

**PROPOSAL — NOT A RELEASED VERSION**

There is **no released 0.15** to upgrade to. Do not bump `plugin.yaml`, `package.json`, `dashboard/manifest.json`, or `_PLUGIN_VERSION` to `0.15` as part of this proposal. Do not open a catalogue pin-bump that names 0.15 as the current release.

Released upgrade path, after a real catalogue pin has moved:

```bash
hermes plugins update jg-provider-usage
```

Catalogue installs re-pin to the reviewed catalogue SHA. Nothing in this plugin self-updates. See [catalog-release.md](catalog-release.md).

If the install was pinned with `--ref`, `hermes plugins update` leaves that pin in place. Move a pinned install only by choosing a new exact commit:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref <40-character-commit-sha>
```

A forced reinstall from the same source replaces plugin code and keeps untracked profile files. Recycle the profile gateway after the reinstall.

**Proposed 0.15 review install (not a release):** check out a review SHA from the proposal branch, then pin that exact commit in a throwaway or review profile. Do not point a daily profile at a branch name, and do not describe the result as Provider Usage 0.15 released.

```bash
hermes plugins install jerrygooch/hermes-provider-usage --ref <40-character-proposal-commit-sha>
```

After that review install, `hermes plugins list` should show the proposal SHA. The in-tree version strings remain `0.12.0` until a real release bumps them together.

## Rollback

**PROPOSAL — NOT A RELEASED VERSION**

Hermes has no dedicated `plugins rollback` command. Roll back by reinstalling a known released commit, or by removing the plugin and installing the released pin again.

Return a profile to released **0.12.0**:

```bash
hermes plugins install jerrygooch/hermes-provider-usage --force --ref 6a67dc32406627381b92a645ebd4529dff2dce8a
```

If the review install came from a different source, or the tree should start clean:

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

## What this proposal does not do

- It does not release Provider Usage 0.15.
- It does not change the released version fields from `0.12.0`.
- It does not publish a catalogue entry or move a catalogue pin.
- It does not merge to `main`.
