# Deployment guide

APN is a stateful video-analysis application, not a static website. A production host must provide persistent storage for authorised surveillance, processed observations, reports and the runtime audit database.

## Required production services

1. A Linux container host with persistent disk and sufficient CPU/GPU capacity for the selected detector.
2. An authorised video source mounted at `/data/surveillance`, or an RTSP/NVR adapter configured for the store.
3. A persistent runtime database at `/data/runtime.sqlite3`.
4. A strong `APN_TOKEN` supplied through the host’s secret manager.
5. HTTPS termination and an authenticated reverse proxy for non-local deployment.

Do not commit surveillance, model weights, runtime databases, evidence crops or deployment tokens to Git.

## Build

```bash
docker build -t apn-retail .
```

## Run with an authorised local media mount

```bash
docker run --rm -p 8766:8766 \
  -e APN_TOKEN="replace-with-a-random-token" \
  -v "/absolute/authorised/apn-data:/data" \
  apn-retail
```

The mounted `/data` directory should contain `surveillance/` and will retain `runtime.sqlite3`.

## Pre-deployment ingestion

The controlled validation build performs perception locally before serving results. For a hosted demonstration, run media synchronization and perception as a deployment job against the persistent disk before starting the API. For a live store, replace file-based ingestion with the synchronized RTSP/NVR adapter and keep the downstream observation contract unchanged.

## Security checklist

- Replace the default token.
- Put the service behind HTTPS and real user authentication.
- Restrict raw-video access by role.
- Configure evidence retention and deletion.
- Keep the persistent disk encrypted.
- Do not expose the development API directly to the public internet.
- Validate camera consent, signage and applicable privacy requirements before deployment.

## Health verification

After deployment:

```bash
curl https://your-host.example/api/health
```

The response must report `status: ok`. Then verify the manager workspace, technical workspace, media catalogue, one camera stream, one evidence thumbnail, one manager question, one operational action and one generated report.

