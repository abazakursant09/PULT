"""Finance history at head fhi1a2b3c4d01."""
import hashlib
import sqlite3

import sqlalchemy as sa

from database import Base


def register_hash570(dbapi):
    dbapi.create_function("finance_sha570", 1,
                          lambda value: hashlib.sha256(value.encode("utf8")).hexdigest())


@sa.event.listens_for(sa.engine.Engine, "connect")
def _sqlite_hash(dbapi, record):
    if isinstance(dbapi, sqlite3.Connection) or type(dbapi).__module__ == "sqlalchemy.dialects.sqlite.aiosqlite":
        register_hash570(dbapi)


class FinanceHistory570(Base):
    __tablename__ = "finance_history570"
    __table_args__ = (sa.CheckConstraint("revision > 0", name="finance_history570_revision_check"),)

    uid = sa.Column(sa.Text, primary_key=True)
    scope = sa.Column(sa.Text, primary_key=True)
    digest = sa.Column(sa.Text, primary_key=True)
    item_key = sa.Column(sa.Text, nullable=False)
    value = sa.Column(sa.Text, nullable=False)
    revision = sa.Column(sa.BigInteger, primary_key=True)
    integrity570 = sa.Column(sa.Text, nullable=False, server_default=sa.FetchedValue())


SQLITE_TRIGGER = """
CREATE TRIGGER IF NOT EXISTS integrity575 AFTER INSERT ON finance_history570
BEGIN
    UPDATE finance_history570 SET integrity570 = finance_sha570(NEW.value)
    WHERE rowid = NEW.rowid;
END
"""


@sa.event.listens_for(FinanceHistory570.__table__, "after_create")
def _install_integrity(table, connection, **kw):
    if connection.dialect.name == "sqlite":
        register_hash570(connection.connection.dbapi_connection)
        # SQLite checks NOT NULL before AFTER INSERT and cannot assign NEW.
        connection.exec_driver_sql("""
            CREATE TRIGGER finance570_missing BEFORE INSERT ON finance_history570
            WHEN NEW.integrity570 IS NULL
            BEGIN
                INSERT INTO finance_history570
                    (uid, scope, digest, item_key, value, revision, integrity570)
                VALUES (NEW.uid, NEW.scope, NEW.digest, NEW.item_key, NEW.value,
                        NEW.revision, finance_sha570(NEW.value));
                SELECT RAISE(IGNORE);
            END
        """)
        connection.exec_driver_sql(SQLITE_TRIGGER)
    elif connection.dialect.name == "postgresql":
        from finance569.integrity575 import SQL575
        connection.exec_driver_sql(SQL575)
