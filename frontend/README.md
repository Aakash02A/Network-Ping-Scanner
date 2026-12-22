# Frontend

The frontend is a React + TypeScript single-page application built with Vite. It contains 12 routed pages: Dashboard, Network Scanner, Devices, Networks, Logical Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and Settings. Shared Global Search is available from the application layout.

The pages use the existing FastAPI APIs for their supported behavior. Operational device, network, scan, monitoring, availability, alert, analytics, and report data comes from API responses; Settings combines supported browser preferences with backend-created monitoring session defaults. `frontend/src/data/mockData.ts` remains only for legacy/local UI context and is not an operational page fallback. API failures are shown as errors rather than replaced with sample records. See [the page/API mapping](../docs/USER-GUIDE.md) for scope and limitations.

## Local development

Requirements: a compatible Node.js/npm installation and a running backend. From this directory:

```powershell
npm install
npm run dev
```

Vite serves the page on port 3000. The shared client defaults to `http://127.0.0.1:8000`. To set a build-time/development default, copy `.env.example` to `.env.local`, set `VITE_API_BASE_URL`, and restart Vite. The Settings page can also persist a browser-side backend URL override. This value is public browser configuration; do not put secrets in it.

Start and configure the backend using [`backend/README.md`](../backend/README.md). The API's interactive documentation is at <http://127.0.0.1:8000/docs> while it is running.

## Tests and checks

Run all frontend Node tests from this directory:

```powershell
node --test tests/*.test.mjs
npm.cmd run lint
npm.cmd run build
```

The `test:availability` package script runs the Availability-focused test file only. Production Docker uses the multi-stage image and Nginx config in this directory; normal users should follow the root Docker quick start and use prebuilt GHCR images.

## Data and limitations

The frontend does not own monitoring or scan persistence; SQLite data is served by the backend. Reports are generated snapshots and are not saved by a report API. CSV exports prefix formula-like or leading-control user text before applying standard CSV quoting; JSON export behavior is unchanged. The application does not infer hostnames, MAC/vendor identity, device type, or physical topology. A hosted browser demo cannot perform unrestricted probes against a visitor's private LAN and is not equivalent to the local Docker deployment.
