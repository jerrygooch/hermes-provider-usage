# Changelog

## 0.15.0 — named-chat route harness, install notes, and survey record

Prepares Provider Usage **0.15.0** from the 0.15 proposal, docs, and tests lanes. Desktop usage meters, balances, and reset behavior stay the same as released **0.12.0**. Version fields move from `0.12.0` to `0.15.0`.

- **Version bump**: `package.json`, `package-lock.json`, `plugin.yaml`, `dashboard/manifest.json`, and `_PLUGIN_VERSION` in `dashboard/plugin_api.py` all report `0.15.0`. Diagnostics, the user-agent string, and the reporter URL follow `_PLUGIN_VERSION`.
- **Named-chat route harness**: `harness/named-chat-route.mjs` mounts the real `desktop/plugin.js` and checks that a named chat keeps its own `session.info` route, that switching named chats does not inherit the previous chat's provider, and that opening usage navigates to `/jg-provider-usage` without rewriting that path with a chat provider. Run with `node --experimental-vm-modules harness/named-chat-route.mjs`. Hermes does not load this harness as plugin runtime.
- **Install, upgrade, and rollback notes**: `docs/install-upgrade-rollback.md`, plus README and hackathon-guide pointers, document the released 0.12.0 pin, candidate review installs, `hermes plugins update` refusing to move a `--ref` pin, and rollback to `main` commit `6a67dc32406627381b92a645ebd4529dff2dce8a`.
- **Migration note**: `MIGRATION.md` records that 0.14.2 is not a version in this repository, and gives the live-tested steps to pin 0.15.0 from the versions that do exist.
- **Cloud survey**: `CLOUD-SURVEY.md` records what this repository contains, which documented gates this cloud checkout can finish, and which gallery scenes are missing or stale.
- **Labeled plugin.js comment**: the top of `desktop/plugin.js` carries `PROPOSAL — NOT A RECOVERED ORIGINAL`. That comment is a harness-diff marker. It is not a recovered original, commit `3766b7c` is not in this repository, and runtime behavior is unchanged.

## 0.12.0 — Google AI Ultra OAuth status and local 5h / 7d / 30d Hermes usage

Recognizes Google AI Ultra OAuth (`google-ai-ultra` and its aliases) instead of showing it as an unknown custom provider.

- **OAuth connection details**: reads non-secret account status via Hermes’s Google provider profile — connected email, device-bound ES256 DPoP badge, live 7-day OAuth grant expiry countdown (warning under 24 hours and on expiry), granted scopes, supported plan models, active 429 monthly-pool cooldowns, and direct manage links (`ai.dev/connect`, Google Account connections, Antigravity, AI Studio).
- **Local Hermes usage windows**: aggregates read-only local `state.db` totals for Google AI Ultra across rolling **5-hour**, **7-day**, and **30-day** windows (requests, input/output/cached/thought tokens, cache hit rate, and 30-day per-model breakdown), labeled explicitly as this-device local accounting rather than Google’s upstream quota cap.
- **Honest quota boundary**: Google does not yet expose a remaining-quota endpoint for third-party Google AI Ultra OAuth (`ai.dev/connect` notes a usage meter is coming soon). If Hermes or Google later exposes a real upstream snapshot, its windows render automatically alongside these panels.

## 0.11.1 — remove the Next request card

The status-bar popover and full page show the provider’s own meters, balances and reset times without repeating them as routing advice. The searchable provider inventory is unchanged.

## 0.11.0 — provider coverage and next-request guidance

The overview now separates providers Hermes supports from providers with usage meters. On Hermes v0.23.6 it lists 51 provider IDs, seven with scheduled quota or balance reads. Search the inventory without connecting an account.

The Next request card shows the focused provider’s reported allowance, reset or remaining balance. Stale and unknown readings are labeled; money is not ranked against percentages. The card does not change routing. Nous now uses the host’s account-usage path and stays unavailable when the host supplies no meter.

## 0.10.6 — the provider list stops hiding signed-in accounts; card text stops being cut

Two defects made the chip look broken next to a working backend.

A provider you sign into through Hermes has no environment key and is usually absent
from `config.yaml` once you switch models, so `xai-oauth` fell out of the provider
inventory entirely: Grok disappeared from the page and the compatibility switch had no
row to fill. And the popover clipped its own text — a rate line, the published peak
schedule and the rate source were wider than the 356px card and were cut by its
overflow guard.

### Changed

