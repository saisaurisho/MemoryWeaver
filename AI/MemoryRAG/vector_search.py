from pymongo import MongoClient
import os
from dotenv import load_dotenv

load_dotenv()

# Connect to MongoDB
client = MongoClient(os.getenv("MONGO_URI"))

db = client["memoryweaver"]
collection = db["imagemetadatas"]


def search_similar_images(query_vector, top_k=10):

    pipeline = [
        {
            "$vectorSearch": {
                "index": "image_vector_index",
                "path": "clip.embedding",
                "queryVector": query_vector,
                "numCandidates": 50,
                "limit": top_k
            }
        },
        {
            "$project": {
                "_id": 0,
                "imageId": 1,
                "url": 1,
                "caption": 1,
                "emotions": 1,
                "faces": 1,
                "objects": 1,
                "ocr": 1,
                
                "aesthetic": 1,
                "clip":1,
                "score": {
                    "$meta": "vectorSearchScore"
                }
            }
        }
    ]

    results = list(collection.aggregate(pipeline))

    return results

