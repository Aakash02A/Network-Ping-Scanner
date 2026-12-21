FROM python:3.13-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    NETWORK_SCANNER_DATABASE_PATH=/data/scanner.sqlite3

WORKDIR /app

RUN apt-get update \
    && apt-get install --no-install-recommends -y ca-certificates iputils-ping \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./requirements.txt
RUN python -m pip install --no-cache-dir -r requirements.txt

RUN groupadd --system --gid 10001 nps \
    && useradd --system --uid 10001 --gid 10001 --no-create-home --home-dir /nonexistent nps \
    && install -d --owner=nps --group=nps --mode=0750 /data

COPY --chown=nps:nps app ./app

USER 10001:10001

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2).read()"]

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
