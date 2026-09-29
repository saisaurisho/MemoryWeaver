import os
import sys
from pathlib import Path

# Ensure AI directory is in Python path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv
from flask import Flask, jsonify, request

from retrieval.document.document_retrieval import retrieve_documents
from tasks.album_tasks import process_album
from tasks.document_tasks import process_document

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
    except Exception:
        return jsonify({"message": "Pipeline dispatch failed"}), 503
    return jsonify({"message": "Pipeline triggered", "memory_id": memory_id, "task_id": getattr(task, "id", None)}), 202


@app.route("/trigger/document", methods=["POST"])
def trigger_document():
    data = request.get_json(force=True)
    document_id = data.get("document_id")
    if not document_id:
        return jsonify({"message": "document_id is required"}), 400
    try:
        task = process_document.delay(document_id)
    except Exception:
        return jsonify({"message": "Document dispatch failed"}), 503
    return jsonify({"message": "Document pipeline triggered", "document_id": document_id, "task_id": getattr(task, "id", None)}), 202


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
    app.run(host="0.0.0.0", port=6001)

