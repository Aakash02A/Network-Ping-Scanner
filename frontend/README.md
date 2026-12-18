# Frontend README

This directory contains the React + TypeScript frontend UI built with Vite. The milestone reports 11 completed pages; source contains 12 page components/routes, and project notes do not identify the page outside the 11-page completion count. The Scanner page connects to the local FastAPI API and shows real scan status/results. Other pages remain sample-driven. Selected sample records and preferences persist in browser `localStorage`, which is UI state rather than backend scan-history storage.

## Current local development phase

The current frontend development workflow requires a compatible Node.js/npm installation. From this directory, `npm install` and `npm run dev` start Vite on port 3000. Start the backend separately using `../backend/README.md`. The browser API base URL defaults to `http://127.0.0.1:8000`; set `VITE_API_BASE_URL` in `.env.local` to change it and restart Vite. This developer setup is not the intended normal-user installation workflow.

## Planned end-user workflow

The agreed direction is Docker Compose with a frontend container and Python scanner/backend container, delivered as prebuilt GHCR images. Users will need Docker already installed and running. Planned host scripts check Docker, pull the images, and start/stop/update Compose; they do not install Docker. No Dockerfile, Compose file, GHCR workflow, or BAT/shell scripts currently exist.

Vercel may host an optional frontend demonstration. A hosted browser cannot perform unrestricted scans of visitors' private LANs and must not be described as equivalent to the local Docker application.

## Integration status

The Python/FastAPI backend source is in `../backend/`; it provides health and bounded IPv4 ICMP scan create/status/results/cancel APIs with in-memory storage. Scanner progress polls backend counts every 1.5 seconds; cancellation is confirmed from the API response. `no_response` means no ICMP reply was received, not that the host is definitively offline. No durable scan history exists. MongoDB is not required; a local SQLite store remains a later option if cross-restart history is required. The backend CORS allowlist and local startup steps are documented in `../backend/README.md`.
