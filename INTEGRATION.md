# Integration: today's branches

Consolidated onto `integration/consolidated` from `main` at `6a67dc32406627381b92a645ebd4529dff2dce8a` (`Release Provider Usage 0.12.0: Google AI Ultra OAuth status and local usage windows`).

Merge strategy: `--no-ff` in dependency order. Each named branch was merged even when a later branch already contained its commits.

`cloud-agent/stack-release` was left out. It was not in the requested set.

## Merged

| Order | Branch | Tip | Merge commit | Result |
| --- | --- | --- | --- | --- |
| 1 | `cloud-agent/015-proposal` | `b1205d10212abaa0917d93ae5d8bd328280efd6e` | `5030e6a968444b4f0f78e00ce53b4ccee4a77af7` | Clean |
| 2 | `cloud-agent/015-docs` | `2d2ceb8944a387b682789a08fe0c403867d522cd` | `e9c8bcfb8b2cb94d1b75ff2ceb92041e9d223435` | Clean |
| 3 | `cloud-agent/015-tests` | `acedc466407cc1b482dbf7c70cfd6e2bd9b39949` | `5d76b52c83d2fb6173b6accbcf59bc8f85d51b36` | Clean |
| 4 | `cloud-agent/015-release` | `7ce834c8afa076069590bffe3138df5a8abb8612` | `7015e3c58996be6e094a69f3b6df927bf3b52206` | Clean |
| 5 | `cloud-agent/install-verify` | `3424e154934cf00c8d8bc086da3d81b83ed6b52f` | `929b9529cd8d9d1059e391ef4ccbd13569c072f9` | Clean |
| 6 | `cloud-agent/rollback` | `de4dec0dafb2d63e598db02c980af4aab9e86fcd` | `f7bf6f20d97226b2e74d920a37501f1af703cc60` | Clean |
| 7 | `cloud-agent/migration` | `8a86038527b999ef4c1811b96e9217a20495d5db` | `29ba778b9c2ba690fa634f93eca9dc5e7d3cd3fa` | Clean |
| 8 | `cloud-agent/baddata` | `bb59063d81e15a3ff1d0c5255f86e0e8bd5bc0a5` | `07d8463d0838e19f3c4a868b3545e107cbadb543` | Clean |
| 9 | `cloud-agent/multiprofile` | `2c6900cbc9021a8dc034ab7baa5ea09445cc2f75` | `f6545eddcd942bfd75e1505133ba7db7050e87f2` | Clean |

What each branch contributed:

- `015-proposal`: `CLOUD-SURVEY.md` and the labeled `desktop/plugin.js` comment.
- `015-docs`: `docs/install-upgrade-rollback.md`, plus README and hackathon-guide pointers.
- `015-tests`: `harness/named-chat-route.mjs`.
- `015-release`: 0.15.0 changelog and version bump in `package.json`, `package-lock.json`, `plugin.yaml`, `dashboard/manifest.json`, and `_PLUGIN_VERSION`.
- `install-verify`: `scripts/verify-fresh-install.sh`.
- `rollback`: `ROLLBACK.md`.
- `migration`: `MIGRATION.md`, plus changelog, README, and install-note pointers.
- `baddata`: `harness/named-chat-baddata.mjs`.
- `multiprofile`: `harness/multiprofile.mjs`.

After the nine merges, version fields all read `0.15.0`.

## Conflicts

None. Every merge completed with the ort strategy and no unmerged paths. No conflict markers remain in the tree.

Overlapping files (`CLOUD-SURVEY.md`, `desktop/plugin.js`, `harness/named-chat-route.mjs`, README, install notes, changelog, and the version files) were identical across the stacked branches, so Git kept one copy of each.

## First three tests

The first three tests are the first three Node suites in `scripts/validate.sh`, after `node --check desktop/plugin.js`. They were run on this consolidated tree after `npm ci`.

| # | Command | Result |
| --- | --- | --- |
| 1 | `node --experimental-vm-modules tests/provider_usage_logic_test.mjs` | Pass (`exit 0`; `profile_scoped_toolbar_query_suite=PASS`, `resolver_fixture_suite=PASS`, `coverage_inventory_suite=PASS`, `google_ai_ultra_suite=PASS`) |
| 2 | `node --experimental-vm-modules tests/provider_scope_behavior_test.mjs` | Pass (`exit 0`; `provider_scope_behavior_suite=PASS`) |
| 3 | `node --experimental-vm-modules tests/provider_render_test.mjs` | Pass (`exit 0`; `provider_real_render_smoke=PASS`) |

`node --check desktop/plugin.js` also passed before those three suites.

Python gates in `scripts/validate.sh` were not part of this first-three run. This checkout has `python3` and no `python` command.
