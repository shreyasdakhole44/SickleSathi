FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py train.py voice_service.py MODEL_CARD.md ./
COPY rag/ ./rag/
COPY models/ ./models/
COPY data/scd_latent_risk_20000.csv ./data/scd_latent_risk_20000.csv
RUN python train.py

EXPOSE 8000
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8000}"]
