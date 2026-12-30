"""Hash finance history values on insert."""

from alembic import op
import sqlalchemy as sa

revision = "fhi1a2b3c4d01"
down_revision = "fhh1a2b3c4d01"
branch_labels = None
depends_on = None

# Frozen copy of finance569.integrity575.SQL575 for standalone migration replay.
SQL575 = """
DO $install$
BEGIN
    PERFORM pg_advisory_xact_lock(570, 0);

    IF NOT EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = 'finance_history570'::regclass
          AND attname = 'integrity570' AND NOT attisdropped
    ) THEN
        ALTER TABLE finance_history570 ADD COLUMN integrity570 text;
        UPDATE finance_history570
        SET integrity570 = encode(sha256(convert_to(value, 'UTF8')), 'hex');
        ALTER TABLE finance_history570 ALTER COLUMN integrity570 SET NOT NULL;
    END IF;

    CREATE OR REPLACE FUNCTION finance_history570_integrity575()
    RETURNS trigger LANGUAGE plpgsql AS $trigger$
    BEGIN
        NEW.integrity570 := encode(sha256(convert_to(NEW.value, 'UTF8')), 'hex');
        RETURN NEW;
    END;
    $trigger$;

    DROP TRIGGER IF EXISTS integrity575 ON finance_history570;
    CREATE TRIGGER integrity575 BEFORE INSERT ON finance_history570
        FOR EACH ROW EXECUTE FUNCTION finance_history570_integrity575();
END;
$install$;
"""


def upgrade():
    if op.get_context().dialect.name == "sqlite":
        from models.finance_history570 import SQLITE_TRIGGER, register_hash570

        conn = op.get_bind()
        register_hash570(conn.connection.dbapi_connection)
        columns = sa.inspect(conn).get_columns("finance_history570")
        if not any(c["name"] == "integrity570" for c in columns):
            op.add_column("finance_history570", sa.Column(
                "integrity570", sa.Text(), nullable=False, server_default=""
            ))
            op.execute("UPDATE finance_history570 SET integrity570 = finance_sha570(value)")
        op.execute(SQLITE_TRIGGER)
        return
    op.execute(SQL575)


def downgrade():
    if op.get_context().dialect.name == "sqlite":
        op.execute("DROP TRIGGER IF EXISTS integrity575")
        op.execute("DROP TRIGGER IF EXISTS finance570_missing")
        op.drop_column("finance_history570", "integrity570")
        return
    op.execute("SELECT pg_advisory_xact_lock(570, 0)")
    op.execute("DROP TRIGGER IF EXISTS integrity575 ON finance_history570")
    op.execute("DROP FUNCTION IF EXISTS finance_history570_integrity575()")
    op.execute("ALTER TABLE finance_history570 DROP COLUMN IF EXISTS integrity570")
