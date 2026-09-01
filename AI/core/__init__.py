import os
import sys

CORE_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(CORE_DIR)

for d in [AI_DIR, CORE_DIR]:
    if d not in sys.path:
        sys.path.insert(0, d)
