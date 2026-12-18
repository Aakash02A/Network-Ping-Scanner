# Frontend README

This directory contains the completed React + TypeScript frontend UI built with Vite. The milestone reports 11 completed pages; source contains 12 page components/routes, and project notes do not identify the page outside the 11-page completion count. The UI uses seeded mock data and simulated interactions; there is no backend API client, and the scanner page does not perform actual network scans. Selected sample records and preferences persist in browser `localStorage`, which is UI state rather than backend scan-history storage.

## Current local development phase

The current frontend development workflow requires a compatible Node.js/npm installation. From this directory, `npm install` and `npm run dev` start the Vite development server. This runs the frontend only; it does not run a scanner or Python backend. This developer setup is not the intended normal-user installation workflow.

## Planned end-user workflow

The agreed direction is Docker Compose with a frontend container and Python scanner/backend container, delivered as prebuilt GHCR images. Users will need Docker already installed and running. Planned host scripts check Docker, pull the images, and start/stop/update Compose; they do not install Docker. No Dockerfile, Compose file, GHCR workflow, or BAT/shell scripts currently exist.

Vercel may host an optional frontend demonstration. A hosted browser cannot perform unrestricted scans of visitors' private LANs and must not be described as equivalent to the local Docker application.

## Integration status

The new Python/FastAPI Milestone 1 backend source is in `../backend/`; it provides health and bounded IPv4 ICMP scan create/status/results/cancel APIs with in-memory storage. This frontend has no API client and remains sample-data driven; it is not integrated with that backend. No durable scan history exists. MongoDB is not required; a local SQLite store remains a later option if cross-restart history is required.
