#!/bin/sh
# Only the immutable runner's adjacent, operator-provisioned runtime may verify
# a fresh reconciliation. Never look up a verifier in PATH or in restore inputs.
case "$0" in
    /*)
        runner_dir=${0%/*}
        if [ "$#" -eq 0 ] && [ -x "$runner_dir/restore-review-runtime/bin/python3" ] &&
           /usr/bin/env -i "$runner_dir/restore-review-runtime/bin/python3" -I -B \
               "$runner_dir/restore_reconcile.py" "$runner_dir/restore-review-trust" \
               "${RESTORE_ERASURE_EXPECTED_SCOPE-}" "${RESTORE_REVIEW_TARGET_ID-}" \
               "${RESTORE_ERASURE_EXPECTED_SEQUENCE-}" "${RESTORE_ERASURE_CHECKPOINT_SHA256-}" \
               "${RESTORE_ERASURE_EXPECTED_CIPHER_SHA256-}" </dev/null >/dev/null 2>&1; then
            printf '%s\n' 'restore: READY_FOR_SEPARATE_REVIEW: database remains closed' >&2
            exit 76
        fi
        ;;
esac
printf '%s\n' 'restore: HOLD: fresh independent reconciliation required' >&2
exit 75
