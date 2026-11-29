# Backup / restore policy (SECURITY-2D-3E1B-3A — foundation)

## What 3A is — and is NOT

**3A is the backup FOUNDATION, proven only on synthetic data in CI.** It is:

- a reproducible, least-privilege backup runner (pinned image + pinned rclone/age);
- `pg_dump --format=custom` → client-side **age** encryption → SHA-256 → S3 upload → scoped verify;
- a restore runner that fetches, verifies size+checksums, decrypts, and restores into a **new empty** database;
- a synthetic **backup → destroy source → restore into a new DB → verify** proof (GitHub Actions + MinIO);
- a fail-closed negative-test matrix and offline contract guards.

**3A is NOT** (do not describe it as any of these): an automatic daily backup; a real production backup; PITR / continuous WAL archive; a confirmed Selectel bucket; production monitoring; ready disaster recovery. **RPO/RTO are NOT yet delivered** — they require scheduling + monitoring (3C).

**3E1B-3B (PITR) and 3E1B-3C (operations: scheduling, retention enforcement, monitoring, runbook) remain mandatory before launch.**

## Architecture

Self-hosted Docker Compose on a Selectel VDS; PostgreSQL pinned to
`postgres:16-alpine@sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777`.
Backups go **offsite** to Selectel S3-compatible Object Storage, recommended in a **different
region than the VDS** (VDS Moscow ru-2c → bucket St-Petersburg), all within the Russian
Federation. Only the database is backed up (~5 GB); uploads are delete-after-import and are
not backed up.

Runner tools (build-time pinned, SHA-256 verified via BuildKit `ADD --checksum`, no unpinned
`apk`, no runtime download): rclone **v1.75.0** (S3), age **v1.3.1** (encryption). See
`ops/backup/Dockerfile`.

## Security

- Encryption: **age** X25519 recipient. Backup writer holds only the **public** recipient; the
  **private** identity is required only for restore and is never in Git/CI fixtures. No plaintext
  upload path exists; encryption failure aborts before any upload.
- TLS verification is mandatory (rclone secure default; no insecure flag in any script).
- Role separation:
  - **Writer**: PutObject (+AbortMultipartUpload) on the bucket/prefix only —
    append-oriented, with no HeadObject or content GetObject, no DeleteObject,
    no ListAllMyBuckets, no lifecycle/Object-Lock admin, no other prefix.
  - **Verifier**: separate read-only principal, GetObject on the same prefix (S3 HEAD
    requires this permission, which also permits ciphertext downloads). No Put/Delete/admin
    and no age private key. The runner uses this principal to stat both ciphertext and
    manifest; upload uses no destination checks, post-upload HEAD, or bucket creation.
    Both credentials are held by the coordinator: this is IAM separation, not process
    isolation. Distinct access key IDs are mandatory (this alone cannot establish distinct
    principals; IAM provisioning must enforce that). The synthetic MinIO fixture creates
    separate prefix-scoped writer/verifier users. Real Selectel permissions still require
    a provider canary; a local fixture is not provider proof.
  - **Reader (restore)**: GetObject + HeadObject on the prefix; prefix-scoped ListBucket only if
    restore-point selection needs it. No Put/Delete. Distinct principal from the writer.
  - Retention/Object-Lock administration is a **separate** principal.
- The production app never holds backup credentials; the backup runner never holds
  marketplace/provider/JWT/Sentry secrets or the restore private identity.
- Object Lock (immutability, ransomware defence) is **recommended and contract-guarded here**,
  but is **not claimed enabled**: the real bucket must be created with Object Lock beforehand;
  confirming Selectel support/enablement is a **3C** infrastructure gate.
- Logs contain only timestamp/status/size/duration/checksum/object-key. Manifests and filenames
  contain **no** PII (no email/store/user IDs), no credentials, no SQL, no row data, no hostnames.
- Dumps/ciphertext/private keys are never committed and never uploaded as CI artifacts
  (`.gitignore` / `.dockerignore` patterns + guard).

## 152-FZ (personal data)

