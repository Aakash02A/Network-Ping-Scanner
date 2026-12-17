# Network Ping Scanner

Network Ping Scanner is a local network discovery and monitoring application. A React and TypeScript frontend, built with Vite and styled with Tailwind CSS, is hosted on Vercel. A Python FastAPI backend runs on the user's computer and performs network scans and stores application data in a local SQLite database.

The hosted frontend is only the user interface. **Scanning requires the local backend to be installed and running on the computer that can access the target network.** Vercel does not run scans or host the Python backend.

## Planned capabilities

- Scan explicitly authorized single IPv4 addresses, IPv4 ranges, and CIDR subnets using ICMP.
- Show scan progress, response status, measured latency, and errors.
- Keep discovered device information, scan history, monitoring records, and relevant settings locally.
- Present dashboard, device, network, history, availability, alert, analytics, and report views as those features are implemented.

These are product requirements, not a claim that the features already exist. The repository is under development; see the [roadmap](docs/REBUILD_ROADMAP.md).

## Technology decisions

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend API | Python, FastAPI, Pydantic |
| Scanning | Python asyncio with bounded concurrency |
| Local persistence | SQLite |
| Charts | Recharts |
| Frontend hosting | Vercel |

## Architecture

```text
Browser
  | HTTPS (hosted UI)
  v
Vercel: React frontend
  | user-approved requests to loopback
  v
Local FastAPI backend on the user's computer
  |-- asyncio scanner --> OS ICMP ping --> authorized local/reachable targets
  `-- SQLite database on the user's computer
```

The scanner belongs to the backend and is independent of React and SQLite. SQLite stores local data; there is no cloud database or hosted scanning backend. See [architecture](docs/ARCHITECTURE_PROPOSAL.md) for browser-to-localhost and security requirements.

## Repository layout

The intended layout is shown below. Directories and files are planned structure and may not exist yet.

```text
Network-Ping-Scanner/
├── frontend/       # React web application
├── backend/        # FastAPI application, services, and scanner
├── database/       # SQLite schema and initialization support
├── docs/           # Project and technical documentation
├── scripts/        # Development and automation scripts
├── deployment/     # Local runtime and frontend deployment configuration
├── README.md
└── AGENTS.md
```

## Prerequisites and development setup

The implementation and package manifests are not yet present in this checkout. When available, development requires a supported Python 3 runtime and Node.js/npm. Exact versions and commands must be recorded alongside the frontend and backend manifests once selected; do not infer that the setup commands below are already runnable.

The intended development workflow is:

1. Install the backend dependencies from `backend/requirements.txt` and start the FastAPI service locally.
2. Install frontend dependencies from `frontend/package.json` and run the Vite development server.
3. Configure the frontend to use the local backend URL and verify the browser origin is explicitly allowed by the backend.
4. Open the frontend in a browser and grant access to localhost if prompted.

The exact commands, ports, and supported operating systems remain to be established during the foundation milestone. A user must run the backend on the same computer as the browser session for scanning to work.

## Vercel deployment and localhost access

Vercel hosts and serves the frontend bundle only. A hosted page that needs scanning must send requests from the browser to a backend the user has started locally. This connection is subject to browser mixed-content rules, Private Network Access behavior, CORS preflights, browser-specific permission prompts, and localhost security policies; HTTPS-to-localhost behavior is not universal or automatic.

The backend must bind to loopback by default, allow only explicitly configured frontend origins, validate `Host` and `Origin` where applicable, reject untrusted cross-origin requests, and apply request/target limits. Browser requests must not carry secrets that grant broad access. State-changing operations should use explicit methods, validate content types and inputs, and defend against cross-site request forgery and DNS-rebinding/host-header attacks. Do not expose the local API to the LAN as a workaround. If a supported browser cannot securely connect from the hosted origin, local frontend hosting or another reviewed connection flow may be needed; this remains an implementation decision.

## Limitations and responsible use

- A scan runs from the machine running the local backend and can discover only targets reachable from that machine under its network and operating-system policies.
- ICMP silence means **no response to that probe**, not proof that a device is offline. A successful ping does not prove that other services are available.
- Ping behavior and latency reporting vary by operating system and may depend on an installed system utility or permissions.
- Monitoring, alerts, analytics, reports, and topology must be based on actual collected data. Do not fabricate metrics or infer unsupported device relationships.
- Scan only networks and devices you own or are explicitly authorized to assess. The backend must validate target sizes and bound concurrency and timeouts.
- Local history stays in the local SQLite database. No cloud database, account system, agent, or synchronization service is part of the initial architecture.

## Documentation

- [Project specification](docs/PROJECT_SPECIFICATION.md)
- [Architecture proposal](docs/ARCHITECTURE_PROPOSAL.md)
- [Technical decisions](docs/TECHNICAL_DECISIONS.md)
- [Rebuild roadmap](docs/REBUILD_ROADMAP.md)
- [Existing repository analysis](docs/EXISTING_REPOSITORY_ANALYSIS.md)

No `docs/UI_UX_SPECIFICATION.md` exists yet. The required NOC-style dashboard direction and page scope are recorded in the project specification until a dedicated UI/UX specification is created.
