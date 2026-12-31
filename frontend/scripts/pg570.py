"""Private ephemeral cluster only. No inherited database URLs or services."""
import os,sys,subprocess as sp,tempfile,socket,secrets,asyncio
from pathlib import Path
import runpy
from contextlib import chdir
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SUFFIX = '.exe' if os.name == 'nt' else ''


def _bin_dir():
    override = os.environ.get('PG_BIN_573')
    # Search explicit PATH directories only, never the implicit Windows working directory.
    candidates = [override] if override is not None else os.get_exec_path()
    required = ['initdb', 'pg_ctl', 'postgres']
    if 'load572' in sys.argv or ('verify' in sys.argv and 'pilot' in sys.argv):
        required.extend(['pg_dump', 'pg_restore', 'psql'])
    for entry in candidates:
        if not entry:
            continue
        folder = Path(entry.strip('"'))
        if override is None and not folder.is_absolute():
            continue
        files = [folder / (name + SUFFIX) for name in required]
        if all(f.is_file() and os.access(f, os.X_OK) for f in files):
            return folder.resolve(strict=True)
    raise RuntimeError('Укажите каталог утилит PostgreSQL в PG_BIN_573 или PATH: ' + ', '.join(required))


def _private_pid(data, port):
    pid = (data / 'postmaster.pid').read_text(encoding='utf-8').splitlines()
    if (len(pid) < 6 or not pid[0].isdigit() or Path(pid[1]).resolve() != data
            or pid[3] != str(port) or pid[5] != '127.0.0.1'):
        raise RuntimeError('Не подтверждён локальный тестовый кластер PostgreSQL.')
    return pid[0]


def launch():
    tools = _bin_dir()
    output = ROOT / 'output'
    output.mkdir(exist_ok=True)
    if output.resolve() != output:
        raise RuntimeError('Каталог output должен находиться внутри тестовой копии.')
    # Keep journey.py relative paths local and restore the caller's environment on exit.
    with patch.dict(os.environ), chdir(ROOT):
        for key in list(os.environ):
            if key.upper().startswith('PG') or key.upper().endswith('DATABASE_URL'):
                del os.environ[key]
        _launch(tools, output)


def _launch(tools, output):
    directory=Path(tempfile.mkdtemp(dir=output,prefix='synthetic570-')).resolve()
    data=directory/'pg'
    if directory.parent != output or data.exists() or data.is_symlink():
        raise RuntimeError('Нужен новый каталог тестового кластера.')
    pwd=secrets.token_hex(28)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    pw = tempfile.NamedTemporaryFile(dir=directory,mode='w',delete=False)
    try:
        with pw:
            pw.write(pwd+'\n')
        sp.run([tools/('initdb'+SUFFIX),'-D',data,'-U','test570','--pwfile='+pw.name,'-A','scram-sha-256','-E','UTF8','--locale=C','--no-sync'],check=True)
    finally:
        Path(pw.name).unlink(missing_ok=True)
    ctl=[tools/('pg_ctl'+SUFFIX),'-D',data,'-w']
    options=f'-h 127.0.0.1 -p {port} -c unix_socket_directories='
    sp.run([*ctl,'-l',directory/'postgres.log','-o',options,'start'],check=True)
    pid = _private_pid(data, port)
    try:
        os.environ.update(APP_ENV='test',PG570='1',DATABASE_URL=f'postgresql+asyncpg://test570:{pwd}@127.0.0.1:{port}/postgres')
        if 'migrations572' in sys.argv:
            from migrations572 import verify_migrations
            os.environ['ALEMBIC_DATABASE_URL']=os.environ['DATABASE_URL']
            verify_migrations()
            print('PASS 572 full migration chain',flush=True)
        elif 'load572' in sys.argv:
            asyncio.run(stress572())
            from backup571 import verify_backup
            print('PASS 572 recovered rows',verify_backup(tools,directory,port,pwd),flush=True)
        elif 'verify' in sys.argv:
            asyncio.run(verify(directory))
            if 'pilot' in sys.argv:
                from backup571 import verify_backup
                count=verify_backup(tools,directory,port,pwd)
                print('PASS 571 backup and recovery',count,flush=True)
        else:
            runpy.run_path(str(Path(__file__).with_name('journey.py').resolve()),init_globals={'cluster570':os.environ['DATABASE_URL']},run_name='__main__')
    finally:
        if _private_pid(data, port) != pid:
            raise RuntimeError('Процесс тестового кластера изменился. Остановка отменена.')
        sp.run([*ctl,'-m','fast','stop'],check=True)

async def stress572():
    from sqlalchemy.ext.asyncio import create_async_engine,async_sessionmaker
    from finance569.pg570 import init570
    from load572 import verify_load
    engine=create_async_engine(os.environ['DATABASE_URL'])
    factory=async_sessionmaker(engine)
    try:
        async with factory.begin() as db: await init570(db)
        print('PASS 572 stress',await verify_load(factory),flush=True)
    finally:await engine.dispose()

async def verify(directory):
    from sqlalchemy.ext.asyncio import create_async_engine,async_sessionmaker
    from accept570 import verify570
    from finance569.pg570 import init570
    engine=create_async_engine(os.environ['DATABASE_URL'])
    factory=async_sessionmaker(engine)
    try:
        if 'pilot' in sys.argv:
            from schema571 import cycle
            await cycle(engine)
        async with factory.begin() as db: await init570(db)
        await verify570(factory)
        from integrity575 import verify575
        await verify575(factory)
        print('PASS 575 corruption and recovery',flush=True)
        from test_devices569 import key,SHOP,OLD,NEW
        from finance569.host449 import Host449
        from finance569.migrate570 import migrate570
        from finance569.pg570 import put570,snapshot570
        owner='migration570'
        path=directory/'old.sqlite'
        source=Host449(path,owner,[SHOP])
        source.put(key(owner),OLD)
        source.put(key(owner),NEW)
        source.put(key(owner),OLD)
        source.close()
        from finance569.pg570 import versions570
        async with factory.begin() as db:
            assert await migrate570(db,path,owner,[SHOP])==1
            versions=await versions570(db,owner,[SHOP],key(owner))
            assert versions==[dict(revision=i,value=v) for i,v in enumerate((OLD,NEW,OLD),1)]
            assert await put570(db,owner,[SHOP],key(owner),NEW,3)==4
        await engine.dispose()
        async with factory.begin() as db:
            await init570(db)
            assert await migrate570(db,path,owner,[SHOP])==0
            assert len(await versions570(db,owner,[SHOP],key(owner)))==4
            import json
            prefix, payload = key(owner).split(':', 1)
            compact = prefix + ':' + json.dumps(json.loads(payload), ensure_ascii=False, separators=(',', ':'))
            assert await snapshot570(db,owner,[SHOP]) == {compact: dict(value=NEW, revision=4)}
        print('PASS migration twice',flush=True)
        if 'pilot' in sys.argv:
            from multi571 import verify_multi
            print('PASS multi',await verify_multi(factory),flush=True)
            await cycle(engine)
        print('PASS PostgreSQL acceptance',flush=True)
    finally:await engine.dispose()

if __name__=='__main__':launch()

