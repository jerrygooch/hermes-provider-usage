"""Tests for Google AI Ultra OAuth status and local Hermes usage window reporting."""

from __future__ import annotations

import importlib.util
import sqlite3
import tempfile
import time
import types
import unittest
from pathlib import Path
from unittest import mock

_ROOT = Path(__file__).resolve().parent.parent
_API_PATH = _ROOT / "dashboard" / "plugin_api.py"
_SPEC = importlib.util.spec_from_file_location("provider_usage_plugin_api_google_test", _API_PATH)
assert _SPEC and _SPEC.loader
backend = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(backend)


def _create_state_db(path: Path, rows: list[tuple], *, include_last_seen: bool = True) -> None:
    conn = sqlite3.connect(str(path))
    try:
        conn.execute(
            """
            CREATE TABLE sessions (
                id TEXT PRIMARY KEY,
                started_at REAL NOT NULL
            )
            """
        )
        if include_last_seen:
            conn.execute(
                """
                CREATE TABLE session_model_usage (
                    session_id TEXT NOT NULL,
                    model TEXT NOT NULL,
                    billing_provider TEXT NOT NULL,
                    input_tokens INTEGER DEFAULT 0,
                    output_tokens INTEGER DEFAULT 0,
                    cache_read_tokens INTEGER DEFAULT 0,
                    cache_write_tokens INTEGER DEFAULT 0,
                    reasoning_tokens INTEGER DEFAULT 0,
                    api_call_count INTEGER DEFAULT 0,
                    last_seen REAL
                )
                """
            )
        else:
            conn.execute(
                """
                CREATE TABLE session_model_usage (
                    session_id TEXT NOT NULL,
                    model TEXT NOT NULL,
                    billing_provider TEXT NOT NULL,
                    input_tokens INTEGER DEFAULT 0,
                    output_tokens INTEGER DEFAULT 0,
                    cache_read_tokens INTEGER DEFAULT 0,
                    cache_write_tokens INTEGER DEFAULT 0,
                    api_call_count INTEGER DEFAULT 0
                )
                """
            )
        seen_sessions: set[str] = set()
        for row in rows:
            sid, started_at = row[0], row[1]
            if sid not in seen_sessions:
                conn.execute("INSERT INTO sessions (id, started_at) VALUES (?, ?)", (sid, started_at))
                seen_sessions.add(sid)
            if include_last_seen:
                conn.execute(
                    """
                    INSERT INTO session_model_usage
                    (session_id, model, billing_provider, input_tokens, output_tokens,
                     cache_read_tokens, cache_write_tokens, reasoning_tokens, api_call_count, last_seen)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (sid, *row[2:]),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO session_model_usage
                    (session_id, model, billing_provider, input_tokens, output_tokens,
                     cache_read_tokens, cache_write_tokens, api_call_count)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (sid, row[2], row[3], row[4], row[5], row[6], row[7], row[9]),
                )
        conn.commit()
    finally:
        conn.close()


class GoogleAiUltraTests(unittest.TestCase):
    def test_aliases_resolve_to_google_ai_ultra(self) -> None:
        for raw in ("google-ai-ultra", "custom:google-ai-ultra", "google-account", "solstice", "solstice-oauth"):
            self.assertEqual(backend._canonical(raw), "google-ai-ultra")

    def test_google_ai_ultra_status_sanitizes_and_never_leaks_secrets(self) -> None:
        fake_profile = types.SimpleNamespace(
            fallback_models=("gemini-4-hydrogen", "gemini-4-neon"),
            account_status=lambda: {
                "logged_in": True,
                "expired": False,
                "account_email": "alice@example.com",
                "sub": "117573325696890277512",
                "expires_at": "2026-12-10T06:00:00Z",
                "refresh_token_expires_at": "2026-12-17T04:00:00Z",
                "has_refresh_token": True,
                "storage_backend": "file",
                "inherited_from_default": False,
                "access_token": "ya29.SECRET_SHOULD_NOT_APPEAR",
                "refresh_token": "1//SECRET_REFRESH",
                "accounts": [
                    {
                        "sub": "117573325696890277512",
                        "email": "alice@example.com",
                        "has_dpop_key": True,
                        "granted_scopes": [
                            "https://www.googleapis.com/auth/generative-language.peruserquota",
                            "https://www.googleapis.com/auth/userinfo.email",
                            "openid",
                        ],
                    }
                ],
            },
        )
        with mock.patch.object(backend, "_google_ai_ultra_profile", return_value=fake_profile):
            status = backend._google_ai_ultra_status()
        self.assertIsNotNone(status)
        assert status is not None
        self.assertTrue(status["logged_in"])
        self.assertFalse(status["expired"])
        self.assertEqual(status["email"], "alice@example.com")
        self.assertTrue(status["dpop_bound"])
        self.assertEqual(status["scopes"], ["generative-language.peruserquota", "email", "openid"])
        self.assertEqual(status["supported_models"], ["gemini-4-hydrogen", "gemini-4-neon"])
        serialized = str(status)
        self.assertNotIn("SECRET_SHOULD_NOT_APPEAR", serialized)
        self.assertNotIn("SECRET_REFRESH", serialized)
        self.assertNotIn("117573325696890277512", serialized)

    def test_fetch_google_ai_ultra_connected_without_upstream_meter(self) -> None:
        fake_status = {
            "logged_in": True,
            "expired": False,
            "email": "alice@example.com",
            "access_expires_at": "2026-12-10T06:00:00Z",
            "session_expires_at": "2026-12-17T04:00:00Z",
            "has_refresh_token": True,
            "dpop_bound": True,
            "storage_backend": "file",
            "inherited_from_default": False,
            "account_count": 1,
            "scopes": ["generative-language.peruserquota", "email"],
            "supported_models": ["gemini-4-hydrogen", "gemini-4-neon"],
        }
        fake_local = {
            "source": "local_state_db",
            "scope_note": "local only",
            "windows": [
                {"id": "five_hour", "label": "Last 5 hours", "short_label": "5h", "requests": 4, "total_tokens": 12000}
            ],
            "models_30d": [{"model": "gemini-4-neon", "requests": 4, "total_tokens": 12000}],
        }
        with (
            mock.patch.object(backend, "_core_usage", return_value=None),
            mock.patch.object(backend, "_google_ai_ultra_status", return_value=fake_status),
            mock.patch.object(backend, "_local_usage_windows", return_value=fake_local),
            mock.patch.object(backend, "_google_ai_ultra_cooldown_reset_at", return_value=None),
        ):
            row = backend._fetch_google_ai_ultra()
        self.assertEqual(row["id"], "google-ai-ultra")
        self.assertEqual(row["label"], "Google AI Ultra")
        self.assertTrue(row["available"])
        self.assertTrue(row["configured"])
        self.assertEqual(row["limits"], [])
        self.assertEqual(row["oauth_session"]["email"], "alice@example.com")
        self.assertTrue(row["oauth_session"]["dpop_bound"])
        self.assertEqual(row["local_usage"]["windows"][0]["requests"], 4)
        self.assertTrue(any(link["url"] == "https://ai.dev/connect" for link in row["manage_links"]))

    def test_fetch_google_ai_ultra_expired_grant_marks_unavailable(self) -> None:
        fake_status = {
            "logged_in": False,
            "expired": True,
            "email": "alice@example.com",
            "access_expires_at": None,
            "session_expires_at": "2026-12-09T00:00:00Z",
            "has_refresh_token": False,
            "dpop_bound": True,
            "storage_backend": "file",
            "inherited_from_default": False,
            "account_count": 1,
            "scopes": ["generative-language.peruserquota"],
            "supported_models": [],
        }
        with (
            mock.patch.object(backend, "_core_usage", return_value=None),
            mock.patch.object(backend, "_google_ai_ultra_status", return_value=fake_status),
            mock.patch.object(backend, "_local_usage_windows", return_value=None),
            mock.patch.object(backend, "_google_ai_ultra_cooldown_reset_at", return_value=None),
        ):
            row = backend._fetch_google_ai_ultra()
        self.assertFalse(row["available"])
        self.assertTrue(row["configured"])
        self.assertIn("7-day OAuth sign-in expired", row["unavailable_reason"])
        self.assertTrue(row["oauth_session"]["expired"])

    def test_fetch_google_ai_ultra_preserves_future_core_snapshot_windows(self) -> None:
        fake_snapshot = types.SimpleNamespace(provider="google-ai-ultra")
        serialized_row = {
            **backend._base("google-ai-ultra", title="Google AI Ultra plan", source="core", plan="Google AI Ultra"),
            "available": True,
            "limits": [{"label": "Monthly allowance", "windows": [{"label": "Monthly", "remaining_percent": 72.0}]}],
        }
        fake_status = {
            "logged_in": True,
            "expired": False,
            "email": "alice@example.com",
            "access_expires_at": None,
            "session_expires_at": "2026-12-17T04:00:00Z",
            "has_refresh_token": True,
            "dpop_bound": True,
            "storage_backend": "file",
            "inherited_from_default": False,
            "account_count": 1,
            "scopes": ["generative-language.peruserquota"],
            "supported_models": ["gemini-4-neon"],
        }
        with (
            mock.patch.object(backend, "_core_usage", return_value=fake_snapshot),
            mock.patch.object(backend, "_serialize_snapshot", return_value=serialized_row),
            mock.patch.object(backend, "_google_ai_ultra_status", return_value=fake_status),
            mock.patch.object(backend, "_local_usage_windows", return_value={"source": "local_state_db", "windows": [], "models_30d": []}),
            mock.patch.object(backend, "_google_ai_ultra_cooldown_reset_at", return_value=None),
        ):
            row = backend._fetch_google_ai_ultra()
        self.assertTrue(row["available"])
        self.assertEqual(row["limits"][0]["windows"][0]["remaining_percent"], 72.0)
        self.assertEqual(row["oauth_session"]["email"], "alice@example.com")
        self.assertEqual(row["local_usage"]["source"], "local_state_db")

    def test_local_usage_windows_aggregates_5h_7d_30d_and_models(self) -> None:
        now = 1_800_000_000.0
        rows = [
            # Within 5h
            ("s1", now - 3600, "gemini-4-neon", "google-ai-ultra", 1000, 200, 3000, 0, 50, 5, now - 1800),
            # Within 7d (outside 5h)
            ("s2", now - 3 * 86400, "gemini-4-hydrogen", "google-ai-ultra", 2000, 500, 1000, 0, 100, 3, now - 3 * 86400),
            # Within 30d (outside 7d)
            ("s3", now - 15 * 86400, "gemini-4-neon", "google-ai-ultra", 4000, 800, 2000, 0, 0, 2, now - 15 * 86400),
            # Older than 30d (excluded)
            ("s4", now - 40 * 86400, "gemini-4-neon", "google-ai-ultra", 99999, 9999, 9999, 0, 0, 99, now - 40 * 86400),
            # Different provider (excluded)
            ("s5", now - 600, "gpt-5", "openai-codex", 5000, 1000, 0, 0, 0, 10, now - 600),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            _create_state_db(tmp_path / "state.db", rows, include_last_seen=True)
            with mock.patch("hermes_constants.get_hermes_home", return_value=tmp_path):
                ledger = backend._local_usage_windows(backend._GOOGLE_AI_ULTRA_SLUGS, now_ts=now)
        self.assertIsNotNone(ledger)
        assert ledger is not None
        by_id = {w["id"]: w for w in ledger["windows"]}
        self.assertEqual(by_id["five_hour"]["requests"], 5)
        self.assertEqual(by_id["five_hour"]["total_tokens"], 4200)
        self.assertAlmostEqual(by_id["five_hour"]["hit_rate"], 0.75)
        self.assertEqual(by_id["weekly"]["requests"], 8)
        self.assertEqual(by_id["weekly"]["total_tokens"], 7700)
        self.assertEqual(by_id["monthly"]["requests"], 10)
        self.assertEqual(by_id["monthly"]["total_tokens"], 14500)
        self.assertEqual(by_id["monthly"]["reasoning_tokens"], 150)
        self.assertEqual(ledger["models_30d"][0]["model"], "gemini-4-neon")
        self.assertEqual(ledger["models_30d"][0]["requests"], 7)
        self.assertEqual(ledger["models_30d"][1]["model"], "gemini-4-hydrogen")

    def test_local_usage_windows_handles_older_schema_without_last_seen(self) -> None:
        now = 1_800_000_000.0
        rows = [
            ("s1", now - 1000, "gemini-4-neon", "google-ai-ultra", 500, 100, 500, 0, 0, 2, now - 1000),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            _create_state_db(tmp_path / "state.db", rows, include_last_seen=False)
            with mock.patch("hermes_constants.get_hermes_home", return_value=tmp_path):
                ledger = backend._local_usage_windows(backend._GOOGLE_AI_ULTRA_SLUGS, now_ts=now)
        self.assertIsNotNone(ledger)
        assert ledger is not None
        self.assertEqual(ledger["windows"][0]["requests"], 2)
        self.assertEqual(ledger["windows"][0]["total_tokens"], 1100)


if __name__ == "__main__":
    unittest.main()
