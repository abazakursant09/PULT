#!/bin/sh
# Only the operator-provisioned runtime at the installed path may verify a
# fresh reconciliation. Launch aliases, PATH and restore inputs never select it.
if [ "$#" -eq 0 ] && [ -x /usr/local/bin/restore-review-runtime/bin/python3 ] &&
   /usr/bin/env -i /usr/local/bin/restore-review-runtime/bin/python3 -I -B \
       /usr/local/bin/restore_reconcile.py /usr/local/bin/restore-review-trust \
       "${RESTORE_ERASURE_EXPECTED_SCOPE-}" "${RESTORE_REVIEW_TARGET_ID-}" \
       "${RESTORE_ERASURE_EXPECTED_SEQUENCE-}" "${RESTORE_ERASURE_CHECKPOINT_SHA256-}" \
       "${RESTORE_ERASURE_EXPECTED_CIPHER_SHA256-}" </dev/null >/dev/null 2>&1; then
    printf '%s\n' 'restore: READY_FOR_SEPARATE_REVIEW: database remains closed' >&2
    exit 76
fi
printf '%s\n' 'restore: HOLD: fresh independent reconciliation required' >&2
exit 75
