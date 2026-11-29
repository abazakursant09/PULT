"""Exact catalogue for a reviewed synthetic backup; never learn it from the restore."""

# Canonical schema-only round-trip of the independent PostgreSQL 16 fixture
# at Alembic acl1a2b3c4d01, 3285 objects. Deliberately no runtime TOFU.
FIXTURE_CATALOGUE_SHA256 = "049c50f3e207eae875c97a9bd6033b3b01b7f763509356866596c0eca6abbf76"

# PostgreSQL 16. Ignore only built-in schemas and generated storage namespaces.
# Check persistent objects in ALL user schemas and non-built-in objects in
# system namespaces, not only public.pg_tables.
CATALOGUE = """
WITH ns AS (
 SELECT oid,nspname FROM pg_namespace
 WHERE nspname NOT IN ('pg_toast') AND nspname !~ '^pg_(temp|toast_temp)_[0-9]+$'
), rel AS (
 SELECT c.*,n.nspname FROM pg_class c JOIN ns n ON n.oid=c.relnamespace
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') OR c.oid>=16384
), objects AS (
 SELECT jsonb_build_array('schema',nspname) AS item FROM ns WHERE nspname NOT IN ('pg_catalog','information_schema')
 UNION ALL SELECT jsonb_build_array('relation',nspname,relname,relkind,relpersistence,
   CASE WHEN relkind IN ('v','m') THEN pg_get_viewdef(oid) END,
   CASE WHEN relkind IN ('i','I') THEN pg_get_indexdef(oid) END) FROM rel
 UNION ALL SELECT jsonb_build_array('column',r.nspname,r.relname,
   row_number() OVER (PARTITION BY r.oid ORDER BY a.attnum),a.attname,
   format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated,
   pg_get_expr(d.adbin,d.adrelid),a.attcollation::regcollation::text)
   FROM rel r JOIN pg_attribute a ON a.attrelid=r.oid LEFT JOIN pg_attrdef d
   ON (d.adrelid,d.adnum)=(a.attrelid,a.attnum) WHERE a.attnum>0 AND NOT a.attisdropped
 UNION ALL SELECT jsonb_build_array('constraint',n.nspname,k.conname,r.relname,pg_get_constraintdef(k.oid),
   k.convalidated,k.condeferrable,k.condeferred) FROM pg_constraint k JOIN ns n ON n.oid=k.connamespace
   LEFT JOIN rel r ON r.oid=k.conrelid WHERE n.nspname NOT IN ('pg_catalog','information_schema') OR k.oid>=16384
 UNION ALL SELECT jsonb_build_array('routine',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),p.prokind,
   CASE WHEN p.prokind<>'a' THEN pg_get_functiondef(p.oid) END)
   FROM pg_proc p JOIN ns n ON n.oid=p.pronamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') OR p.oid>=16384
 UNION ALL SELECT jsonb_build_array('type',n.nspname,t.typname,t.typtype,
   (SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid))
   FROM pg_type t JOIN ns n ON n.oid=t.typnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') OR t.oid>=16384
 UNION ALL SELECT jsonb_build_array('extension',extname,nspname,extversion)
   FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace
 UNION ALL SELECT jsonb_build_array('trigger',r.nspname,r.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid))
   FROM pg_trigger t JOIN rel r ON r.oid=t.tgrelid WHERE NOT t.tgisinternal
 UNION ALL SELECT jsonb_build_array('rule',r.nspname,r.relname,w.rulename,w.ev_enabled,pg_get_ruledef(w.oid))
   FROM pg_rewrite w JOIN rel r ON r.oid=w.ev_class
 UNION ALL SELECT jsonb_build_array('policy',r.nspname,r.relname,p.polname) FROM pg_policy p JOIN rel r ON r.oid=p.polrelid
 UNION ALL SELECT jsonb_build_array('event-trigger',evtname) FROM pg_event_trigger
 UNION ALL SELECT jsonb_build_array('publication',pubname) FROM pg_publication
 UNION ALL SELECT jsonb_build_array('subscription',subname) FROM pg_subscription WHERE subdbid=(
   SELECT oid FROM pg_database WHERE datname=current_database())
 UNION ALL SELECT jsonb_build_array('foreign-server',srvname) FROM pg_foreign_server
 UNION ALL SELECT jsonb_build_array('large-object',oid) FROM pg_largeobject_metadata
)
SELECT CASE WHEN count(*) BETWEEN 1 AND 12000
 THEN (jsonb_agg(item ORDER BY item::text COLLATE "C"))::text END FROM objects
"""
