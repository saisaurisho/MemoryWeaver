import os
import uuid
from datetime import datetime

from PIL import Image
from PIL.ExifTags import TAGS, GPSTAGS
from pymongo import MongoClient
from geopy.geocoders import Nominatim

# -----------------------------
# MongoDB Connection
# -----------------------------

client = MongoClient("mongodb://localhost:27017/")
db = client["VideoJournal"]
collection = db["MediaMetadata"]

# -----------------------------
# Reverse Geocoder
# -----------------------------

geolocator = Nominatim(user_agent="VideoJournal")

# -----------------------------
# GPS Conversion
# -----------------------------

def convert_to_degrees(value):

    d = value[0][0] / value[0][1]
    m = value[1][0] / value[1][1]
    s = value[2][0] / value[2][1]

    return d + (m / 60.0) + (s / 3600.0)

# -----------------------------
# Extract EXIF
# -----------------------------

def extract_exif(image_path):

    metadata = {}

    image = Image.open(image_path)

    metadata["uuid"] = str(uuid.uuid4())

    metadata["file_name"] = os.path.basename(image_path)

    metadata["file_path"] = image_path

    metadata["file_size"] = os.path.getsize(image_path)

    metadata["resolution"] = f"{image.width} x {image.height}"

    metadata["media_type"] = "Image"

    metadata["upload_date"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    metadata["uploaded_by"] = "Spoorthy"

    metadata["owner"] = "Spoorthy"

    metadata["source"] = "Local Upload"

    metadata["embedding_status"] = "Pending"

    metadata["caption"] = ""

    metadata["event"] = ""

    metadata["location"] = "Unknown"

    metadata["latitude"] = None

    metadata["longitude"] = None

    exif = image.getexif()

    if exif:

        gps_data = {}

        for tag_id, value in exif.items():

            tag = TAGS.get(tag_id, tag_id)

            if tag == "GPSInfo":

                for key in value:

                    gps_tag = GPSTAGS.get(key, key)

                    gps_data[gps_tag] = value[key]

            else:

                metadata[tag] = str(value)

        if gps_data:

            try:

                lat = convert_to_degrees(gps_data["GPSLatitude"])

                if gps_data["GPSLatitudeRef"] != "N":
                    lat = -lat

                lon = convert_to_degrees(gps_data["GPSLongitude"])

                if gps_data["GPSLongitudeRef"] != "E":
                    lon = -lon

                metadata["latitude"] = lat
                metadata["longitude"] = lon

                location = geolocator.reverse((lat, lon))

                if location:
                    metadata["location"] = location.address

            except:
                pass

    return metadata

# -----------------------------
# Read all Images
# -----------------------------

UPLOAD_FOLDER = "uploads"

for file in os.listdir(UPLOAD_FOLDER):

    if file.lower().endswith((".jpg", ".jpeg", ".png")):

        path = os.path.join(UPLOAD_FOLDER, file)

        data = extract_exif(path)

        collection.insert_one(data)

        print("--------------------------------------")
        print("Stored :", file)
        print(data)

print("\nAll Metadata Stored Successfully.")