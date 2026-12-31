"""Append-only finance history. Downgrade archives all revisions in place.

Stop history writers (including init570) while downgraded. If a new live
table appears alongside the archive, neither history may silently win.
"""
from alembic import op
import sqlalchemy as sa

revision = "fhh1a2b3c4d01"
down_revision = "ejp1a2b3c4d01"
branch_labels = None
depends_on = None


def upgrade():
    if op.get_context().dialect.name == "sqlite":
        tables = sa.inspect(op.get_bind()).get_table_names()
        if "finance_history570_archive" in tables:
            if "finance_history570" in tables:
                raise RuntimeError("Both finance_history570 and its archive exist; reconcile before upgrading")
            op.rename_table("finance_history570_archive", "finance_history570")
        elif "finance_history570" not in tables:
            op.create_table(
                "finance_history570",
                *(sa.Column(key, sa.Text(), nullable=False)
                  for key in ("uid", "scope", "digest", "item_key", "value")),
                sa.Column("revision", sa.BigInteger(), nullable=False),
                sa.CheckConstraint("revision > 0", name="finance_history570_revision_check"),
                sa.PrimaryKeyConstraint("uid", "scope", "digest", "revision"),
            )
        return
    # Serialize with pg570.init570, including installations bootstrapped by it.
    op.execute("SELECT pg_advisory_xact_lock(570, 0)")
    op.execute("""
        DO $migration$
        BEGIN
            IF to_regclass('finance_history570_archive') IS NOT NULL THEN
                IF to_regclass('finance_history570') IS NOT NULL THEN
                    RAISE EXCEPTION 'Both finance_history570 and its archive exist; reconcile before upgrading';
                END IF;
                ALTER TABLE finance_history570_archive RENAME TO finance_history570;
            ELSE
                CREATE TABLE IF NOT EXISTS finance_history570 (
                    uid text NOT NULL,
                    scope text NOT NULL,
                    digest text NOT NULL,
                    item_key text NOT NULL,
                    value text NOT NULL,
                    revision bigint NOT NULL CHECK (revision > 0),
                    PRIMARY KEY (uid, scope, digest, revision)
                );
            END IF;
        END;
        $migration$;
    """)


def downgrade():
    if op.get_context().dialect.name != "sqlite":
        op.execute("SELECT pg_advisory_xact_lock(570, 0)")
    # PostgreSQL rejects an occupied destination without replacing its data.
    op.rename_table("finance_history570", "finance_history570_archive")
