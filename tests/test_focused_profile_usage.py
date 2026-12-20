"""Focused-profile usage must not borrow another profile's account rows.

A Desktop socket homed on one profile can ask this backend about the focused
bot. A profile that does not exist, or that has not enabled this plugin, is a
setup state: name that profile, tell the operator what to do, and return no
quota, balance, or local-activity figures.
"""

import importlib.util
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_PATH = ROOT / "dashboard" / "plugin_api.py"

_HOME = tempfile.mkdtemp(prefix="provider-usage-focused-profile-")
os.environ["HERMES_HOME"] = _HOME


def load_backend():
    module_name = "provider_usage_plugin_api_focused_profile"
    spec = importlib.util.spec_from_file_location(module_name, BACKEND_PATH)
    module = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = module
    spec.loader.exec_module(module)
    return module


backend = load_backend()


class FocusedProfileGateTests(unittest.TestCase):
    def test_unknown_focused_profile_is_guided_setup_without_account_rows(self):
        """A new bot name must not 404 into the active profile's plugin story
        and must not carry quota windows from any account."""
        try:
            data = backend.overview({
                "profile": "brand-new-bot",
                "active_provider": "openai-codex",
            })
        except Exception as exc:
            detail = getattr(exc, "detail", exc)
            self.fail(
                "focused profile brand-new-bot raised "
                f"{type(exc).__name__}: {detail} instead of a guided setup "
                "with account_profile brand-new-bot, setup.status missing_profile, "
                "and providers []"
            )
        self.assertEqual(data["account_profile"], "brand-new-bot")
        self.assertEqual(data["setup"]["status"], "missing_profile")
        self.assertEqual(data["setup"]["profile"], "brand-new-bot")
        self.assertIn("Settings", data["setup"]["action"])
        self.assertTrue(data["setup"]["verify"])
        self.assertEqual(data["providers"], [])
        self.assertNotIn("used_percent", json.dumps(data))

    def test_disabled_focused_profile_is_guided_setup_without_credential_reads(self):
        """An existing bot that has not enabled this plugin keeps its credentials
        unread. The payload is a setup card, not the active profile's quota."""
        from unittest import mock

        opted_out = Path(_HOME) / "opted-out"
        opted_out.mkdir()
        (opted_out / "config.yaml").write_text(
            "plugins:\n  enabled: []\n  disabled:\n    - jg-provider-usage\n",
            encoding="utf-8",
        )
        reads = []

        def _refuse_read(provider, identity_id=None):
            reads.append(provider)
            return None

        import hermes_cli.web_server_profiles as profiles

        real_resolve = profiles._resolve_profile_dir

        def _resolve(name):
            if name == "opted-out":
                return opted_out
            return real_resolve(name)

        with mock.patch.object(profiles, "_resolve_profile_dir", _resolve), \
             mock.patch.object(backend, "_core_usage", _refuse_read):
            try:
                data = backend.overview({
                    "profile": "opted-out",
                    "active_provider": "openai-codex",
                })
            except Exception as exc:
                detail = getattr(exc, "detail", exc)
                self.fail(
                    "disabled focused profile opted-out raised "
                    f"{type(exc).__name__}: {detail} instead of setup.status "
                    "plugin_disabled with providers [] and no credential reads"
                )
        self.assertEqual(reads, [])
        self.assertEqual(data["account_profile"], "opted-out")
        self.assertEqual(data["setup"]["status"], "plugin_disabled")
        self.assertEqual(data["providers"], [])
        self.assertNotIn("used_percent", json.dumps(data))

    def test_enabled_plus_disabled_focused_profile_keeps_disabled_precedence(self):
        """An enabled list entry never overrides an explicit disabled entry."""
        from unittest import mock

        both = Path(_HOME) / "enabled-and-disabled"
        both.mkdir()
        (both / "config.yaml").write_text(
            "plugins:\n  enabled:\n    - jg-provider-usage\n  disabled:\n    - jg-provider-usage\n",
            encoding="utf-8",
        )
        reads = []

        import hermes_cli.web_server_profiles as profiles

        real_resolve = profiles._resolve_profile_dir

        def _resolve(name):
            return both if name == "enabled-and-disabled" else real_resolve(name)

        with mock.patch.object(profiles, "_resolve_profile_dir", _resolve), \
             mock.patch.object(backend, "_core_usage", side_effect=lambda *args, **kwargs: reads.append(args)):
            data = backend.overview({"profile": "enabled-and-disabled"})

        self.assertEqual(reads, [])
        self.assertEqual(data["setup"]["status"], "plugin_disabled")
        self.assertEqual(data["providers"], [])
        self.assertNotIn("local_usage", data)
        self.assertNotIn("used_percent", json.dumps(data))

    def test_enabled_focused_profile_uses_its_own_quota_not_the_socket(self):
        """An enabled bot is read under that home. A snapshot that only the
        socket home would produce must not be labeled as the focused bot."""
        from types import SimpleNamespace
        from unittest import mock

        chosen = Path(_HOME) / "chosen"
        chosen.mkdir()
        (chosen / "config.yaml").write_text(
            "plugins:\n  enabled:\n    - jg-provider-usage\n",
            encoding="utf-8",
        )
        chosen_key = str(chosen.resolve())
        homes = []

        def _read(provider, identity_id=None):
            from hermes_constants import get_hermes_home
            home = str(Path(get_hermes_home()).resolve())
            homes.append((provider, home))
            if provider != "openai-codex":
                return None
            own = home == chosen_key
            return SimpleNamespace(
                raw={
                    "plan_type": "pro" if own else "plus",
                    "rate_limit": {
                        "primary_window": {
                            "used_percent": 3 if own else 99,
                            "reset_at": 1800000000,
                            "limit_window_seconds": 18000,
                        }
                    },
                },
                source="usage_api",
                plan="own" if own else "socket",
                windows=(),
                details=(),
            )

        import hermes_cli.web_server_profiles as profiles

        real_resolve = profiles._resolve_profile_dir

        def _resolve(name):
            if name == "chosen":
                return chosen
            return real_resolve(name)

        with mock.patch.object(profiles, "_resolve_profile_dir", _resolve), \
             mock.patch.object(backend, "_core_usage", _read):
            data = backend.overview({
                "profile": "chosen",
                "active_provider": "openai-codex",
            })
        self.assertNotIn("setup", data)
        row = next(item for item in data["providers"] if item["id"] == "openai-codex")
        self.assertEqual(data["account_profile"], "chosen")
        self.assertEqual(row["plan"], "ChatGPT Pro 20x")
        self.assertEqual(row["limits"][0]["windows"][0]["used_percent"], 3.0)
        self.assertTrue(homes)
        self.assertTrue(all(home == chosen_key for _provider, home in homes))
        self.assertNotIn("99", json.dumps(row["limits"]))


if __name__ == "__main__":
    unittest.main()
