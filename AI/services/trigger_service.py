import os
import sys
from pathlib import Path

# Ensure AI directory is in Python path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv
from flask import Flask, jsonify, request

from celery_app import celery_app

load_dotenv()

app = Flask(__name__)
SERVICE_API_KEY = os.environ.get("SERVICE_API_KEY")

TASK_QUEUES = {
    "process_album": "metadata_extraction_queue",
    "tasks.video_metadata_tasks.process_video_metadata": "video_metadata_queue",
    "sync_memory_graph": "metadata_extraction_queue",
    "delete_media_graph": "metadata_extraction_queue",
    "delete_memory_graph": "metadata_extraction_queue",
    "delete_event_graph": "metadata_extraction_queue",
}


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
        task = celery_app.send_task("process_album", args=[memory_id], queue=TASK_QUEUES["process_album"])
    except Exception as error:
        app.logger.exception("Album pipeline dispatch failed for %s", memory_id)
        return jsonify({"message": "Pipeline dispatch failed", "detail": str(error)}), 503
    return jsonify({"message": "Pipeline triggered", "memory_id": memory_id, "task_id": getattr(task, "id", None)}), 202


@app.route("/trigger/document", methods=["POST"])
def trigger_document():
    data = request.get_json(force=True)
    document_id = data.get("document_id")
    if not document_id:
        return jsonify({"message": "document_id is required"}), 400
    try:
        task = celery_app.send_task(
            "tasks.document_tasks.process_document",
            args=[document_id],
            queue="metadata_extraction_queue",
        )
    except Exception as error:
        app.logger.exception("Document pipeline dispatch failed for %s", document_id)
        return jsonify({"message": "Document dispatch failed", "detail": str(error)}), 503
    return jsonify({"message": "Document pipeline triggered", "document_id": document_id, "task_id": getattr(task, "id", None)}), 202


@app.route("/trigger/task", methods=["POST"])
def trigger_task():
    """Publish approved Express-initiated tasks using this Celery app's broker."""
    data = request.get_json(force=True)
    task_name = data.get("task_name")
    if task_name not in TASK_QUEUES:
        return jsonify({"message": "Task is not allowed through this endpoint"}), 400

    args = data.get("args", [])
    kwargs = data.get("kwargs", {})
    if not isinstance(args, list) or not isinstance(kwargs, dict):
        return jsonify({"message": "args must be a list and kwargs must be an object"}), 400

    queue = TASK_QUEUES[task_name]
    requested_queue = data.get("queue")
    if requested_queue and requested_queue != queue:
        return jsonify({"message": "Requested queue does not match the task route"}), 400

    try:
        task = celery_app.send_task(task_name, args=args, kwargs=kwargs, queue=queue)
        if not getattr(task, "id", None):
            raise RuntimeError("Celery returned no task ID")
    except Exception as error:
        app.logger.exception("Celery task dispatch failed for %s", task_name)
        return jsonify({"message": "Celery task dispatch failed", "detail": str(error)}), 503
    return jsonify({"message": "Celery task dispatched", "task_id": task.id, "queue": queue}), 202


@app.route("/trigger/video-journal", methods=["POST"])
def trigger_video_journal():
    data = request.get_json(force=True)
    required = ("prompt", "user_id", "mem_space_id")
    if any(not data.get(field) for field in required):
        return jsonify({"message": "prompt, user_id, and mem_space_id are required"}), 400

    args = [
        data["prompt"], data["user_id"], data["mem_space_id"],
        data.get("album_id"), bool(data.get("allow_lower_threshold", False)),
        data.get("target_duration", 30), data.get("style", "nostalgic"),
        data.get("memory_ids", []),
        data.get("memory_refs", []),
    ]
    try:
        task = celery_app.send_task(
            "tasks.video_journal_tasks.generate_video_journal",
            args=args,
            queue="video_journal_generation",
            routing_key="video_journal.generate",
        )
        if not getattr(task, "id", None):
            raise RuntimeError("Celery returned no task ID")
    except Exception as error:
        app.logger.exception("Video journal dispatch failed")
        return jsonify({"message": "Video journal dispatch failed", "detail": str(error)}), 503
    return jsonify({"message": "Video journal dispatched", "task_id": task.id}), 202


