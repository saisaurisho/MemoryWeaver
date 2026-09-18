import os
AI_DIR = os.path.dirname(os.path.abspath(__file__))

from celery import Celery
from dotenv import load_dotenv

load_dotenv()

# Default to local Redis for current Windows development environment;
# production deployments can override CELERY_BROKER_URL via environment variables.
CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://localhost:6379/0")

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
    # Redis broker transport options for compatibility with Redis 5.x RESP2
    broker_transport_options={"visibility_timeout": 3600},
)
