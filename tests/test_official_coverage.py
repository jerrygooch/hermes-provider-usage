"""Official coverage: bundled profiles plus static auth rows, no account probes.

Canonical ids come from ``providers.bundled_profiles()`` and
``hermes_cli.auth._REGISTRY_ROWS``. Aliases are not extra providers.
Scheduled meters, supported hooks, and inventory-only ids are separate.
The suite does not call a usage hook or an account endpoint while building
the report. The Nous row is checked through the real dispatcher.
"""

import importlib.util
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import httpx

ROOT = Path(__file__).resolve().parent.parent
BACKEND_PATH = ROOT / "dashboard" / "plugin_api.py"

_HOME = tempfile.mkdtemp(prefix="provider-usage-coverage-home-")
os.environ["HERMES_HOME"] = _HOME

# Static rows shared by v0.23.6 and v1.0.0. Bundled profiles add the rest.
REGISTRY_IDS = (
    "nous", "openai-codex", "openai-api", "xai-oauth", "qwen-oauth", "lmstudio",
    "zai", "kimi-coding", "kimi-coding-cn", "stepfun", "arcee", "gmi", "actual",
    "minimax", "minimax-oauth", "anthropic", "alibaba", "alibaba-coding-plan",
    "minimax-cn", "deepseek", "xai", "nvidia", "ai-gateway", "opencode-zen",
    "opencode-go", "kilocode", "huggingface", "xiaomi", "tencent-tokenhub",
    "tencent-tokenplan", "ollama-cloud", "bedrock", "vertex", "azure-foundry",
)
CORE_FETCHERS = ("anthropic", "openai-codex", "openrouter")
SCHEDULED_METERS = frozenset({
    "openai-codex", "anthropic", "openrouter", "opencode-go",
    "deepseek", "ollama-cloud", "xai-oauth",
})


