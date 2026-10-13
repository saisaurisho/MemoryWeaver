# 11 · Security & Tenant Isolation Architecture

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [11_Security_Tenant_Isolation.svg](./11_Security_Tenant_Isolation.svg)
**Description**: End-to-end multi-tenant isolation, signed media delivery, and grandfathered legacy asset handling

---

## 1. Visual Architecture Diagram

![11 · Security & Tenant Isolation Architecture](./11_Security_Tenant_Isolation.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TD
    Req["Incoming REST Request"] --> JWTVerify["JWT Verification Middleware (protect)"]
    JWTVerify --> ExtractClaims["Extract req.user._id & Active memSpaceId"]

    subgraph IsolationGuards["Multi-Tenant Isolation Guards"]
        ExtractClaims --> SpaceCheck["MemSpace Access Check (Owner OR Accepted Contributor)"]
        SpaceCheck --> MongoScope["Scoped Mongoose Filters: { userId, memSpaceId }"]
        SpaceCheck --> GraphScope["Scoped GraphRAG Keys: userId:memSpaceId:type:id"]
        SpaceCheck --> MilvusScope["Scoped Vector Filter: expr='memSpaceId == "..."'"]
    end

    subgraph FriendSecurity["Friend Authorization & Restricted Filter"]
        ExtractClaims --> FriendCheck{"Accessing Friend Memory?"}
        FriendCheck -->|Yes| AreFriendsCheck["areFriends(requester, owner) == true"]
        AreFriendsCheck --> RestrictedFilter["restrictedUsers: { $ne: requester }"]
        RestrictedFilter --> ReadOnlyAccess["READ-ONLY ACCESS (Zero Mutation Permitted)"]
        FriendCheck -->|Stranger| RejectStranger["403 Forbidden (Blocked Before DB Query)"]
    end

    subgraph MediaProtection["Cloudinary Asset Security Policy"]
        MongoScope --> SignMedia["signMemoryRecord / signMediaItem"]
        SignMedia --> CheckDelivery{"Asset Delivery Type"}
        CheckDelivery -->|New Media| AuthSign["Authenticated Asset → HMAC Signed URL (24h Expiry)"]
        CheckDelivery -->|Legacy Media| Grandfather["Historical Legacy Assets (95 observed during audit) Grandfathered"]
        CheckDelivery -->|Avatar| PublicAvatar["Avatars Intentionally Public"]
    end

    subgraph StreamSecurity["Video Streaming Security"]
        ReadOnlyAccess & AuthSign --> SignedStream["Signed Stream URL (?expires=...&signature=...)"]
        SignedStream --> StreamVerify["verifySignedVideoStream (HMAC-SHA256 Token Validation)"]
    end

```

---

## 3. Architectural Explanation & Implementation Grounding

### Security Architecture Verified Facts
- **Zero Cross-Space Leaks**: Evaluated and verified across 6 retrieval providers.
- **Read-Only Friend Sharing**: Friends can read shared memories for personal review and video journal source selection, but cannot edit, update, or delete another user's content.
- **Grandfathered Legacy Policy**: Historical legacy assets (95 observed during system audit) remain grandfathered under public delivery types. User profile avatars remain intentionally public for UI profile rendering. All newly imported personal media and raw documents are ingested under `authenticated` delivery requiring server-signed 24-hour capability URLs.
- **Error Sanitization**: Server intercepts and masks technical errors (e.g. database connection strings or stack traces), delivering safe HTTP error responses.