@app.route("/milvus/legacy", methods=["POST"])
def legacy_milvus_operation():
    data = request.get_json(force=True)
    operation = data.get("operation")
    collection_name = data.get("collection_name") or (data.get("options") or {}).get("collection_name")
    from core.db import MILVUS_COLLECTION_NAME, get_legacy_milvus_client

    if collection_name != MILVUS_COLLECTION_NAME:
        return jsonify({"message": "Unsupported Milvus collection"}), 400
    try:
        client = get_legacy_milvus_client()
        if operation == "has_collection":
            return jsonify({"exists": client.has_collection(collection_name)}), 200
        options = data.get("options") or {}
        if operation == "create_collection":
            result = client.create_collection(**options)
        elif operation == "upsert":
            result = client.upsert(**options)
        else:
            return jsonify({"message": "Unsupported Milvus operation"}), 400
        return jsonify({"result": result}), 200
    except Exception as error:
        app.logger.exception("Legacy Milvus operation failed")
        return jsonify({"message": f"Milvus operation failed: {error}"}), 503


@app.route("/delete/document", methods=["POST"])
def delete_document_route():
    data = request.get_json(force=True)
    document_id = data.get("document_id")
    if not document_id:
        return jsonify({"message": "document_id is required"}), 400
    try:
        from vector_store.milvus_store import delete_document_vectors

        result = delete_document_vectors(document_id)
        return jsonify({"message": "Document vectors deleted", "document_id": document_id, "result": result}), 200
    except Exception as error:
        return jsonify({"message": f"Vector deletion failed: {error}"}), 500


@app.route("/index/document", methods=["POST"])
def index_document_route():
    data = request.get_json(force=True)
    document = data.get("document")
    chunks = data.get("chunks", [])
    if not document:
        return jsonify({"message": "document is required"}), 400
    try:
        from vector_store.milvus_store import index_chunks

        result = index_chunks(document, chunks)
        return jsonify(result), 200
    except Exception as error:
        return jsonify({"message": f"Vector indexing failed: {error}"}), 500


@app.route("/retrieve/documents", methods=["POST"])
def retrieve_documents_route():
    data = request.get_json(force=True)
    query = data.get("query", "").strip()
    user_id = data.get("user_id")
    mem_space_id = data.get("mem_space_id")
    document_id = data.get("document_id")
    if not query or not user_id or not mem_space_id:
        return jsonify({"message": "query, user_id, and mem_space_id are required"}), 400
    try:
        from retrieval.document.document_retrieval import retrieve_documents
        return jsonify({
            "results": retrieve_documents(
                query,
                user_id,
                mem_space_id,
                data.get("limit", 8),
                document_id=document_id,
            )
        })
    except Exception as error:
        return jsonify({"message": f"Document retrieval is unavailable: {error}"}), 503


@app.route("/retrieve/images", methods=["POST"])
def retrieve_images_route():
    data = request.get_json(force=True)
    query = data.get("query", "").strip()
    user_id = data.get("user_id")
    mem_space_id = data.get("mem_space_id")
    if not query or not user_id or not mem_space_id:
        return jsonify({"message": "query, user_id, and mem_space_id are required"}), 400
    try:
        from retrieval.image.image_retrieval import retrieve_images
        results = retrieve_images(
            refined_query=query,
            user_id=user_id,
            mem_space_id=mem_space_id,
            limit=data.get("limit", 5),
        )
        return jsonify({"results": results})
    except Exception as error:
        return jsonify({"message": f"Image retrieval is unavailable: {error}"}), 503


@app.route("/retrieve/rag", methods=["POST"])
def retrieve_rag_route():
    data = request.get_json(force=True)
    query = data.get("query", "").strip()
    user_id = data.get("user_id")
    mem_space_id = data.get("mem_space_id")
    if not query or not user_id or not mem_space_id:
        return jsonify({"message": "query, user_id, and mem_space_id are required"}), 400
    try:
        from MemoryRAG.agent import memory_rag_agent
        result = memory_rag_agent(
            user_prompt=query,
            user_id=str(user_id),
            mem_space_id=str(mem_space_id),
            top_k=data.get("limit", 5),
        )
        return jsonify(result)
    except Exception as error:
        return jsonify({"message": f"RAG retrieval agent failed: {error}"}), 503


@app.route("/delete/album", methods=["POST"])
def delete_album_kg_route():
    data = request.get_json() or {}
    memory_id = data.get("memoryId")
    user_id = data.get("userId", "")
    if not memory_id:
        return jsonify({"message": "memoryId is required"}), 400

    try:
        from standalone.kg_ingest import delete_album_from_kg
        success = delete_album_from_kg(user_id, memory_id)
        return jsonify({"message": "Album deleted from Knowledge Graph", "success": success})
    except Exception as error:
        return jsonify({"message": f"Failed to delete album from KG: {error}"}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "6001")))

