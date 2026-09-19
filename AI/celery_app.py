import os
AI_DIR = os.path.dirname(os.path.abspath(__file__))

from celery import Celery
from dotenv import load_dotenv

load_dotenv()

CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "amqp://guest:guest@localhost:5672//")

celery_app = Celery(
    "memoryweaver_pipeline",
    broker=CELERY_BROKER_URL,
    include=["tasks.album_tasks", "tasks.document_tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    broker_heartbeat=0,  # Disable heartbeat timeouts so heavy CPU tasks don't disconnect from RabbitMQ
    broker_connection_retry_on_startup=True,
)

