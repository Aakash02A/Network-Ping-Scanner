"""Generate persisted unreachable alerts from monitoring observations."""

from app.services.alert_rules import CONSECUTIVE_OBSERVATIONS, is_no_response, starts_streak


class AlertService:
    def __init__(self, monitoring_repository, alert_repository):
        self.monitoring_repository = monitoring_repository
        self.alert_repository = alert_repository

    @staticmethod
    def _max_observation_gap(session: dict) -> float:
        # Each monitoring cycle waits the configured interval after completing its probes.
        # The timeout plus scheduler tolerance bounds an ordinary next observation.
        return session['interval_seconds'] + session['timeout_ms'] / 1000 + 2

    def process_observation(self, session_id: str, target_id: str, *, observation_id=None, connection=None) -> list[dict]:
        """Evaluate one persisted target observation in its caller's transaction when supplied."""
        with self.alert_repository.connection(connection) as db:
            session = self.monitoring_repository.get_session(session_id)
            context = self.alert_repository.target_context(session_id, target_id, connection=db)
            if session is None or context is None:
                return []

            observations = self.monitoring_repository.recent_target_observations(
                session_id,
                target_id,
                limit=CONSECUTIVE_OBSERVATIONS + 1,
                connection=db,
            )
            if not observations:
                return []
            latest = observations[0]
            # Ignore attempts to replay an older observation after newer evidence exists.
            if observation_id is not None and latest['observation_id'] != observation_id:
                return []

            incident = self.alert_repository.active_incident(
                session_id, target_id, 'host_unreachable', connection=db
            )
            if latest['outcome'] == 'response' and incident is not None:
                resolved = self.alert_repository.resolve_incident(
                    incident,
                    observation=latest,
                    reason='recovered',
                    connection=db,
                )
                return [resolved] if resolved else []

            if starts_streak(observations, is_no_response, max_gap_seconds=self._max_observation_gap(session)):
                created = self.alert_repository.create_incident(
                    context=context,
                    rule_code='host_unreachable',
                    severity='Critical',
                    description=f"No ICMP reply from {context['device_name']} in three consecutive monitoring checks.",
                    trigger_rule='3 consecutive no-response checks',
                    observation=latest,
                    connection=db,
                )
                return [created] if created else []

            # Errors and every other non-no_response observation naturally break a
            # pending streak; missing rows are not treated as failed probes.
            return []
