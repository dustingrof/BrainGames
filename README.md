# Island Puzzle Trainer

Mobile-first web trainer with three puzzle games:

- Sliding Tile
- Tangram
- Word Scramble

The app includes username-only auth, daily goals, streak tracking, a training section, and puzzle completion tracking.

## Tech stack

- Frontend: React + TypeScript + Vite
- Backend: Node + Express + SQLite (`better-sqlite3`)

## Local development

### 1) Install dependencies

```bash
cd frontend && npm install
cd ../backend && npm install
```

### 2) Configure env files

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### 3) Run the backend

```bash
cd backend
npm run dev
```

### 4) Run the frontend

```bash
cd frontend
npm run dev
```

Frontend defaults to `http://localhost:5173` and backend defaults to `http://localhost:4000`.

### Run both with PM2 (optional)

You can run backend and frontend together with [PM2](https://pm2.keymetrics.io/) (same process manager used on Cloudways):

```bash
# From repo root, after installing deps in backend/ and frontend/
npm install -g pm2    # or use npx pm2
pm2 start ecosystem.config.cjs
```

Then open **http://localhost:5173**. Useful commands:

- `pm2 logs` – stream both logs
- `pm2 stop all` – stop backend and frontend
- `pm2 restart all` – restart both

On Cloudways you’d typically run only the backend with PM2 and serve the frontend as static files (no PM2 for the frontend there).

## API overview

- `POST /auth` - create/get user by username and create session cookie
- `POST /logout` - clear active session
- `GET /me` - current user + streak info
- `GET /daily-goal` - today goal for signed-in user
- `POST /daily-goal` - set today goal (`targetCount`)
- `POST /puzzle-complete` - report puzzle completion and update progress/streak

## Cloudways deployment guide

### Backend (Node app with PM2)

1. Provision Node app on Cloudways and connect your Git repository.
2. Set app root to `backend`.
3. Set startup command:
   - `npm install && npm run start`
4. Configure environment variables:
   - `PORT=4000`
   - `CLIENT_ORIGIN=https://your-frontend-domain`
   - `DB_PATH=/home/master/applications/<app-id>/public_html/data/survivor-trainer.sqlite`
5. Ensure `data/` exists and is writable by the app user.
6. Set Nginx reverse proxy to the Node app port.

### Frontend (static build)

1. Build in `frontend`:
   - `npm install && npm run build`
2. Deploy `frontend/dist` to your web root or `/app` subpath.
3. Set frontend env:
   - `VITE_API_BASE_URL=https://your-api-domain`
4. Reload Nginx and verify requests include cookies (`credentials: include`).

### Smoke test checklist (mobile)

- Login with a new username.
- Confirm daily prompt appears first time each day.
- Set goal and verify Home progress.
- Complete each puzzle once and confirm daily progress increments.
- Complete daily target and verify streak increments once.
- Open tips modal on each puzzle and verify “See full training” link.
