# db_project

A React web app for import and export trade between countries, backed by a server and a MySQL database.

## Overview

A single-page React app in `frontend/`, built with Vite. Users sign in as the country they trade for, with that country's password. They then track and order expected imports, offer products for export, and confirm the deals proposed to them.

`server_api/` is an Express server that serves all of the app's data from a MySQL database and matches import orders with export offers. Docker Compose runs the database and loads it from the CSV files in `tables/`.

## Features

- Home and sign-in pages. Sign in with a country, picked from a list that narrows as you type, and its password. Every password box can show or hide its text.
- Passwords are stored as scrypt hashes and checked by the server. Every country's default password is `give us 100 please`.
- Sessions last 5 minutes and renew with every request to the server; when one expires, the app returns to sign-in.
- A cookie notice asks once whether the session may use a cookie. Accept keeps you signed in across reloads; Decline keeps the session in the open page only.
- A personal area with two modes: Export and Import.
- **Import → Expected Import:** recommended (average of the 5 latest years), ordered and received amounts per product, with filters and sorting; the amount ordered can be raised, or lowered down to the amount received.
- **Export → Export Availability:** available (latest year's production), recommended (average of the 5 latest years, at most the available amount), offered and ordered amounts per product; the amount offered can be raised, or lowered down to the ordered amount.
- **Import → Deal Proposals** and **Export → Deal Proposals:** this year's deals the matcher proposed, with filters, sorting, confirming your side, and rejecting a deal until both sides confirm.
- A Profile window in the top bar: the country's round flag and name, and setting a new password. Log out.
- Light and dark mode, following the system setting.
- **Server:** serves the data and matches orders with offers into deals both sides approve; see [server_api/README.md](server_api/README.md).

## Tech stack

| Component | Technology | Version |
| --- | --- | --- |
| Language | JavaScript (JSX) | ES modules |
| UI library | React and React DOM | 19.3.1 |
| Routing | React Router | 8.5.1 |
| Build tool | Vite with `@vitejs/plugin-react` | 8.3.8 (plugin 6.3.0) |
| Styling | CSS Modules and CSS custom properties | Built into Vite |
| Flags | flag-icons (square SVG flags, bundled) | 7.8.0 |
| Tests | Vitest, React Testing Library, jsdom | 5.1.0, 16.3.3, 29.1.1 |
| Linting | ESLint | 10.14.0 (web app), 10.17.0 (server) |
| Server framework | Express | 5.3.0 |
| Database | MySQL, with the mysql2 driver | 8.4 (`mysql:8.4`), mysql2 3.27.0 |
| Server tests | Node.js test runner | Built into Node.js |
| Containers | Node.js build and nginx server (web app), Node.js (server), MySQL (database) | `node:24-alpine`, `nginx:1.30-alpine`, `mysql:8.4` |

## Prerequisites

| Tool | Version | Purpose |
| --- | --- | --- |
| Node.js | 22.22+, 24.x or 26+ (tested with 24.11.1) | Dev servers, build, tests, lint |
| npm | Comes with Node.js | Installs dependencies, runs scripts |
| Docker | Tested with 28.5.1 | Runs the database, and the app and the server without Node.js |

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

4. Go to the server folder. The server's npm commands run from there.

   ```bash
   cd ../server_api
   ```

5. Install the server's dependencies. Run it once, and again when its `package.json` changes. Not needed for Docker.

   ```bash
   npm install
   ```

6. Copy the server's example settings, and set `DB_PASSWORD` and `SESSION_SECRET` to the ones in the project's `.env` (next step). Not needed for Docker.

   ```bash
   cp .env.example .env
   ```

7. Back in the project folder, copy the Docker settings and replace both passwords with your own.

   ```bash
   cp ../.env.example ../.env
   ```

8. Print a random session secret, and put it in `SESSION_SECRET` in both `.env` files.

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

## Configuration

Docker Compose reads these from `.env` in the project folder; see `.env.example`. The server's own variables are in [server_api/README.md](server_api/README.md#environment-variables).

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `DB_HOST_PORT` | No | `3307` | Host port of the MySQL container; 3307 avoids a local MySQL on 3306 |
| `DB_PASSWORD` | Yes | No default | Password of the database user the server signs in as |
| `DB_ROOT_PASSWORD` | Yes | No default | Password of the MySQL root user |
| `DB_USER` | Yes | No default | Database user the server signs in as |
| `SESSION_SECRET` | Yes | No default | Key that signs the session tokens, at least 32 characters |
| `SERVER_API_URL` | No | `http://localhost:3000` | Where the Vite dev and preview servers forward `/api`; set it in the shell that runs them |

Configuration files:

- `compose.yaml`: the `db` service (MySQL, loaded from `tables/` on its first start), `server_api` on port 3000 and `frontend` on port 8080.
- `Setup_queries.txt` and `tables/*.sql`: the database tables. `server_api/migrations/load_tables.sql` loads the CSV files, `tables/country_password.sql` adds each country's password hash, and `tables/rejected_trade_pair.sql` holds the order and offer pairs of rejected deals.
- `server_api/src/database/queries.sql`: every SQL query the server runs, each under its name. The server reads it once at startup. [docs/QUERIES.md](docs/QUERIES.md) explains each query.
- `frontend/vite.config.js`: Vite and Vitest settings, and the `/api` forwarding.
- `frontend/eslint.config.js`: lint rules.
- `frontend/nginx.conf`: how nginx serves the app in Docker and forwards `/api` to the server.
- `server_api/eslint.config.js`: lint rules of the server.

## Running

### Development

In `frontend/`, start the dev server at `http://localhost:5173`. It reloads on every save; Ctrl+C stops it.

```bash
npm run dev
```

From the project folder, start the database in the background. The first start loads the CSV files, which takes about a minute.

```bash
docker compose up -d db
```

If the database was created before `tables/country_password.sql` existed, add the password table once. A new database gets it on its first start.

```bash
docker compose exec -T db sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" DBWorkshop' < tables/country_password.sql
```

Likewise, add the rejected pairs table once to a database created before `tables/rejected_trade_pair.sql` existed.

```bash
docker compose exec -T db sh -c 'mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" DBWorkshop' < tables/rejected_trade_pair.sql
```

In `server_api/`, start the server at `http://localhost:3000`. It restarts on every save; Ctrl+C stops it.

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

In `server_api/`, start the server without reload at `http://localhost:3000`, with the database running. Ctrl+C stops it.

```bash
npm start
```

### Docker

From the project folder, build and start the database, the app at `http://localhost:8080` and the server at `http://localhost:3000`. Run it again after code changes; Ctrl+C stops it.

```bash
docker compose up --build
```

Remove the containers when you are done. The database stays in the `db_data` volume.

```bash
docker compose down
```

Remove the containers and the database, so that the next start loads the CSV files again.

```bash
docker compose down -v
```

## Testing

Tests sit next to the code they cover (`*.test.js`, `*.test.jsx`). Vitest runs the web app's tests against a fake server; the server's tests run on the database inside transactions they roll back, and are skipped without `server_api/.env`. Each folder, `frontend/` and `server_api/`, has these three commands.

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
├── docs/                  Project documentation
│   ├── QUERIES.md         The SQL queries on the tables, and what runs each one
│   ├── SCHEMA.md          The database tables and how they relate
│   └── SERVER_API.md      How the server and its matcher work inside
├── frontend/              React app
│   ├── src/
│   │   ├── api/           Client of server_api
│   │   ├── auth/          Session, restored from the cookie, and route guard
│   │   ├── components/    Shared UI components
│   │   ├── features/      Countries and flags, cookie consent, deal proposals, expected imports, export availability, orders, profile and trade lists
│   │   ├── hooks/         Custom React hooks
│   │   ├── layouts/       Page layouts and top bars
│   │   ├── pages/         One folder per page
│   │   ├── routes/        URL paths
│   │   ├── styles/        Global styles and design tokens
│   │   ├── test/          Test helpers, fake server and fixtures
│   │   ├── utils/         Formatting and helper functions
│   │   ├── App.jsx        Route table
│   │   └── main.jsx       Entry point
│   ├── Dockerfile         Builds the app and serves it with nginx
│   ├── nginx.conf         nginx settings
│   └── package.json       Dependencies and npm scripts
├── server_api/            Server
│   ├── migrations/        Loads the CSV files into the database
│   ├── src/
│   │   ├── database/      Connection pool, the DB service, and queries.sql with every query it runs
│   │   ├── middleware/    Error responses and the session token
│   │   ├── models/        Orders, offers and deals
│   │   ├── routes/        HTTP routes
│   │   ├── schemas/       Request validation
│   │   ├── services/      Matching rules, screen data and session tokens
│   │   ├── testing/       Rolled-back database transactions for the tests
│   │   ├── app.js         Builds the Express app
│   │   ├── config.js      Settings from environment variables
│   │   └── index.js       Entry point
│   ├── Dockerfile         Runs the server on Node.js
│   ├── README.md          API guide
│   └── package.json       Dependencies and npm scripts
├── tables/                CSV data, the new tables' definitions, the password hashes and the rejected pairs table
├── compose.yaml           Docker Compose file
├── Setup_queries.txt      Database schema
└── README.md              This file
```

More documentation in `docs/`: [SCHEMA.md](docs/SCHEMA.md) for the database tables, [SERVER_API.md](docs/SERVER_API.md) for how the server works inside, and [QUERIES.md](docs/QUERIES.md) for the SQL queries on those tables.

## APIs

| API | Description | Base URL | Documentation |
| --- | --- | --- | --- |
| `server_api` | Serves the trade data from MySQL and matches import orders with export offers into deals both sides approve. | `http://localhost:3000` | [server_api/README.md](server_api/README.md) |

## Contributing

- Follow the workspace's code-conventions skill: a short JSDoc block on every file and function, no line comments.
- In `frontend/`, each component and page has its own folder with its `.jsx` file, CSS Module and tests.
- In `frontend/`, import from `src/` with the `@/` alias, and take URLs from `src/routes/paths.js`.
- Modes and their sidebar options are listed in `frontend/src/layouts/PersonalAreaLayout/modes.js`.
- The web app gets all data through `frontend/src/api/serverApi.js`; it holds no data of its own.
- In `server_api/`, routes parse requests, services hold the rules, and only `src/database/dbService.js` runs SQL. A new query goes in `src/database/queries.sql`, under a `-- name:` line, with `?` parameters, and its name goes in `QUERY_NAMES` in `dbService.js`.

Before you share a change, run the tests and the linter, then these two checks from the project folder.

Check the code conventions.

```bash
python ../.claude/skills/code-conventions/scripts/check_conventions.py frontend/src server_api/src
```

Check this README.

```bash
python ../.claude/skills/project-docs/scripts/check_docs.py .
```

## License

Not applicable.