def load_backend():
    module_name = "provider_usage_plugin_api_official_coverage"
    spec = importlib.util.spec_from_file_location(module_name, BACKEND_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


backend = load_backend()


def _host_profile_ids():
    from providers import bundled_profiles

    return [profile.name for profile in bundled_profiles()]


class OfficialCoverageTests(unittest.TestCase):
    def test_profiles_and_registry_split_lanes_without_probes(self):
        import hermes_cli.auth as auth

        def boom(*_args, **_kwargs):
            raise AssertionError("live registry, credential, or account read")

        with mock.patch.object(type(auth.PROVIDER_REGISTRY), "__getitem__", boom), \
             mock.patch.object(type(auth.PROVIDER_REGISTRY), "items", boom), \
             mock.patch.object(type(auth.PROVIDER_REGISTRY), "get", boom), \
             mock.patch("agent.secret_scope.get_secret", side_effect=boom), \
             mock.patch.object(httpx, "Client", side_effect=boom):
            report = backend._official_coverage()

        self.assertTrue(report["ok"], report)
        self.assertFalse(report["probed"])
        self.assertEqual(
            report["sources"],
            ["hermes_cli.auth._REGISTRY_ROWS", "providers.bundled_profiles"],
        )
        profile_ids = _host_profile_ids()
        expected_ids = list(REGISTRY_IDS) + [ident for ident in profile_ids if ident not in REGISTRY_IDS]
        self.assertEqual([row["id"] for row in report["inventory"]], expected_ids)
        self.assertEqual(report["inventory_count"], len(expected_ids))
        self.assertEqual(
            report["inventory_count"],
            report["scheduled_meter_count"] + report["supported_hook_only_count"] + report["inventory_only_count"],
        )
        self.assertEqual(
            [row["id"] for row in report["quota"]],
            [row["id"] for row in report["scheduled_meters"]],
        )
        self.assertEqual(report["quota_count"], report["scheduled_meter_count"])
        lanes = {row["id"]: row["lane"] for row in report["inventory"]}
        self.assertEqual({ident for ident, lane in lanes.items() if lane == "scheduled_meter"}, SCHEDULED_METERS)
        self.assertEqual([row["id"] for row in report["supported_hooks"]], ["opencode-go"])
        self.assertEqual(report["supported_hook_only_count"], 0)
        self.assertEqual(lanes["nous"], "inventory")
        if "gemini" in lanes:
            self.assertEqual(lanes["gemini"], "inventory")
        self.assertEqual(lanes["opencode-zen"], "inventory")
        self.assertEqual(lanes["opencode-go"], "scheduled_meter")
        self.assertNotIn("google", lanes)
        self.assertNotIn("or", lanes)

        by_id = {row["id"]: row for row in report["inventory"]}
        bundles = {entry["id"]: entry["providers"] for entry in report["multi_provider_bundles"]}
        self.assertNotIn("providers", bundles, "plain ProviderProfile instances collapsed into a false bundle")
        if "gemini" in by_id:
            self.assertEqual(by_id["gemini"]["aliases"], ["google", "google-gemini", "google-ai-studio"])
            self.assertEqual(by_id["gemini"]["bundle"], "google")
            self.assertFalse(by_id["gemini"]["hidden"])
            self.assertEqual(report["aliases"]["google"], "gemini")
            self.assertIn("gemini", report["profile_ids_outside_registry"])
            expected_google_bundle = [
                ident for ident in ("gemini", "google-ai-ultra", "solstice") if ident in by_id
            ]
            self.assertEqual(bundles["google"], expected_google_bundle)
        else:
            self.assertNotIn("google", report["aliases"])
            self.assertNotIn("gemini", report["profile_ids_outside_registry"])
        if "solstice" in by_id:
            self.assertTrue(by_id["solstice"]["hidden"])
            self.assertEqual(by_id["solstice"]["bundle"], "google")
        self.assertEqual(by_id["openrouter"]["source"], "profile")
        self.assertTrue(by_id["openrouter"]["core_fetcher"])
        self.assertEqual(by_id["openai-api"]["source"], "registry")
        self.assertIsNone(by_id["openai-api"]["bundle"])
        self.assertEqual(by_id["xai-oauth"]["source"], "registry")
        self.assertTrue(by_id["xai-oauth"]["host_brokered"])
        self.assertFalse(by_id["nous"]["usage_hook"])
        self.assertFalse(by_id["nous"]["core_fetcher"])
        self.assertEqual(by_id["nous"]["unsupported_reason"], "no_core_fetcher_no_profile_hook")
        self.assertEqual(by_id["opencode-zen"]["unsupported_reason"], "access_check_not_a_meter")
        self.assertTrue(by_id["opencode-go"]["usage_hook"])
        self.assertEqual(by_id["arcee"]["reader"], "unscheduled")
        self.assertEqual(report["aliases"]["or"], "openrouter")
        self.assertEqual(report["aliases"]["nous-portal"], "nous")
        if "google" in bundles:
            self.assertIn("gemini", bundles["google"])
        self.assertEqual(bundles["opencode-zen"], ["opencode-zen", "opencode-go"])
        self.assertEqual(bundles["alibaba"], [
            "alibaba", "alibaba-cn", "alibaba-token-plan", "alibaba-token-plan-cn",
        ])
        self.assertEqual(bundles["alibaba-coding-plan"], ["alibaba-coding-plan", "alibaba-coding-plan-cn"])
        self.assertEqual(bundles["commandcode"], ["commandcode", "commandcode-anthropic"])
        self.assertEqual(bundles["kimi-coding"], ["kimi-coding", "kimi-coding-cn"])
        self.assertEqual(bundles["minimax"], ["minimax", "minimax-oauth", "minimax-cn"])
        self.assertEqual(tuple(report["core_usage_fetchers"]), CORE_FETCHERS)
        self.assertIn("openrouter", report["profile_ids_outside_registry"])
        self.assertEqual(
            report["registry_ids_without_profile"],
            ["openai-api", "xai-oauth", "tencent-tokenplan"],
        )
        self.assertEqual(report["unscheduled_readers"], ["arcee", "deepinfra", "fireworks", "novita"])
        self.assertEqual(
            report["inventory_count"],
            len(report["quota"]) + len(report["inventory_only"]) + report["supported_hook_only_count"],
        )
        if "copilot" not in profile_ids:
            outside_registry = [ident for ident in profile_ids if ident not in REGISTRY_IDS]
            self.assertEqual(report["inventory_count"], len(expected_ids))
            self.assertEqual(report["scheduled_meter_count"], len(SCHEDULED_METERS))
            self.assertEqual(
                report["inventory_only_count"],
                len(expected_ids) - len(SCHEDULED_METERS) - report["supported_hook_only_count"],
            )
            self.assertEqual(len(report["profile_ids_outside_registry"]), len(outside_registry))
        blob = json.dumps(report)
        self.assertNotIn("sk-", blob)
        self.assertNotIn("Bearer", blob)
        self.assertNotIn("access_token", blob)

    def test_plain_profile_instances_keep_their_plugin_bundle(self):
        records = {record["id"]: record for record in backend._bundled_profile_records()}
        self.assertNotIn(
            "providers",
            {record["bundle"] for record in records.values() if record["bundle"]},
            "plain ProviderProfile instances must not collapse into the providers.base directory",
        )
        if "openai-codex" in records:
            self.assertEqual(records["openai-codex"]["bundle"], "openai-codex")

    def test_diagnostics_and_source_do_not_guess_a_nous_reader(self):
        payload = backend.diagnostics()
        coverage = payload["official_coverage"]
        self.assertGreater(coverage["inventory_count"], len(REGISTRY_IDS))
        self.assertFalse(coverage["probed"])
        inventory_ids = {row["id"] for row in coverage["inventory"]}
        self.assertIn("nous", inventory_ids)
        if "gemini" in _host_profile_ids():
            self.assertIn("gemini", inventory_ids)
        else:
            self.assertNotIn("gemini", inventory_ids)
        source = BACKEND_PATH.read_text(encoding="utf-8")
        self.assertNotIn("_fetch_portal_account", source)
        self.assertNotIn("hermes_cli.nous_account", source)
        self.assertNotIn("read_nous_portal_account", source)
        self.assertNotIn("get_nous_portal_account_info", source)
        self.assertNotIn("_PUBLIC_NOUS_ACCOUNT_READERS", source)

    def test_released_nous_profile_has_no_hook_and_dispatch_stays_unavailable(self):
        from agent.account_usage import fetch_account_usage
        from providers import bundled_profiles
        from providers.base import ProviderProfile

        nous = next(profile for profile in bundled_profiles() if profile.name == "nous")
        self.assertIs(type(nous).fetch_account_usage, ProviderProfile.fetch_account_usage)
        go = next(profile for profile in bundled_profiles() if profile.name == "opencode-go")
        self.assertIsNot(type(go).fetch_account_usage, ProviderProfile.fetch_account_usage)

        def boom(request):
            raise AssertionError(f"account transport must not run for nous: {request.url}")

        real_client = httpx.Client

        def factory(*args, **kwargs):
            kwargs["transport"] = httpx.MockTransport(boom)
            return real_client(*args, **kwargs)

        with mock.patch.object(httpx, "Client", factory):
            snapshot = fetch_account_usage("nous", read_only=True)
            row = backend._fetch_nous()
        self.assertIsNone(snapshot)
        self.assertFalse(row["available"])
        self.assertEqual(row["limits"], [])
        self.assertIn("unavailable", row["unavailable_reason"])


if __name__ == "__main__":
    unittest.main()
