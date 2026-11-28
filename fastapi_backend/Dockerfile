FROM python:3.11-slim

WORKDIR /app
COPY fastapi_backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY fastapi_backend/main.py ./main.py
COPY firebase-applet-config.json ./firebase-applet-config.json

EXPOSE 8080
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]
