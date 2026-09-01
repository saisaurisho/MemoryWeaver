import os
import sys

AI_DIR = os.path.dirname(os.path.abspath(__file__))
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

from flask import Flask, request, jsonify
from dotenv import load_dotenv
from tasks import process_album

load_dotenv()

app = Flask(__name__)
SERVICE_API_KEY = os.environ.get("SERVICE_API_KEY")


@app.before_request
def check_service_key():
    key = request.headers.get("X-Service-Key")
    if not SERVICE_API_KEY or key != SERVICE_API_KEY:
        return jsonify({"message": "Not authorized"}), 401


@app.route("/trigger/album", methods=["POST"])
def trigger_album():
    data = request.get_json(force=True)
    memory_id = data.get("memory_id")

    if not memory_id:
        return jsonify({"message": "memory_id is required"}), 400

    try:
        task = process_album.delay(memory_id)
    except Exception as exc:
        app.logger.error(
            "Celery dispatch failed for memory_id=%s; error_type=%s",
            memory_id,
            type(exc).__name__,
        )
        return jsonify({"message": "Pipeline dispatch failed"}), 503

    return jsonify({
        "message": "Pipeline triggered",
        "memory_id": memory_id,
        "task_id": getattr(task, "id", None),
    }), 202


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=6001)
