import os
import re

with open("docs/README.md", "r", encoding="utf-8") as f:
    content = f.read()

links = re.findall(r'\[([^\]]+)\]\(([^)]+)\)', content)
print(f"Checking {len(links)} links in docs/README.md:")

missing = 0
for text, link in links:
    if link.startswith("http") or link.startswith("#"):
        continue
    norm_path = os.path.normpath(os.path.join("docs", link))
    exists = os.path.exists(norm_path)
    status = "OK" if exists else "MISSING"
    print(f"  [{status}] '{text}' -> {norm_path}")
    if not exists:
        missing += 1

print(f"\nTotal local links checked: {len(links)}. Missing: {missing}")