A database backup is **another copy of personal data** (user emails, hashed passwords,
marketplace-credential ciphertext). Therefore: store in the Russian Federation (Selectel RU
region); apply retention and deletion; restrict access (role separation above); log access;
have an incident procedure. **No legal compliance guarantee is claimed** — retention period,
deletion SLA, processing agreement, and incident handling are organizational decisions for the
owner/legal, not settled by this code.

## What `pg_dump` does NOT capture

`pg_dump` backs up one database's schema+data, **not** cluster globals (roles, tablespaces).
The `pult_backup` read-only role and any other required roles are **infrastructure-as-code**:
the restore runbook/CI recreates required roles from a documented manifest **before**
`pg_restore` — production password hashes are never carried in the dump. A database dump is not
a full cluster backup.

## Backup DB role (`pult_backup`)

Read-only: LOGIN/CONNECT + `pg_read_all_data` (PG16 built-in) + read on sequences/schema. No
write, no CREATEDB/CREATEROLE/REPLICATION/BYPASSRLS, no object ownership. The project uses no
row-level security on the backed-up tables (evidence: no `ENABLE ROW LEVEL SECURITY` /
`CREATE POLICY` in migrations), so `pg_read_all_data` sees every needed row. The role is created
by infrastructure, never by application migrations; synthetic CI creates it temporarily.

## Correctness (a bare upload is NOT success)

Backup success requires: pg_dump exit 0 + non-empty dump + `pg_restore --list` parses +
plaintext SHA-256 + encryption exit 0 + non-empty ciphertext + ciphertext SHA-256 + upload exit
0 + object exists with remote size == ciphertext size (HeadObject-equivalent). A manifest
records format/created_at/run-uuid/server-version/system-identifier(if permitted)/alembic-head/
both SHA-256s/sizes/object-key/tool versions.

## Verified restore

### Erasure blocking foundation (not automatic replay or application admission)

`restore.sh` in the default runner returns **HOLD** (exit 75) before reading
restore credentials, fetching S3 content or contacting PostgreSQL unless a fresh
independent signature verifies. A valid signature only changes the outcome to
`READY_FOR_SEPARATE_REVIEW` (exit 76, still a stop). Neither path opens the database.
The default image has no mounted authority, trust pin, or interpreter runtime.
The synthetic CI fixture is not an alternative production command.

For a trusted deployment, the platform operator must mount a reviewed isolated
Python runtime (including the locked Ed25519 verifier dependency) at
`/usr/local/bin/restore-review-runtime`, and provision root-owned
`/usr/local/bin/restore-review-trust` with a read-only raw 32-byte Ed25519 public pin
`independent.ed25519.pub` and the Unix endpoint `independent.sock`. These paths
must be immutable to the runner and not restored from backups. No live source,
key, mount, or deployment is provisioned by this change.

For each invocation the verifier sends one canonical JSON request and closes its
write half. The request includes a fresh random nonce, the protocol purpose
`pult.restore.reconciliation-review.v1`, the result to attest
`INDEPENDENTLY_RECONCILED`, and exact scope, opaque target identity
(`RESTORE_REVIEW_TARGET_ID`), sequence, checkpoint digest and backup digest. An
independent authority may return a raw 64-byte Ed25519 signature over those exact
bytes and close the connection **only after** comparing these fields with its own
current reconciled evidence. A signer that echoes the caller's claims, or a
legacy checkpoint without a fresh signature, is not a trusted source. The client
uses a single monotonic four-second exchange window, with no retries or cached
answers. Invalid, mismatched, expired and unavailable replies remain HOLD.

The explicitly built, local-only `synthetic-restore-ci` image retains the
isolated restore exercise. It requires a complete erasure checkpoint before
fetching its synthetic S3 content. An empty checkpoint still does not constitute
fresh reconciliation. The checkpoint check is a deliberately conservative availability
tradeoff: **any nonempty history blocks the entire restore**, even if those UUIDs
are absent from `users`. No descendant/ownerless data is assumed erased and no
automatic `DELETE` is attempted. Intent/partial/completed erasures all require
reconciliation; ordinary reversible account closure is not a completed purge.

