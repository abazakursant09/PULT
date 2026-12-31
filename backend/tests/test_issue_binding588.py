"""Synthetic operator terminal, private scratch directory, no database."""
from contextlib import nullcontext
import hashlib
import io
import json
import os
import re
import stat
import time

import pytest

from scripts import issue_binding588 as cli
from services.store_binding585 import Grant, _approved


@pytest.fixture
def output(tmp_path):
    return tmp_path / "binding.json"


def args(output, market="ozon"):
    return ["--owner-user-id", "seller", "--store-id", "local", "--marketplace", market,
            "--external-account-id", "cabinet-123", "--external-store-id", "7100",
            "--output", str(output)]


def operator(monkeypatch, answers="cabinet-123\n7100\n"):
    dst = io.StringIO()
    monkeypatch.setattr(cli, "_terminal", lambda: nullcontext((io.StringIO(answers), dst)))
    return dst


@pytest.mark.parametrize("market", ["wildberries", "ozon", "yandex"])
def test_compatible_private_grant(monkeypatch, output, capsys, market):
    env = "STORE_BINDINGS_585_JSON"
    monkeypatch.setenv(env, "[]")
    terminal = operator(monkeypatch)
    start = int(time.time())
    assert cli.main(args(output, market)) == 0
    assert os.environ[env] == "[]"
    code = terminal.getvalue().split("Одноразовый код: ")[1].strip()
    assert re.fullmatch(r"[a-zA-Z0-9_-]{43}", code)
    assert capsys.readouterr() == ("", "")
    raw = output.read_text(encoding="utf-8")
    assert code not in raw
    record, = json.loads(raw)
    grant = Grant.model_validate(record)
    assert grant.code_sha256 == hashlib.sha256(code.encode()).hexdigest()
    assert start + 900 <= grant.expires_at <= int(time.time()) + 900
    assert grant.external_account_id == "cabinet-123" and grant.external_store_id == "7100"
    if os.name == "posix":
        assert stat.S_IMODE(output.stat().st_mode) == 0o600
    monkeypatch.setenv(env, raw)
    assert _approved("seller", "local", market, code) == grant
    assert _approved("other", "local", market, code) is None
    assert _approved("seller", "another", market, code) is None
    assert _approved("seller", "local", market, code + "x") is None
    monkeypatch.setattr(time, "time", lambda: grant.expires_at)
    assert _approved("seller", "local", market, code) is None


@pytest.mark.parametrize("answers", ["", "wrong\n7100\n", "cabinet-123\n", "cabinet-123\n7101\n"])
def test_both_checks_required(monkeypatch, output, answers):
    terminal = operator(monkeypatch, answers)
    assert cli.main(args(output)) == 1
    assert not output.exists() and "Одноразовый код:" not in terminal.getvalue()


def test_exclusive_publish(monkeypatch, output, capsys):
    output.write_bytes(b"untouched")
    terminal = operator(monkeypatch)
    assert cli.main(args(output)) == 1
    assert output.read_bytes() == b"untouched"
    assert list(output.parent.iterdir()) == [output]
    assert "Одноразовый код:" not in terminal.getvalue()
    assert not capsys.readouterr().out


@pytest.mark.skipif(os.name != "nt", reason="Windows DACL")
def test_published_acl(monkeypatch, output):
    operator(monkeypatch)
    assert cli.main(args(output)) == 0
    # Inspect identities as SIDs, without looking up usernames or printing them.
    import ctypes as ct
    api = ct.windll.advapi32
    flags = 1 | 4  # OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION
    size = ct.c_ulong()
    api.GetFileSecurityW(str(output), flags, None, 0, ct.byref(size))
    buf = ct.create_string_buffer(size.value)
    assert api.GetFileSecurityW(str(output), flags, buf, size.value, ct.byref(size))
    sddl = ct.c_wchar_p()
    assert api.ConvertSecurityDescriptorToStringSecurityDescriptorW(
        buf, 1, flags, ct.byref(sddl), None)
    try:
        owner, dacl = sddl.value.removeprefix("O:").split("D:", 1)
        allowed = re.findall(r"\(A;[^)]*;([^;)]+)\)", dacl)
        assert allowed and set(allowed) <= {owner, "OW", "SY", "BA"}
    finally:
        ct.windll.kernel32.LocalFree(sddl)


def test_redirect_refused(monkeypatch, output):
    monkeypatch.setattr(cli.sys, "stdout", io.StringIO())
    assert cli.main(args(output)) == 1
    assert not output.exists()


@pytest.mark.parametrize("ttl", ["0", "3601"])
def test_invalid_ttl(output, ttl):
    with pytest.raises(SystemExit) as exc:
        cli.main(args(output) + ["--ttl-seconds", ttl])
    assert exc.value.code == 2 and not output.exists()


def test_expired_during_publication_is_not_disclosed(monkeypatch, output):
    terminal = operator(monkeypatch)
    publish = cli._publish

    def delayed(target, grant):
        publish(target, grant)
        monkeypatch.setattr(cli.time, "time", lambda: grant.expires_at)

    monkeypatch.setattr(cli, "_publish", delayed)
    assert cli.main(args(output) + ["--ttl-seconds", "60"]) == 1
    assert "Одноразовый код:" not in terminal.getvalue()
