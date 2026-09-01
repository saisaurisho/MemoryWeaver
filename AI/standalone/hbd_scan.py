import numpy as np
import hdbscan

# --------------------------------------------------
# 1. LOAD EMBEDDINGS
# --------------------------------------------------

embeddings = np.load("embeddings.npy")

# Load corresponding image names
image_names = np.load("image_names.npy", allow_pickle=True)

print("Embeddings shape:", embeddings.shape)
print("Number of images:", len(image_names))


# --------------------------------------------------
# 2. CREATE HDBSCAN MODEL
# --------------------------------------------------

clusterer = hdbscan.HDBSCAN(
    min_cluster_size=5,
    min_samples=3,
    metric="euclidean"
)


# --------------------------------------------------
# 3. CLUSTER
# --------------------------------------------------

labels = clusterer.fit_predict(embeddings)


# --------------------------------------------------
# 4. DISPLAY RESULTS
# --------------------------------------------------

print("\nClustering completed!")

# Unique cluster IDs
unique_labels = sorted(set(labels))

print("Clusters found:", len(unique_labels))


# --------------------------------------------------
# 5. SHOW IMAGES IN EACH CLUSTER
# --------------------------------------------------

for cluster_id in unique_labels:

    print("\n==============================")

    if cluster_id == -1:
        print("NOISE / OUTLIERS")
    else:
        print("CLUSTER", cluster_id)

    print("==============================")

    # Find images belonging to this cluster
    indices = np.where(labels == cluster_id)[0]

    for index in indices:
        print(image_names[index])


# --------------------------------------------------
# 6. CLUSTER SUMMARY
# --------------------------------------------------

print("\n\nCLUSTER SUMMARY")
print("----------------")

for cluster_id in unique_labels:

    count = np.sum(labels == cluster_id)

    if cluster_id == -1:
        print(f"Noise: {count} images")
    else:
        print(f"Cluster {cluster_id}: {count} images")