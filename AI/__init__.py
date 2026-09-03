import os
import sys

import numpy as np
if not hasattr(np, "long"):
    np.long = np.int64
if not hasattr(np, "ulong"):
    np.ulong = np.uint64

# Ensure root AI directory and its subdirectories are on sys.path
AI_DIR = os.path.dirname(os.path.abspath(__file__))
subdirs = [
    AI_DIR,
    os.path.join(AI_DIR, "core"),
    os.path.join(AI_DIR, "extractors"),
    os.path.join(AI_DIR, "pipelines"),
    os.path.join(AI_DIR, "standalone"),
    os.path.join(AI_DIR, "models"),
]

for d in subdirs:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)