- **A signed-in account counts as configured.** Presence for OAuth-only providers comes
  from core's `get_xai_oauth_auth_status`, reduced to a boolean in one statement; the
  snapshot's token field never leaves the probe. Signed out reports as
  known-and-not-configured instead of vanishing.
- **Popover text wraps instead of clipping.** Rate figures wrap under the model name and
  right-align; the peak schedule and the rate source break inside the card.
- **The footer control is centred structurally**, in a flex row in every popover state,
  instead of relying on a button honouring `width: 100%`.
- **Saving a setting refetches usage** rather than leaving stale numbers on screen.

## 0.10.5 — deeper provider coverage

Arcee, Fireworks and DeepInfra readers, each limited to what the vendor documents:
Arcee's token and request totals stay details (never a fake balance); Fireworks spend
uses the `currencyCode` in its own response; DeepInfra's negative Stripe balance reads
as credit on hand, with scoped credits converted from cents. StepFun and Hugging Face
remain unshipped on purpose — StepFun's docs disagree on its host, and Hugging Face needs
an organisation name the key does not carry.

## 0.10.4 — one window vocabulary, and a Novita balance

Every usage window now carries a `kind` (`five_hour`, `daily`, `weekly`, `monthly`,
`rolling`, `custom`) inferred from the provider's own label, so the renderer labels the
same timeframe the same way everywhere. Window order is deliberately untouched: sorting
by kind broke Claude's model-scoped sequence. Adds the Novita balance reader, which
converts the integer 1/10 000 units the API returns into dollars.

## 0.10.3 — a settings surface, and a secure compatibility mode

`GET`/`PUT /settings` over one allowlisted JSON file per profile, with a collapsible
Settings section rendered from that spec. Adds opt-in compatibility mode
(`compat_oauth_reads`) for builds with no xAI broker: it resolves through core's locked
OAuth resolver, never a token file, so a refresh cannot race or revoke the rotation
chain. Includes a live proof against stock 0.23.1 (HTTP 200, real billing payload, no
token in the response or its repr).

## 0.10.2 — provider reports, and a broker capability probe

A `provider-data` issue template, a `report_url` on `/diagnostics`, and a `core_broker`
block that says whether this build can broker a provider at all — so a limited Grok card
is provably an upgrade state rather than a bug. Adds `docs/provider-account-endpoints.md`
(27 providers checked against vendor documentation) and
`docs/fallback-without-core-broker.md`.

## 0.10.1 — refresh observability and an honest chip

Fixes the failure mode where the status-bar chip reads **Usage unavailable** with no
explanation, and makes the next occurrence diagnosable instead of silent.

### Why

The desktop aborts a plugin request at 25s. When an overview refresh failed or ran
long, the chip had no row to render and said "Usage unavailable", while the page kept
showing cached rows behind a "Could not refresh" banner. The two surfaces disagreed
and neither named a cause: provider read failures were logged at `debug`, which the
host does not write, so a real outage looked identical to a slow one.

### Changed

- **Per-provider WARNING logs.** A failed read now logs the provider, elapsed
  milliseconds and a redacted reason (`RuntimeError: …`, `TimeoutError: …`) instead of
  a `debug` line nobody sees.
- **One INFO line per refresh** — profile, row count, unavailable count, duration and
  the failure list — so "nobody asked" is distinguishable from "every read failed".
- **`GET /diagnostics`** (read-only, credential-free) returns the plugin version, the
  refresh budget, the last refresh's row ids, per-provider timings, failures and
  active provider, plus whether this profile's keys resolve through the host's secret
  scope (`present` / `missing` / `raised`). Values are never returned.
- **18s refresh budget.** The backend now answers inside the desktop's 25s cap even
  when a provider hangs: anything unfinished at the deadline becomes an explicit
  `did not answer within 18s` row, and the request returns normally. Previously the
  whole response was lost to the client-side timeout.
- **The chip names the mismatch.** When a response arrives without a row for the
  chat's provider, the chip reads `<Provider> · no data` and its tooltip lists the row
  ids the backend actually reported — instead of an anonymous "Usage unavailable".

### Unchanged

Read-only for usage. No credential leaves the backend, the renderer still receives
only percentages and balances, and the only mutation (the separately gated Codex
banked-reset action) is untouched.

## 0.10.0

Namespaced as `jg-provider-usage`; declarative read-only provider definitions; Claude,
Gemini and Z.ai connection cards; banked-reset preview/confirm; running-agents footer.
