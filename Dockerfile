FROM node:22-bookworm-slim AS web
WORKDIR /src/web
COPY web/package*.json ./
RUN --mount=type=secret,id=network_ca \
    if [ -f /run/secrets/network_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/network_ca; fi; \
    npm ci
COPY web/ ./
RUN npm run build && mkdir -p dist/assets/licenses \
    && cp node_modules/@fontsource-variable/plus-jakarta-sans/LICENSE dist/assets/licenses/plus-jakarta-sans.txt \
    && cp node_modules/@fontsource/instrument-serif/LICENSE dist/assets/licenses/instrument-serif.txt \
    && cp node_modules/@fontsource/space-mono/LICENSE dist/assets/licenses/space-mono.txt

FROM python:3.12-slim-bookworm
WORKDIR /app
COPY infra/make_sample.py /tmp/make_sample.py
RUN apt-get update \
    && apt-get install -y --no-install-recommends espeak-ng ffmpeg \
    && mkdir -p assets \
    && python /tmp/make_sample.py \
    && rm /tmp/make_sample.py \
    && apt-get purge -y ffmpeg \
    && apt-get autoremove -y \
    && rm -rf /var/lib/apt/lists/*
COPY requirements.txt ./
RUN --mount=type=secret,id=network_ca \
    if [ -f /run/secrets/network_ca ]; then export PIP_CERT=/run/secrets/network_ca; fi; \
    pip install --no-cache-dir -r requirements.txt
RUN mkdir -p /voice/models /voice/profiles && chown -R 65534:65534 /voice
COPY --chown=65534:65534 voice/ ./voice/
COPY --chown=65534:65534 api/ ./api/
COPY --from=web --chown=65534:65534 /src/web/dist ./web/dist
ENV PYTHONDONTWRITEBYTECODE=1
USER 65534
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--workers", "1", "--no-access-log", "--ws-max-size", "8192", "--ws-max-queue", "16"]
