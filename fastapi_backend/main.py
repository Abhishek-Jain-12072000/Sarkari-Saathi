import base64
import json
import os
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.cloud import firestore
from google.genai import types
from pydantic import BaseModel, Field

CONFIG_PATH = Path(__file__).resolve().parent.parent / "firebase-applet-config.json"
if CONFIG_PATH.exists():
    FIREBASE_CFG = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
else:
    FIREBASE_CFG = {
        "projectId": os.getenv("FIREBASE_PROJECT_ID", ""),
        "firestoreDatabaseId": os.getenv("FIRESTORE_DATABASE_ID", "(default)"),
    }

AGENT_MODEL = "gemini-4-argon"
TRANSCRIBE_MODEL = "gemini-3.5-transcribe"
TTS_MODEL = "gemini-3.8-flash-lite-tts"

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi (Devanagari script)",
    "ta": "Tamil (Tamil script)",
    "mr": "Marathi (Devanagari script)",
}

app = FastAPI(title="Sarkari Saathi FastAPI Backend", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_genai_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not set.")
    return genai.Client(api_key=api_key)


def get_firestore_client() -> firestore.Client:
    return firestore.Client(
        project=FIREBASE_CFG["projectId"],
        database=FIREBASE_CFG.get("firestoreDatabaseId") or "(default)",
    )


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str


class ConsultRequest(BaseModel):
    message: str | None = None
    language: Literal["en", "hi", "ta", "mr"] = "en"
    imageBase64: str | None = None
    imageMimeType: str | None = None
    audioBase64: str | None = None
    audioMimeType: str | None = None
    history: list[HistoryTurn] = Field(default_factory=list)


class TranscribeRequest(BaseModel):
    audioBase64: str
    mimeType: str
    language: Literal["en", "hi", "ta", "mr"] = "en"


class SpeakRequest(BaseModel):
    text: str
    language: Literal["en", "hi", "ta", "mr"] = "en"


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "runtime": "python-fastapi",
        "model": AGENT_MODEL,
        "databaseId": FIREBASE_CFG.get("firestoreDatabaseId"),
    }


@app.post("/api/agent/consult")
def consult(req: ConsultRequest) -> dict[str, Any]:
    if not req.message and not req.imageBase64 and not req.audioBase64:
        raise HTTPException(status_code=400, detail="Provide text, audio, or document image.")

    client = get_genai_client()
    db = get_firestore_client()
    target_lang = LANGUAGE_NAMES.get(req.language, "English")

    def lookup_schemes_in_firestore(
        category: str = "all",
        annualIncomeInr: float | None = None,
        landHectares: float | None = None,
        keyword: str = "",
    ) -> dict[str, Any]:
        docs = [d.to_dict() for d in db.collection("schemes").stream()]
        if not docs:
            return {"source": "firestore", "emptyCatalog": True, "schemes": []}
        filtered = docs
        if category and category != "all":
            filtered = [s for s in filtered if s.get("category") == category]
        if keyword:
            kw = keyword.lower()
            kw_match = [
                s
                for s in filtered
                if kw in str(s.get("name", "")).lower()
                or kw in str(s.get("benefitSummary", "")).lower()
                or kw in str(s.get("eligibilitySummary", "")).lower()
            ]
            if kw_match:
                filtered = kw_match
        if annualIncomeInr and annualIncomeInr > 0:
            inc = [
                s
                for s in filtered
                if float(s.get("maxIncomeInr", 0)) == 0
                or annualIncomeInr <= float(s.get("maxIncomeInr", 0))
            ]
            if inc:
                filtered = inc
        if landHectares and landHectares > 0:
            lnd = [
                s
                for s in filtered
                if float(s.get("maxLandHectares", 0)) == 0
                or landHectares <= float(s.get("maxLandHectares", 0))
            ]
            if lnd:
                filtered = lnd
        return {"source": "firestore", "count": len(filtered), "schemes": filtered}

    parts: list[types.Part] = []
    if req.imageBase64 and req.imageMimeType:
        parts.append(
            types.Part.from_bytes(
                data=base64.b64decode(req.imageBase64), mime_type=req.imageMimeType
            )
        )
    if req.audioBase64 and req.audioMimeType:
        parts.append(
            types.Part.from_bytes(
                data=base64.b64decode(req.audioBase64), mime_type=req.audioMimeType
            )
        )
    parts.append(
        types.Part.from_text(
            text=req.message
            or "Read the attached document, look up eligible schemes in Firestore, and draft an application."
        )
    )

    system_instruction = (
        f"You are Sarkari Saathi, an Indian government scheme advisor. "
        f"Always call lookup_schemes_in_firestore first, and also use Google Search "
        f"on official .gov.in / myscheme.gov.in portals for current rules. "
        f"Reply simply and warmly in {target_lang}."
    )

    response = client.models.generate_content(
        model=AGENT_MODEL,
        contents=[types.Content(role="user", parts=parts)],
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            tools=[lookup_schemes_in_firestore, types.Tool(google_search=types.GoogleSearch())],
            tool_config=types.ToolConfig(include_server_side_tool_invocations=True),
        ),
    )

    return {
        "reply": response.text or "",
        "language": req.language,
    }


@app.post("/api/audio/transcribe")
def transcribe(req: TranscribeRequest) -> dict[str, str]:
    client = get_genai_client()
    target_lang = LANGUAGE_NAMES.get(req.language, "the spoken language")
    response = client.models.generate_content(
        model=TRANSCRIBE_MODEL,
        contents=[
            types.Part.from_bytes(
                data=base64.b64decode(req.audioBase64), mime_type=req.mimeType
            ),
            types.Part.from_text(
                text=f"Transcribe this citizen voice query accurately into {target_lang}."
            ),
        ],
    )
    return {"transcript": (response.text or "").strip()}


@app.post("/api/audio/speak")
def speak(req: SpeakRequest) -> dict[str, str]:
    client = get_genai_client()
    response = client.models.generate_content(
        model=TTS_MODEL,
        contents=req.text[:1200],
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Kore")
                )
            ),
        ),
    )
    part = response.candidates[0].content.parts[0]
    if not part.inline_data or not part.inline_data.data:
        raise HTTPException(status_code=502, detail="Speech model returned no audio.")
    audio_b64 = base64.b64encode(part.inline_data.data).decode("ascii")
    return {"audioBase64": audio_b64, "mimeType": "audio/wav"}
