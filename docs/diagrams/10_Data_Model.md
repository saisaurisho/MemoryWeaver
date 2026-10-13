# 10 · Logical Data Model & Knowledge Graph Schema

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [10_Data_Model.svg](./10_Data_Model.svg)
**Description**: Dual-persistence architecture separating MongoDB document storage from Neo4j GraphRAG relationships

---

## 1. Visual Architecture Diagram

![10 · Logical Data Model & Knowledge Graph Schema](./10_Data_Model.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
classDiagram
    class User {
        +ObjectId _id
        +String name
        +String email
        +String password
        +String profilePicture
    }
    class MemSpace {
        +ObjectId _id
        +String userId
        +String name
        +Array contributors
    }
    class Memory {
        +ObjectId _id
        +String userId
        +String memSpaceId
        +String title
        +String coverImage
        +String status
        +Array media
        +Array timeline
    }
    class ImageMetadata {
        +String memoryId
        +String imageId
        +Object caption
        +Object clip
        +Object objects
        +Object faces
        +Object ocr
        +Object aesthetic
    }
    class Person {
        +ObjectId _id
        +String userId
        +String memSpaceId
        +String key
        +String name
        +String relation
        +Array sharedMemories
    }
    class FaceCluster {
        +String clusterId
        +String personId
        +Array centroid
        +Array occurrences
    }
    class Event {
        +String memoryId
        +String title
        +String dateStart
        +Array mediaIds
        +Object signalWeights
    }
    class Document {
        +ObjectId _id
        +String memoryId
        +String name
        +String status
        +Array pages
        +Array chunks
    }
    class AskConversation {
        +ObjectId _id
        +ObjectId userId
        +ObjectId memSpaceId
        +String title
        +Number messageCount
    }
    class AskMessage {
        +ObjectId conversationId
        +String role
        +String content
        +Array sources
        +Object targetContext
    }
    class Journal {
        +ObjectId _id
        +ObjectId userId
        +ObjectId memSpaceId
        +String title
        +String status
        +Array memoryIds
        +ObjectId sourceConversationId
        +Object output
    }
    class Friendship {
        +String requester
        +String recipient
        +String status
    }

    User --> MemSpace : owns
    MemSpace --> Memory : scopes
    Memory --> ImageMetadata : has
    Memory --> Event : groups
    Person --> FaceCluster : binds
    Memory --> Document : contains
    MemSpace --> AskConversation : scopes
    AskConversation --> AskMessage : contains
    MemSpace --> Journal : scopes
    Journal --> Memory : references
    User --> Friendship : participates

```

---

## 3. Architectural Explanation & Implementation Grounding

### Data Model Integrity
- **Field Fidelity**: Models directly match current Mongoose schemas in `server/models/`.
- **Compound Scoping Indexes**: Every queryable collection features compound indexes on `{ userId: 1, memSpaceId: 1 }` ensuring strict multi-tenant isolation.
- **Graph vs. Document**: MongoDB remains the system of record for operational state and content; Neo4j maintains relational entity graph topologies.
