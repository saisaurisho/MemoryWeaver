import os
import sys
import json
from dotenv import load_dotenv

load_dotenv()
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from pymongo import MongoClient
from bson import ObjectId
from vector_store.milvus_store import index_chunks, search_chunks, COLLECTION_NAME, get_milvus_client

def test_rag_consistency():
    mongo_uri = os.environ.get("MONGODB_URI")
    if not mongo_uri:
        print("Error: MONGODB_URI environment variable not set")
        return False
    client = MongoClient(mongo_uri)
    db = client.get_database("memoryweaver")
    
    doc_id = "6aab7d89672dde0b404f7b5f"
    doc = db.documents.find_one({"_id": ObjectId(doc_id)})
    if not doc:
        print(f"Error: Document {doc_id} not found in MongoDB")
        return False
        
    print(f"1. Persisted Document loaded from MongoDB:")
    print(f"   Name: '{doc.get('name')}'")
    print(f"   Status in DB: '{doc.get('status')}'")
    print(f"   Extracted text chars: {len(doc.get('extractedText', ''))}")
    print(f"   Page count: {doc.get('pageCount')}")
    print(f"   Chunks count: {len(doc.get('chunks', []))}")
    
    chunks = doc.get("chunks", [])
    if not chunks:
        print("Error: No chunks found in document")
        return False
        
    print(f"2. Persisted Chunk[0]:")
    print(f"   chunkIndex: {chunks[0].get('chunkIndex')}")
    print(f"   pageStart: {chunks[0].get('pageStart')}")
    print(f"   pageEnd: {chunks[0].get('pageEnd')}")
    print(f"   snippet: '{chunks[0].get('text', '')[:100]}...'")
    
    # Check/Index into Milvus
    print(f"3. Indexing into Milvus '{COLLECTION_NAME}'...")
    index_res = index_chunks(doc, chunks)
    print(f"   Indexed: {index_res}")
    
    # Update DB status to ready
    db.documents.update_one(
        {"_id": ObjectId(doc_id)},
        {"$set": {"status": "ready", "indexedChunkCount": index_res["indexed"]}, "$unset": {"processingError": ""}}
    )
    print("   Updated MongoDB status to 'ready'")
    
    # 4. Search Milvus
    query = "What is flow control?"
    print(f"4. Searching Milvus for query: '{query}'...")
    results = search_chunks(
        query=query,
        user_id=str(doc["userId"]),
        mem_space_id=str(doc["memSpaceId"]),
        limit=5,
        document_id=doc_id
    )
    print(f"   Hits returned: {len(results)}")
    for i, hit in enumerate(results):
        print(f"   Hit #{i+1}:")
        print(f"     document_id: {hit.get('document_id')}")
        print(f"     chunk_index: {hit.get('chunk_index')}")
        print(f"     page_start: {hit.get('page_start')}")
        print(f"     score: {hit.get('score')}")
        print(f"     snippet: '{hit.get('text', '')[:100]}...'")
        
    client.close()
    return len(results) > 0

if __name__ == "__main__":
    success = test_rag_consistency()
    print(f"Result: {'PASS' if success else 'FAIL'}")
    sys.exit(0 if success else 1)
