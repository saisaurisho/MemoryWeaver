import numpy as np
if not hasattr(np, "long"):
    np.long = int
if not hasattr(np, "ulong"):
    np.ulong = int

import os
AI_DIR = os.path.dirname(os.path.abspath(__file__))

from celery import Celery
from dotenv import load_dotenv

load_dotenv()

# Default to local Redis for current Windows development environment;
# production deployments can override CELERY_BROKER_URL via environment variables.
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "amqp://guest:guest@localhost:5672//")

from kombu import Queue

celery_app = Celery(
    "memoryweaver_pipeline",
    broker=CELERY_BROKER_URL,
    include=[
        "tasks.album_tasks",
        "tasks.document_tasks",
        "tasks.graph_tasks",
        "tasks.video_journal_tasks",
        "tasks.video_metadata_tasks",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    broker_heartbeat=0,
    broker_connection_retry_on_startup=True,
    broker_transport_options={"visibility_timeout": 3600},
    task_default_queue="metadata_extraction_queue",
    task_queues=[
        Queue("metadata_extraction_queue", routing_key="metadata.#"),
        Queue("video_journal_generation", routing_key="video_journal.#"),
        Queue("video_journal_queue", routing_key="video_journal.#"),
        Queue("video_metadata_queue", routing_key="video_metadata.#"),
    ],
    task_routes={
        "tasks.album_tasks.process_album": {"queue": "metadata_extraction_queue", "routing_key": "metadata.album"},
        "tasks.document_tasks.process_document": {"queue": "metadata_extraction_queue", "routing_key": "metadata.document"},
        "tasks.video_journal_tasks.generate_video_journal": {"queue": "video_journal_generation", "routing_key": "video_journal.generate"},
        "tasks.video_metadata_tasks.process_video_metadata": {"queue": "video_metadata_queue", "routing_key": "video_metadata.process"},
    },
)



