"""Offline store confirmation. Run from backend: python -m scripts.issue_binding588 --help.

Use a private local server directory and an unrecorded operator console. The
new file contains one STORE_BINDINGS_585_JSON array, not a path for the app.
Deployment/merging is deliberately separate. Never pass a secret on argv.
"""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sys
import tempfile
import time

from pydantic import ValidationError

from services.store_binding585 import Grant


@contextmanager
def _terminal():
    # Do not let pipes, job output collectors or stdout redirection receive codes.
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise OSError("interactive console required")
    reader, writer = ("CONIN$", "CONOUT$") if os.name == "nt" else ("/dev/tty", "/dev/tty")
    with open(reader, "r", encoding="utf-8") as src, open(writer, "w", encoding="utf-8") as dst:
        if not src.isatty() or not dst.isatty():
            raise OSError("interactive console required")
        yield src, dst


def _publish(target, grant):
    # Same-volume link publishes only a complete file and atomically refuses
    # existing names (including dangling symlinks). No replace/copy fallback.
    if os.name == "nt":
        # Python 3.13+ implements mkdir(0700) via a private inheritable ACL.
        if sys.version_info < (3, 13) or os.path.isreserved(target):
            raise OSError("private output unavailable")
    if not target.is_absolute() or target.parent.resolve(strict=True) != target.parent:
        raise OSError("absolute local path required")
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".issue588-") as private:
        staged = Path(private) / "grant.json"
        with os.fdopen(os.open(staged, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600),
                       "w", encoding="utf-8") as stream:
            json.dump([grant.model_dump()], stream, ensure_ascii=True)
            stream.flush()
            os.fsync(stream.fileno())
        os.link(staged, target)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Выпустить одно подтверждение без изменения активных разрешений.")
    for field in ("owner-user-id", "store-id", "external-account-id", "external-store-id"):
        parser.add_argument("--" + field, required=True)
    parser.add_argument("--marketplace", required=True, choices=("wildberries", "ozon", "yandex"))
    parser.add_argument("--ttl-seconds", type=int, default=900, help="60–3600 секунд")
    parser.add_argument("--output", type=Path, required=True, help="Абсолютный путь нового локального файла")
    args = parser.parse_args(argv)
    if not 60 <= args.ttl_seconds <= 3600:
        parser.error("Допустимый срок: 60–3600 секунд.")
    if not all(re.fullmatch(r"[A-Za-z0-9_-]{1,36}", value)
               for value in (args.owner_user_id, args.store_id)):
        parser.error("Некорректный локальный идентификатор.")
    if str(args.output).startswith(("\\\\", "//")):
        parser.error("Нужен локальный путь.")
    try:
        with _terminal() as (src, dst):
            print(f"Владелец: {args.owner_user_id}; магазин: {args.store_id}; площадка: {args.marketplace}.",
                  "Сверьте оба ID с независимым доверенным источником, не с файлом продавца.",
                  sep="\n", file=dst)
            for label, expected in (("кабинета", args.external_account_id),
                                    ("магазина", args.external_store_id)):
                print(f"Введите проверенный внешний ID {label}: ", end="", file=dst, flush=True)
                if src.readline(256).rstrip("\r\n") != expected or not expected:
                    print("Подтверждение отменено.", file=dst)
                    return 1
            code = secrets.token_urlsafe(32)
            grant = Grant(owner_user_id=args.owner_user_id, store_id=args.store_id,
                          marketplace=args.marketplace, external_account_id=args.external_account_id,
                          external_store_id=args.external_store_id,
                          code_sha256=hashlib.sha256(code.encode("ascii")).hexdigest(),
                          expires_at=int(time.time()) + args.ttl_seconds)
            _publish(args.output, grant)
            # Publishing can block. Never display a code that is already invalid.
            if time.time() >= grant.expires_at:
                print("Срок истёк при записи. Не используйте файл. Повторите выдачу с новым путём.",
                      file=dst, flush=True)
                return 1
            print(f"Одноразовый код: {code}", file=dst, flush=True)
    except (OSError, ValidationError, KeyboardInterrupt, UnicodeError):
        print("Выдача не завершена. Проверьте терминал, поля и новый путь файла.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
