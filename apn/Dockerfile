FROM node:22-alpine AS web
WORKDIR /build/web2
COPY web2/package*.json ./
RUN npm ci
COPY web2/ ./
RUN npm run build

FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt requirements-perception.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
COPY --from=web /build/web2/dist /app/web2/dist
ENV APN_MEDIA_SOURCE=/data/surveillance APN_RUNTIME_DB=/data/runtime.sqlite3 APN_TOKEN=change-me
VOLUME ["/data"]
EXPOSE 8766
CMD ["python", "-m", "uvicorn", "apn.api.main:app", "--host", "0.0.0.0", "--port", "8766"]
