import os
import sys

PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
CORE_DIR = os.path.join(AI_DIR, "core")
EXTRACTORS_DIR = os.path.join(AI_DIR, "extractors")
MODELS_DIR = os.path.join(AI_DIR, "models")

for d in [AI_DIR, CORE_DIR, EXTRACTORS_DIR, PIPELINES_DIR, MODELS_DIR]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)
