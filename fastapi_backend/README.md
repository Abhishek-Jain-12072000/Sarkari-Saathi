# Sarkari Saathi — Python FastAPI Backend (Cloud Run Export)

Because the AI Studio Build preview container runs a Node.js/Vite runtime, the live preview serves the React + Express (`server.ts`) backend. This folder provides the equivalent Python + FastAPI backend for external Cloud Run deployment.

## Local Run

```bash
cd fastapi_backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export GEMINI_API_KEY="your-key"
uvicorn main:app --host 0.0.0.0 --port 8080 --reload
```

## Deploy to Google Cloud Run

```bash
gcloud run deploy sarkari-saathi-api \
  --source . \
  --dockerfile fastapi_backend/Dockerfile \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=your-key
```
