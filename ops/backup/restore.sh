#!/bin/sh
# The installed runner has no trusted live reconciliation provider yet.
# A checkpoint (including a matching empty checkpoint) is not fresh proof.
# Do not accept any environment variable, file or CLI flag as an override.
printf '%s\n' 'restore: HOLD: fresh independent reconciliation required' >&2
exit 75
