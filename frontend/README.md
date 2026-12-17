# Frontend README

This directory contains the exported React + TypeScript frontend built with Vite. It includes the NOC page views and shared UI components. The current implementation uses mock/sample data and simulated interactions; it does not yet call a backend API.

## Current setup

Prerequisite: Node.js/npm compatible with the checked-in package manifest. Run `npm install` and `npm run dev` from this directory for the Vite UI. This starts the frontend only; it does not start scanning or a backend. Backend setup will be documented when the Python/FastAPI service and MongoDB runtime are implemented.

## Planned integration

The backend is Python + FastAPI on the user's computer with MongoDB persistence. Vercel hosting is planned for static frontend files only. Browser access from a hosted HTTPS page to localhost is not guaranteed across browsers. See root `README.md`, `docs/ARCHITECTURE_PROPOSAL.md`, and [the API mapping](../docs/backend/FRONTEND_API_MAPPING.md).