The UTF-8/ASCII checkpoint contract has exactly five LF-separated lines for an
authoritative empty history (no optional/unknown fields):

```text
pult-erasure-checkpoint-v1
scope <installation-scope>
sequence <positive-canonical-decimal>
backup-sha256 <lowercase-64-hex-ciphertext-digest>
coverage complete
```

Extra records, missing history, partial batches, unknown versions and mismatched
pins fail closed. Supply the read-only file plus its exact SHA-256, installation
scope, **exact current head sequence**, and backup digest through the restore-only
environment contract. These pins must come from trusted current state **outside
the restored database, backup manifest and checkpoint transport**. Taking the
digest from an untrusted file beside that same file is not authentication or
freshness. An empty set means complete history across the eligible recovery
horizon, not an empty batch. Do not manufacture an empty checkpoint to restore
an installation with erasures. Only the synthetic CI fixture may assert its
known empty history. Snapshotted bytes are bounded to 64 KiB and hash-checked;
the fetched ciphertext must additionally match the trusted backup digest.

The target must be a separate isolated database with **no application, scheduler,
external dispatchers or other clients throughout the operation**. Preserve the
original integrity count/checksum proof. After it, the runner sets PostgreSQL
`ALLOW_CONNECTIONS=false`, rejects remaining other sessions, and checks that the
local checkpoint export did not change. Exit zero and `QUARANTINED` mean only
that isolated restore completed; they **never** authorize application release.
Any failed stage leaves the target unapproved and infrastructure isolation must
remain in place. Do not point this runner at a working database. Quarantine
requires database-owner authority; errors are not bypassed.

No automatic reopening, rollback to a legacy unguarded runner, missing-checkpoint
override or synthetic bypass exists. Recovery of an interrupted run uses another
new isolated target. Before any future release, a separate reviewed procedure must
reconcile the latest durable external head, fence concurrent purges, perform full
replay/verification and authorize admission. The local export comparison alone
does not establish that an immutable external head has not advanced.

**Still open:** durable external journal writer/read protocol and independent
latest-head verification; full purge mapping/replay; real retention enforcement;
PITR admission. `ops/pitr/restore.sh` remains explicitly synthetic-only and is not
an alternative production admission path. This change does not erase old backups,
change retention periods, publish real checkpoints/IDs, or permit public launch.

A dormant bounded journal storage slice is documented in
[`erasure-journal-protocol.md`](erasure-journal-protocol.md). Its offline CAS/hash
proof is not independent head custody or latest-head freshness. It is not wired
to this runner, exports no empty checkpoint, and does not close the above gates.

Restore fetches, checks remote size + ciphertext SHA-256 against the manifest, decrypts with the
private identity, checks plaintext SHA-256, `pg_restore --list`, asserts the target is **empty**
(never `--clean`), restores, then runs integrity checks (Alembic head `rob1a2b3c4d01`, full
schema-set checksum, presence of critical tables, `users` count + row-checksum, UNIQUE enforced,
fresh insert works). Proven end-to-end on synthetic data in
`.github/workflows/backup_restore_synthetic.yml` against a pinned MinIO
(`minio/minio:RELEASE.2025-09-07T16-13-09Z@sha256:14cea493d9a34af32f524e538b8346cf79f3321eff8e708c1e2960462bd8936e`).

## Retention (policy only until 3C)

Default: daily 14 days, weekly 8 weeks, monthly by separate legal/business decision. **Not
enforced by any tool yet** — enforcement + monitoring + scheduling land in 3C. A storage
lifecycle policy is not a substitute for a proven retention tool.

## Roadmap

- **3E1B-3B** — PITR: continuous WAL archive + point-in-time synthetic restore (T1/T2/T3). Likely
  needs a thin custom PostgreSQL image (pinned base + pgBackRest/WAL-G) and `archive_mode`.
- **3E1B-3C** — operations: host systemd timer (or a dedicated one-shot Compose service),
  retention enforcement, monitoring/alerts (last-success age, WAL delay, dead-man switch — infra,
  never an app feature flag), production restore runbook, launch checklist, real Selectel bucket
  with Object Lock. Both 3B and 3C are launch blockers.
