# db_project

A React web app for import and export trade with sample data, and a matcher server the app does not call yet.

## Overview

A single-page React app in `frontend/`, built with Vite. Users sign in with any email and password, then track and order expected imports and offer products for export. All data is generated sample data, kept in memory until logout.

`matcher_api/` is an Express server that matches import orders with export offers. The app does not call it yet, and there is no database yet.

## Features

- Home, sign-in and sign-up pages. Sign-up only shows a "not connected" notice.
- A personal area, reachable only by signing in, with two modes: Export and Import.
- **Import → Expected Import:** recommended, ordered and received amounts per product, with progress bars, demand and yearly-trend filters, sorting, and setting the amount ordered on a ruler or by typing it.
- **Import → Pending Orders:** orders waiting for the seller; view details or cancel.
- **Import → Purchases:** approved orders; view details or add their products to the cart again.
- **Cart:** a window at the bottom right of the Import pages, filled from Purchases. "Order" creates one pending order per seller.
- **Export → Orders:** orders from buyers; approve or unapprove (delete) each one.
- **Export → Export Availability:** available, offered and ordered amounts per product, with progress bars, filters, sorting, and setting the amount offered on a ruler or by typing it.
- A profile page and log out.
- Light and dark mode, following the system setting.
- The web app sends nothing over the network and saves nothing in the browser.
- **Matcher server:** pairs import orders with export offers of the same product into deals that both sides approve; see [matcher_api/README.md](matcher_api/README.md).

## Tech stack

| Component | Technology | Version |
| --- | --- | --- |
| Language | JavaScript (JSX) | ES modules |
| UI library | React and React DOM | 19.3.1 |
| Routing | React Router | 8.5.1 |
| Build tool | Vite with `@vitejs/plugin-react` | 8.3.8 (plugin 6.3.0) |
| Styling | CSS Modules and CSS custom properties | Built into Vite |
| Tests | Vitest, React Testing Library, jsdom | 5.1.0, 16.3.3, 29.1.1 |
| Linting | ESLint | 10.14.0 (web app), 10.17.0 (matcher) |
| Server framework | Express | 5.3.0 |
| Server tests | Node.js test runner | Built into Node.js |
| Containers | Node.js build and nginx server (web app), Node.js (matcher) | `node:24-alpine`, `nginx:1.30-alpine` |

## Prerequisites

| Tool | Version | Purpose |
| --- | --- | --- |
| Node.js | 22.22+, 24.x or 26+ (tested with 24.11.1) | Dev servers, build, tests, lint |
| npm | Comes with Node.js | Installs dependencies, runs scripts |
| Docker | Tested with 28.5.1 | Runs the app and the matcher without Node.js |

## Installation

1. Get the project files. TODO: verify (no git repository yet, so no clone URL).

2. Go to the frontend folder. The web app's npm commands run from there.

   ```bash
   cd frontend
   ```

3. Install the dependencies. Run it once, and again when `package.json` changes. Not needed for Docker.

   ```bash
   npm install
   ```

4. Go to the matcher folder. The matcher's npm commands run from there.

   ```bash
   cd ../matcher_api
   ```

5. Install the matcher's dependencies. Run it once, and again when its `package.json` changes. Not needed for Docker.

   ```bash
   npm install
   ```

## Configuration

The web app reads no environment variables. The matcher reads these; set them in the shell that starts it.

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `DEAL_APPROVAL_TIMEOUT_SECONDS` | No | `86400` | How long both sides have to approve a proposed deal before it expires |
| `EXPIRY_CHECK_INTERVAL_SECONDS` | No | `60` | How often the matcher expires overdue deals |
| `PORT` | No | `3000` | Port the matcher listens on |

Configuration files:

- `compose.yaml`: the `frontend` service on port 8080 and the `matcher_api` service on port 3000.
- `frontend/vite.config.js`: Vite and Vitest settings.
- `frontend/eslint.config.js`: lint rules.
- `frontend/nginx.conf`: how nginx serves the app in Docker.
- `matcher_api/eslint.config.js`: lint rules of the matcher.

## Running

### Development

