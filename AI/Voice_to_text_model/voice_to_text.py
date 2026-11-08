from pathlib import Path
import speech_recognition as sr


def transcribe_audio(audio_path: Path):

    print("Reached transcribe function")

    recognizer = sr.Recognizer()

    # Read the audio file
    with sr.AudioFile(str(audio_path)) as source:

        audio = recognizer.record(source)

    print("Audio loaded")
    print("Transcribing...")

    try:

        # Google Web Speech Recognition
        text = recognizer.recognize_google(audio)

        print("Transcription:", text)

        return text.strip()

    except sr.UnknownValueError:

        print("Could not understand the audio")
        return ""

    except sr.RequestError as e:

        print("Google Speech Recognition error:", e)
        return ""