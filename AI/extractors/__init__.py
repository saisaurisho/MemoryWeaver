import os
import sys

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
CORE_DIR = os.path.join(AI_DIR, "core")
MODELS_DIR = os.path.join(AI_DIR, "models")

for d in [AI_DIR, CORE_DIR, EXTRACTORS_DIR, MODELS_DIR]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)
