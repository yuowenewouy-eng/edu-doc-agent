# Stage 1: Build Frontend SPA
FROM node:20-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci || npm install
COPY frontend/ ./
ENV VITE_API_BASE=""
RUN npm run build

# Stage 2: Backend + Model + Tesseract OCR (Single-Container Live Link Ready)
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-eng \
    tesseract-ocr-chi-sim \
    && rm -rf /var/lib/apt/lists/* \
    && echo "precedence ::ffff:0:0/96  100" >> /etc/gai.conf

WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY model/ ./model/
COPY backend/ ./backend/
COPY docs/ ./docs/
COPY README.md ./README.md
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN mkdir -p /app/data && chmod -R 777 /app/data

ENV HOME=/tmp
ENV STORAGE_DIR=/app/data
ENV PORT=7860
EXPOSE 7860

CMD ["sh", "-c", "uvicorn backend.app:app --host 0.0.0.0 --port ${PORT:-7860}"]
