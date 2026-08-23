import os
import json
import asyncio
import aio_pika
import requests
import tempfile
from datetime import datetime

# ============================================================
# CONFIGURATION
# ============================================================

RABBITMQ_URL = os.getenv(
    "RABBITMQ_URL",
    "amqp://localhost"
)

REQUEST_QUEUE = "ai_analysis_requests"
RESULT_QUEUE = "ai_analysis_results"


# ============================================================
# OPTIONAL AI IMPORTS
# ============================================================

# These are loaded only if available.
# The worker will continue running if a particular
# AI library is not installed.

try:
    from PIL import Image
    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False


# ============================================================
# DOWNLOAD IMAGE
# ============================================================

def download_image(image_url):
    """
    Download an image from the URL supplied by Node.js.
    Returns the local temporary file path.
    """

    response = requests.get(
        image_url,
        timeout=60
    )

    response.raise_for_status()

    suffix = ".jpg"

    content_type = response.headers.get(
        "content-type",
        ""
    ).lower()

    if "png" in content_type:
        suffix = ".png"
    elif "webp" in content_type:
        suffix = ".webp"
    elif "jpeg" in content_type:
        suffix = ".jpg"

    temp_file = tempfile.NamedTemporaryFile(
        delete=False,
        suffix=suffix
    )

    temp_file.write(response.content)
    temp_file.close()

    return temp_file.name


# ============================================================
# BASIC IMAGE INFORMATION
# ============================================================

def extract_image_metadata(image_path):
    """
    Extract basic image information.
    """

    if not PIL_AVAILABLE:
        return None

    try:

        image = Image.open(image_path)

        return {
            "width": image.width,
            "height": image.height,
            "format": image.format,
            "mode": image.mode
        }

    except Exception as error:

        print(
            "Image metadata extraction failed:",
            error
        )

        return None


# ============================================================
# AI PLACEHOLDERS
# ============================================================
#
# IMPORTANT:
# Replace these functions with your existing
# InsightFace / CLIP / OCR / object detection /
# aesthetic models if they already exist.
#
# The RabbitMQ + MongoDB pipeline will work with
# this structure.
# ============================================================

def run_clip(image_path):

    """
    CLIP analysis.

    Replace this with your existing CLIP implementation.
    """

    return {
        "status": "not_configured"
    }


def run_object_detection(image_path):

    """
    Object detection.

    Replace this with your existing object detection model.
    """

    return []


def run_face_analysis(image_path):

    """
    Face detection / recognition / emotion analysis.

    Replace this with your existing InsightFace implementation.
    """

    return []


def run_emotion_analysis(image_path):

    """
    Emotion analysis.

    Replace this with your existing emotion model.
    """

    return []


def run_ocr(image_path):

    """
    OCR analysis.

    Replace this with your existing PaddleOCR implementation.
    """

    return {
        "text": "",
        "status": "not_configured"
    }


def run_aesthetic_analysis(image_path):

    """
    Aesthetic scoring.

    Replace this with your existing aesthetic predictor.
    """

    return {
        "score": None,
        "status": "not_configured"
    }


# ============================================================
# PROCESS IMAGE
# ============================================================

