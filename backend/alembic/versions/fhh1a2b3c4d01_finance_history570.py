"""Append-only finance history. Downgrade archives all revisions in place.

Stop history writers (including init570) while downgraded. If a new live
table appears alongside the archive, neither history may silently win.
"""
from alembic import op

revision = "fhh1a2b3c4d01"
down_revision = "ejp1a2b3c4d01"
branch_labels = None
depends_on = None


def upgrade():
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
    op.execute("SELECT pg_advisory_xact_lock(570, 0)")
    # PostgreSQL rejects an occupied destination without replacing its data.
    op.rename_table("finance_history570", "finance_history570_archive")
