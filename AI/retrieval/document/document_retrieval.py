from vector_store.milvus_store import search_chunks


def retrieve_documents(query, user_id, mem_space_id, limit=8, document_id=None):
    return search_chunks(query, user_id, mem_space_id, limit, document_id)