In `frontend/`, start the dev server at `http://localhost:5173`. It reloads on every save; Ctrl+C stops it.

```bash
npm run dev
```

In `matcher_api/`, start the matcher at `http://localhost:3000`. It restarts on every save; Ctrl+C stops it.

```bash
npm run dev
```

### Production

Build the app into `frontend/dist/`. Run it after code changes.

```bash
npm run build
```

Serve that build at `http://localhost:4173` to check it. Ctrl+C stops it.

```bash
npm run preview
```

In `matcher_api/`, start the matcher without reload at `http://localhost:3000`. Ctrl+C stops it.

```bash
npm start
```

### Docker

From the project folder, build and start the app at `http://localhost:8080` and the matcher at `http://localhost:3000`. Run it again after code changes; Ctrl+C stops it.

```bash
docker compose up --build
```

Remove the containers when you are done.

```bash
docker compose down
```

## Testing

Tests sit next to the code they cover (`*.test.js`, `*.test.jsx`). Vitest runs the web app's tests and the Node.js test runner runs the matcher's. Each folder, `frontend/` and `matcher_api/`, has these three commands.

Run all tests once. Run it before you share a change.

```bash
npm test
```

Check the code with ESLint. Run it before you share a change.

```bash
npm run lint
```

Rerun the tests on every save while you work. Ctrl+C stops it.

```bash
npm run test:watch
```

## Project structure

```text
db_project/
├── frontend/              React app
│   ├── src/
│   │   ├── auth/          Sign-in session and route guard
│   │   ├── components/    Shared UI components
│   │   ├── features/      Cart, catalog, expected imports, export availability, orders, trade lists, shop, sellers and users
│   │   ├── hooks/         Custom React hooks
│   │   ├── layouts/       Page layouts and top bars
│   │   ├── pages/         One folder per page
│   │   ├── routes/        URL paths
│   │   ├── styles/        Global styles and design tokens
│   │   ├── utils/         Formatting and helper functions
│   │   ├── App.jsx        Route table
│   │   └── main.jsx       Entry point
│   ├── Dockerfile         Builds the app and serves it with nginx
│   ├── nginx.conf         nginx settings
│   └── package.json       Dependencies and npm scripts
├── matcher_api/           Matcher server
│   ├── src/
│   │   ├── middleware/    Error responses
│   │   ├── models/        Orders, offers and deals
│   │   ├── repositories/  In-memory storage
│   │   ├── routes/        HTTP routes
│   │   ├── schemas/       Request validation
│   │   ├── services/      Matching rules and use cases
│   │   ├── app.js         Builds the Express app
│   │   ├── config.js      Settings from environment variables
│   │   └── index.js       Entry point
│   ├── Dockerfile         Runs the server on Node.js
│   ├── README.md          API guide
│   └── package.json       Dependencies and npm scripts
├── compose.yaml           Docker Compose file
└── README.md              This file
```

## APIs

| API | Description | Base URL | Documentation |
| --- | --- | --- | --- |
| `matcher_api` | Matches import orders with export offers of the same product and proposes deals that both sides must approve. | `http://localhost:3000` | [matcher_api/README.md](matcher_api/README.md) |

## Contributing

- Follow the workspace's code-conventions skill: a short JSDoc block on every file and function, no line comments.
- In `frontend/`, each component and page has its own folder with its `.jsx` file, CSS Module and tests.
- In `frontend/`, import from `src/` with the `@/` alias, and take URLs from `src/routes/paths.js`.
- Modes and their sidebar options are listed in `frontend/src/layouts/PersonalAreaLayout/modes.js`.
- Sample data lives in `frontend/src/features/`, ready to be replaced by a server.
- In `matcher_api/`, routes parse requests, services hold the rules and the repository holds the data.

Before you share a change, run the tests and the linter, then these two checks from the project folder.

Check the code conventions.

```bash
python ../.claude/skills/code-conventions/scripts/check_conventions.py frontend/src matcher_api/src
```

Check this README.

```bash
python ../.claude/skills/project-docs/scripts/check_docs.py .
```

## License

Not applicable.
