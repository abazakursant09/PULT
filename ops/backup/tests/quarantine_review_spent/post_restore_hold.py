"""Read-only synthetic recovery entry; recovered READY states are not trust inputs."""
from time import monotonic

from quarantine_review_challenge import RECOVERY_PURPOSE, RECOVERY_RESULT, Reviewer


class PostRestoreReview:
    """Create a new instance on every restore/recovery entry; never load a previous decision."""
    def __init__(self, trusted_independent_public_key, *, clock=monotonic, ttl=15):
        try:
            self._review=Reviewer(trusted_independent_public_key,clock=clock,ttl=ttl,purpose=RECOVERY_PURPOSE)
        except (TypeError,ValueError):
            self._review=None

    def begin(self, expected_scope):
        return self._review.issue(expected_scope) if self._review is not None else None

    def decide(self, expected_scope, *, challenge=None, response=None):
        proof=self._review.verify(challenge,response,expected_scope=expected_scope) if self._review is not None else None
        return {"decision":"READY_FOR_SEPARATE_REVIEW" if proof and proof.result==RECOVERY_RESULT else "HOLD",
                "automatic_admission":False,"release_authorized":False}
