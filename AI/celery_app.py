import os
import sys

AI_DIR = os.path.dirname(os.path.abspath(__file__))
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

from celery import Celery
from dotenv import load_dotenv

load_dotenv()

CELERY_BROKER_URL = os.environ.get("CELERY_BROKER_URL", "amqp://guest:guest@localhost:5672//")

celery_app = Celery(
    "memoryweaver_pipeline",
    broker=CELERY_BROKER_URL,
    include=["tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
)