def process_image(media_id, image_url):

    print()
    print("================================")
    print("PROCESSING AI REQUEST")
    print("================================")

    print("Media ID:", media_id)
    print("Image:", image_url)

    image_path = None

    try:

        # ----------------------------------------------------
        # Download image
        # ----------------------------------------------------

        image_path = download_image(
            image_url
        )

        print(
            "Image downloaded:",
            image_path
        )

        # ----------------------------------------------------
        # Basic image information
        # ----------------------------------------------------

        image_metadata = extract_image_metadata(
            image_path
        )

        # ----------------------------------------------------
        # AI PROCESSING
        # ----------------------------------------------------

        print("Running CLIP...")

        clip_result = run_clip(
            image_path
        )

        print("Running object detection...")

        objects_result = run_object_detection(
            image_path
        )

        print("Running face analysis...")

        faces_result = run_face_analysis(
            image_path
        )

        print("Running emotion analysis...")

        emotions_result = run_emotion_analysis(
            image_path
        )

        print("Running OCR...")

        ocr_result = run_ocr(
            image_path
        )

        print("Running aesthetic analysis...")

        aesthetic_result = run_aesthetic_analysis(
            image_path
        )

        # ----------------------------------------------------
        # BUILD RESULT
        # ----------------------------------------------------

        result = {

            "mediaId": media_id,

            "image": {
                "url": image_url,
                "metadata": image_metadata
            },

            "clip": clip_result,

            "objects": objects_result,

            "faces": faces_result,

            "emotions": emotions_result,

            "ocr": ocr_result,

            "aesthetic": aesthetic_result,

            "status": "completed",

            "error": None,

            "processedAt": datetime.utcnow().isoformat()
        }

        print()
        print("================================")
        print("AI PROCESSING COMPLETED")
        print("================================")

        print(
            json.dumps(
                result,
                indent=2,
                default=str
            )
        )

        return result

    except Exception as error:

        print(
            "AI processing failed:",
            error
        )

        return {

            "mediaId": media_id,

            "image": image_url,

            "clip": None,

            "objects": None,

            "faces": None,

            "emotions": None,

            "ocr": None,

            "aesthetic": None,

            "status": "failed",

            "error": str(error)
        }

    finally:

        # ----------------------------------------------------
        # Delete temporary image
        # ----------------------------------------------------

        if image_path:

            try:

                if os.path.exists(image_path):
                    os.remove(image_path)

            except Exception as error:

                print(
                    "Could not remove temporary image:",
                    error
                )


# ============================================================
# RABBITMQ WORKER
# ============================================================

async def main():

    print()
    print("================================")
    print("AI WORKER STARTING")
    print("================================")

    print(
        "Connecting to RabbitMQ..."
    )

    connection = await aio_pika.connect_robust(
        RABBITMQ_URL
    )

    channel = await connection.channel()

    # --------------------------------------------------------
    # REQUEST QUEUE
    # --------------------------------------------------------

    request_queue = await channel.declare_queue(
        REQUEST_QUEUE,
        durable=True
    )

    # --------------------------------------------------------
    # RESULT QUEUE
    # --------------------------------------------------------

    await channel.declare_queue(
        RESULT_QUEUE,
        durable=True
    )

    print()
    print("================================")
    print("AI WORKER STARTED")
    print("================================")

    print(
        "Waiting for AI requests..."
    )

    # --------------------------------------------------------
    # PROCESS REQUESTS
    # --------------------------------------------------------

    async with request_queue.iterator() as queue_iter:

        async for message in queue_iter:

            async with message.process():

                try:

                    data = json.loads(
                        message.body.decode()
                    )

                    print()
                    print(
                        "AI REQUEST RECEIVED"
                    )

                    print(
                        json.dumps(
                            data,
                            indent=2
                        )
                    )

                    # ------------------------------------------------
                    # Extract request information
                    # ------------------------------------------------

                    media_id = data.get(
                        "mediaId"
                    )

                    image_url = data.get(
                        "imagePath"
                    )

                    # Some implementations may send "image"
                    # instead of "imagePath".

                    if not image_url:

                        image_url = data.get(
                            "image"
                        )

                    if not media_id:

                        raise ValueError(
                            "mediaId missing from AI request"
                        )

                    if not image_url:

                        raise ValueError(
                            "imagePath/image missing from AI request"
                        )

                    # ------------------------------------------------
                    # Run AI
                    # ------------------------------------------------

                    result = await asyncio.to_thread(
                        process_image,
                        media_id,
                        image_url
                    )

                    # ------------------------------------------------
                    # Send result to result queue
                    # ------------------------------------------------

                    result_message = aio_pika.Message(
                        body=json.dumps(
                            result,
                            default=str
                        ).encode(),

                        delivery_mode=(
                            aio_pika.DeliveryMode.PERSISTENT
                        ),

                        content_type="application/json"
                    )

                    await channel.default_exchange.publish(
                        result_message,
                        routing_key=RESULT_QUEUE
                    )

                    print()
                    print(
                        "AI RESULT SENT TO RABBITMQ"
                    )

                    print(
                        "Media ID:",
                        media_id
                    )

                except Exception as error:

                    print()
                    print(
                        "================================"
                    )

                    print(
                        "AI WORKER ERROR"
                    )

                    print(
                        error
                    )

                    print(
                        "================================"
                    )


# ============================================================
# ENTRY POINT
# ============================================================

if __name__ == "__main__":

    try:

        asyncio.run(
            main()
        )

    except KeyboardInterrupt:

        print()
        print(
            "AI worker stopped."
        )