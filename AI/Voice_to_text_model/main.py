

from fastapi import FastAPI, UploadFile, File
from pathlib import Path

from AI.Voice_to_text_model.voice_to_text import transcribe_audio


app = FastAPI()

DATA_DIR = Path("data")
DATA_DIR.mkdir(exist_ok=True)


@app.post("/api/voice")
async def voice_pipeline(audio: UploadFile = File(...)):

    suffix = Path(audio.filename).suffix

    temp = DATA_DIR / f"input{suffix}"

    try:

        audio_data = await audio.read()

        temp.write_bytes(audio_data)

        transcript = transcribe_audio(temp)

        return {
            "transcript": transcript
        }

    finally:

        temp.unlink(missing_ok=True)