# 04 · AI Processing Pipeline

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [04_AI_Processing_Pipeline.svg](./04_AI_Processing_Pipeline.svg)
**Description**: Specialized vision, biometric, OCR, and clustering pipelines producing structured metadata

---

## 1. Visual Architecture Diagram

![04 · AI Processing Pipeline](./04_AI_Processing_Pipeline.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart LR
    subgraph Inputs["Ingested Media"]
        Photos["Photos (JPEG/PNG)"]
        Videos["Video Keyframes"]
        Docs["PDF Documents"]
    end

    subgraph Models["Specialized AI Models"]
        Florence["Florence-2 (Dense Captions)"]
        CLIP["OpenCLIP (512d Visual Embeddings)"]
        YOLO["YOLO11n (Object Bounding Boxes)"]
        LAION["LAION Aesthetic Scorer (0-1)"]
        InsightFace["InsightFace (512d Face Embeddings)"]
        DeepFace["DeepFace (Face Verification)"]
        PaddleOCR["PaddleOCR (Text on Images/Docs)"]
        MiniLM["MiniLM-L6-v2 (384d Dense Text Embeds)"]
    end

    subgraph Outputs["Derived Artifacts"]
        Captions["Captions & Concepts"]
        Objects["Object Detections"]
        Faces["Face Clusters & People"]
        Events["Temporal Events & Signals"]
        Chunks["Document Chunks (pageStart/End)"]
    end

    Photos --> Florence & CLIP & YOLO & LAION & InsightFace & PaddleOCR
    Videos --> Florence & YOLO & InsightFace
    Docs --> PaddleOCR & MiniLM

    Florence --> Captions
    YOLO --> Objects
    InsightFace & DeepFace --> Faces
    PaddleOCR & MiniLM --> Chunks
    Captions & Objects & Faces --> Events

```

---

## 3. Architectural Explanation & Implementation Grounding

### Deep AI Model Specifications
1. **Florence-2**: Generates descriptive, grounded captions capturing background, activities, and environments.
2. **OpenCLIP**: Produces 512-dimensional multimodal embeddings used for cross-modal text-to-image similarity search.
3. **YOLO11**: Performs fast object detection across 80 COCO classes, recording bounding boxes for prominence calculations.
4. **InsightFace & DeepFace**: Extracts 512d biometric vectors, filters non-frontal or low-confidence faces, and feeds DBSCAN clustering.
5. **PaddleOCR**: High-accuracy text recognition on physical signboards, documents, and scanned PDFs.
6. **LAION Aesthetic Scorer**: Scores visual composition and exposure on a normalized 0.0 - 1.0 scale to prioritize high-quality hero shots.
