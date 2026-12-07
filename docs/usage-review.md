# 0.11.0 design review (historical)

The Next request card described below was removed in 0.11.1. The coverage inventory remains.

Sample-data component harness only. No account was called, and no credential was read. Navigation (sidebar glyph, palette, pinned View all) was left as it is in this tree so it does not contradict the uncommitted navigation refresh in `provider-usage-desktop-refresh`.

## What the others actually ship

Primary READMEs, not catalog blurbs:

- PhoeniXAbhisheK `provider-usage` sorts the popover by risk, groups **Needs attention**, and projects burn (`full ~2d`) from saved history.[1] Several other GitHub repos reuse that same status-bar description; they were not treated as separate products.
- Plan Usage warns when the starred pool account is out and names the account Hermes will move to. It says Hermes switches accounts on its own.[2]
- usage-stats labels a column **Decide**, but that cell is "click the chip for a popover of every provider with data."[3]
- Provider Limits keeps unknown values unknown and does not combine incompatible windows. Its compact chip is the weekly window, with pace when the provider makes pace meaningful.[4]
- account-usage shows the focused session's most-constrained window and reset countdown.[5]
- hermes-usage-dashboard is Hermes's own token and cache log, not the next provider request.[6]
- model-usage-status labels unavailable and stale states and does not infer allowance from local tokens. It covers Claude and Codex.[7]
- hermes-claude-usage-statusbar is a ring for the Claude limit closest to full.[8]
- hermes-desktop-statusbar is context percent, cache hit, and tokens per second, not a provider allowance.[9]

None of those READMEs describe a same-window-kind context line that refuses to treat a percent as capacity, refuses to treat a remaining balance as the next charge, and does not claim what Hermes pool routing will do.

## What this tree adds

`nextRequestDecision` reads figures already on the overview payload. It does not route requests. Hermes pool routing is separate and is not shown.

- Healthy governing window (more than 15% left): **Stay**. No other account is listed.
- Tight window (1–15% left): **Tight**. Another account appears only when its own default window is the same kind. The figure is context, not a larger allowance and not a recommendation.
- A different cap or window is not compared. A weekly percent is not shown beside a 5-hour percent.
- Exhausted window with a reset and no usable paid balance: **Wait**. A reported balance of 0 is named as a zero report, not shown as `$0.00`, and not turned into a claim that the account cannot fund a request.
- Exhausted window with a positive reported balance: the headline is the remaining balance. That amount is not called the next request's charge.
- Unknown, missing, or unavailable usage stays unknown. It is not proof of anything about funding.
- A dollar balance is named and not compared with a percent window.
- A missing remaining percent is omitted. It is not turned into 0%.
- A spark model retargets only a row that has a spark limit. Another provider keeps its own default window.
- A stale read is labeled on the card: last successful read, not a fresh account check.

The full page also renders `official_coverage.quota` and `official_coverage.inventory_only` as a compact searchable inventory. Lists stay inside collapsed disclosures. A missing payload, a failed report, or missing lists stay empty. Nothing is invented, and no credential is read to fill them. The sample fixture says the list was not probed.

The card and inventory use current Desktop portal tokens with fallbacks: `--portal-font-display`, `--portal-type-display-sm-size` (1.25rem in the local checkout), `--portal-radius-card` (4px), `--portal-type-caption-size`, `--portal-tracking-caption`, and `--portal-font-body`. Accent marks a funded stay or a reported positive balance. Orange is tight, and also the stale label. The sidebar still registers `codicon: 'gauge'`. **View all providers** stays inside the popover. The coverage inventory is page-only.

## Measured harness

Real `desktop/plugin.js` plus real SDK primitives in Chromium. Fixture `next-request-decision`. Not a packaged Electron screenshot.

| Width | Decision card | Coverage inventory | Overflow | Chip button |
| --- | --- | --- | --- | --- |
| 420px | 384×303 at x=18, y=74 | 384×203 at x=18, y=376 | 0px on both (`scrollWidth` 381/382, `clientWidth` 381/382) | 93×16, text `Codex · 5h 8%`, under the 230px cap |
| 760px | 724×225 at x=18, y=74 | 724×186 at x=18, y=299 | 0px on both (`scrollWidth` 721/722, `clientWidth` 721/722) | 93×16, same label |

Accent resolved to `#0053fd`. Visible decision copy: **Low room on Codex**, 5-hour reports 8% left, same window kind on Claude at 70% left, DeepSeek was not compared. The other-providers list still shows DeepSeek `$18.40` as its own balance. That figure is not used as a comparison. Visible inventory copy: **Official coverage**, 2 quota reads, 1 inventory only, registry list only, no account was probed. Search and the two disclosures are in the card. The row names stay inside the collapsed disclosures.

Lifecycle in the same capture: default with backend, ChaosForge without the backend, return to default. Pane and chip recovered. No wrong-account figure while the backend was missing.

## Tests

Node UI suites on this tree, after the decision and inventory change:

- `provider_usage_logic_test.mjs` including `next_request_decision_suite=PASS`
- `provider_render_test.mjs` `provider_real_render_smoke=PASS` (decision copy, stale label, coverage inventory, portal token strings, View all still present)
- `plugin_lifecycle_test.mjs` `plugin_lifecycle_suite=PASS`
- `provider_scope_behavior_test.mjs` `provider_scope_behavior_suite=PASS`
- `running_agents_footer_test.mjs` `running_agents_footer_suite=PASS`

Harness: `node harness/verify.mjs --fixture next-request-decision` passed both widths and the lifecycle scenario.

This UI change does not edit `dashboard/`. The coverage inventory only renders `official_coverage` when that field is already on the payload.

Final integrated check: `npm run check` against the pristine Hermes v0.23.6 source passed all five JavaScript suites and Python discovery (261 tests, 11 skipped), definition validation and backend compilation. Live billing accounts and packaged Electron were not exercised.

## Sources

[1] https://github.com/PhoeniXAbhisheK/hermes-plugin-provider-usage/blob/main/README.md — PhoeniXAbhisheK provider-usage README
[2] https://github.com/ziadelboshy/hermes-plan-usage/blob/main/README.md — Plan Usage README
[3] https://github.com/meviusisback/usage-stats/blob/main/README.md — usage-stats README
[4] https://github.com/JaimeMarques/hermes-provider-limits/blob/main/README.md — Hermes Provider Limits README
[5] https://github.com/Raysukezaa/hermes-account-usage-plugin/blob/main/README.md — account-usage README
[6] https://github.com/PowerfulAnts/hermes-usage-dashboard/blob/main/README.md — hermes-usage-dashboard README
[7] https://github.com/krapwoo/hermes-model-usage-status/blob/main/README.md — model-usage-status README
[8] https://github.com/b-coimbra/hermes-plugins/blob/main/README.md — hermes-plugins README
[9] https://github.com/denohk/hermes-desktop-statusbar/blob/main/README.md — hermes-desktop-statusbar README
