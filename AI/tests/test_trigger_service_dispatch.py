import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

_AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _AI_DIR not in sys.path:
    sys.path.insert(0, _AI_DIR)

from services import trigger_service


class TriggerServiceDispatchTests(unittest.TestCase):
    def test_allowed_task_is_published_to_celery_app_queue(self):
        calls = []

        def send_task(task_name, *, args, kwargs, queue):
            calls.append((task_name, args, kwargs, queue))
            return SimpleNamespace(id="test-task-123")

        with patch.object(trigger_service, "SERVICE_API_KEY", "test-service-key"), patch.object(
            trigger_service.celery_app, "send_task", side_effect=send_task
        ):
            response = trigger_service.app.test_client().post(
                "/trigger/task",
                headers={"X-Service-Key": "test-service-key"},
                json={"task_name": "process_album", "args": ["memory-123"], "kwargs": {}},
            )

        self.assertEqual(response.status_code, 202)
        self.assertEqual(response.get_json()["task_id"], "test-task-123")
        self.assertEqual(calls, [("process_album", ["memory-123"], {}, "metadata_extraction_queue")])

    def test_broker_publish_failure_is_returned_as_dispatch_failure(self):
        def send_task(*args, **kwargs):
            raise ConnectionError("Redis unavailable")

        with patch.object(trigger_service, "SERVICE_API_KEY", "test-service-key"), patch.object(
            trigger_service.celery_app, "send_task", side_effect=send_task
        ):
            response = trigger_service.app.test_client().post(
                "/trigger/task",
                headers={"X-Service-Key": "test-service-key"},
                json={"task_name": "process_album", "args": ["memory-123"], "kwargs": {}},
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.get_json()["message"], "Celery task dispatch failed")
        self.assertIn("Redis unavailable", response.get_json()["detail"])

    def test_album_publish_failure_preserves_broker_detail(self):
        def send_task(*args, **kwargs):
            raise ConnectionError("Redis unavailable")

        with patch.object(trigger_service, "SERVICE_API_KEY", "test-service-key"), patch.object(
            trigger_service.celery_app, "send_task", side_effect=send_task
        ):
            response = trigger_service.app.test_client().post(
                "/trigger/album",
                headers={"X-Service-Key": "test-service-key"},
                json={"memory_id": "memory-123"},
            )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.get_json()["message"], "Pipeline dispatch failed")
        self.assertIn("Redis unavailable", response.get_json()["detail"])


if __name__ == "__main__":
    unittest.main()
