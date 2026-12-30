"""Offline restore rehearsal for pg570.launch only. The new database is retained."""
import os
from pathlib import Path
import secrets
import subprocess


def verify_backup(tools: Path, directory: Path, port: int, pwd: str) -> int:
    """Return the number of verified revisions. Keep the custom dump in memory."""
    root = Path(__file__).resolve().parents[2]
    directory = directory.resolve(strict=True)
    data = directory / 'pg'
    if (os.environ.get('PG570') != '1' or os.environ.get('APP_ENV') != 'test'
            or directory.parent != root / 'output' or not directory.name.startswith('synthetic570-')
            or data.resolve(strict=True) != data or type(port) is not int or not 1024 <= port <= 65535
            or not isinstance(pwd, str) or not pwd or '\0' in pwd):
        raise ValueError('Нужен изолированный учебный кластер pg570.')
    pid = (data / 'postmaster.pid').read_text(encoding='utf-8').splitlines()
    if (len(pid) < 6 or Path(pid[1]).resolve() != data or pid[3] != str(port)
            or pid[5] != '127.0.0.1'):
        raise ValueError('Адрес учебного кластера не подтверждён.')

    tools = tools.resolve(strict=True)
    binaries = {name: tools / (name + ('.exe' if os.name == 'nt' else ''))
                for name in ('psql', 'pg_dump', 'pg_restore')}
    if any(not p.is_file() or p.resolve() != p for p in binaries.values()):
        raise ValueError('Проверьте локальные утилиты PostgreSQL.')
    env = {k: os.environ[k] for k in ('SystemRoot', 'WINDIR', 'TEMP', 'TMP') if k in os.environ}
    env.update(PGPASSWORD=pwd, PGCONNECT_TIMEOUT='5', PGSSLMODE='disable',
               PGGSSENCMODE='disable', PGCLIENTENCODING='UTF8')
    source = 'postgres'
    target = 'verify571_' + secrets.token_hex(12)

    def run(name, database, *args, payload=b''):
        cmd = [binaries[name], '-w', '-h', '127.0.0.1', '-p', str(port),
               '-U', 'test570', '-d', database, *args]
        try:
            result = subprocess.run(cmd, input=payload, stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL, env=env, cwd=directory,
                                    timeout=90, check=False)
        except (OSError, subprocess.TimeoutExpired):
            raise RuntimeError(f'Не удалось выполнить {name}.') from None
        if result.returncode:
            raise RuntimeError(f'Ошибка проверки резервной копии: {name}.')
        return result.stdout

    def sql(database, statement):
        return run('psql', database, '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', statement)

    def confirm(database):
        path = sql(database, f"""
            SELECT current_setting('data_directory')
            WHERE current_database() = '{database}' AND current_user = 'test570'
              AND inet_server_addr() = '127.0.0.1'::inet AND inet_server_port() = {port}
              AND NOT pg_is_in_recovery()
        """).decode('utf-8').strip()
        if not path or Path(path).resolve() != data:
            raise RuntimeError('Подключение не соответствует учебному кластеру.')

    # psql on Windows can translate line endings on stdout. Encode each full
    # record before transmission; compare every byte of the ordered records.
    rows = """
        SELECT encode(convert_to(json_build_array(uid,scope,digest,item_key,value,revision,integrity570)::text,'UTF8'),'hex')
        FROM public.finance_history570
        ORDER BY uid COLLATE "C", scope COLLATE "C", digest COLLATE "C", revision
    """
    confirm(source)
    count = int(sql(source, 'SELECT count(*) FROM public.finance_history570'))
    if not count:
        raise RuntimeError('Нет учебных версий для проверки.')
    before = sql(source, rows)
    # This disposable cluster contains only the synthetic pilot. A table-only
    # dump omits the function required by the insertion trigger.
    dump = run('pg_dump', source, '-Fc',
               '--no-owner', '--no-privileges', '--no-password')
    if not dump.startswith(b'PGDMP') or len(before.splitlines())!=count or not all(
            bytes.fromhex(row.decode('ascii')).startswith(b'[') for row in before.splitlines()):
        raise RuntimeError('Не подтверждён формат резервной копии.')

    # CREATE must succeed; never reuse, clean, drop or restore into the source.
    confirm(source)
    sql(source, f'CREATE DATABASE "{target}" TEMPLATE template0')
    confirm(target)
    if sql(target, "SELECT to_regclass('public.finance_history570') IS NULL").strip() != b't':
        raise RuntimeError('Целевая база не пуста.')
    run('pg_restore', target, '--single-transaction', '--exit-on-error',
        '--no-owner', '--no-privileges', payload=dump)
    if (int(sql(target, 'SELECT count(*) FROM public.finance_history570')) != count
            or sql(target, rows) != before or sql(source, rows) != before):
        raise RuntimeError('Состав или содержимое версий не совпадает.')
    if sql(target, """SELECT count(*) FROM public.finance_history570
        WHERE integrity570 IS DISTINCT FROM encode(sha256(convert_to(value,'UTF8')),'hex')
    """).strip() != b'0':
        raise RuntimeError('Не совпадают контрольные суммы восстановленной истории.')
    if sql(target, """BEGIN;
        INSERT INTO public.finance_history570(uid,scope,digest,item_key,value,revision)
        VALUES ('test575','restore','verify','sandbox','100',1)
        RETURNING integrity570=encode(sha256(convert_to(value,'UTF8')),'hex');
        ROLLBACK;""").strip() != b't':
        raise RuntimeError('После восстановления не работает контроль новых записей.')
    return count
