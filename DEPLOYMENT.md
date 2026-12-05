# CareerTrack AI — Deployment & Operations Guide

## 1. Architecture Overview
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, `@dnd-kit/core`
- **Backend**: Node.js 22, Express, TypeScript, Zod, JWT, bcryptjs, Multer, Helmet
- **Database**: PostgreSQL 17 with Prisma ORM (14 normalized models, user-scoped ownership)
- **Optional AI**: Google Gemini API (configured solely via backend `GEMINI_API_KEY`)

---

## 2. Local Development Setup

### Prerequisites
- Node.js 20+ (tested on v22.12.0)
- PostgreSQL 16+ (or Docker)

### Steps
1. Copy `.env.example` values into `backend/.env` and `frontend/.env`.
2. Create PostgreSQL database:
   ```sql
   CREATE DATABASE careertrack_ai;
   ```
3. Install dependencies & run Prisma migrations:
   ```bash
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   npm --prefix backend run prisma:generate
   npm --prefix backend run prisma:migrate
   ```
4. Start both servers in dev mode:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000/api/health`

---

## 3. Docker Compose Deployment

Run the entire stack (PostgreSQL + Backend + Nginx Frontend) with one command:

```bash
JWT_SECRET="your-long-random-secret-key-at-least-32-chars" docker compose up -d --build
```

- App URL: `http://localhost:3000`
- Backend API: `http://localhost:5000/api/health`
- Migrations execute automatically on backend startup via `npx prisma migrate deploy`.

---

## 4. Cloud Deployment (Vercel + Render/Railway + Neon/Supabase)

### Step A: Managed PostgreSQL (Neon or Supabase)
1. Create a new PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com).
2. Copy the connection string as `DATABASE_URL` (include `?sslmode=require` if required by provider).

### Step B: Backend on Render or Railway
1. Connect your GitHub repository and set the root directory to `backend/`.
2. **Build Command**:
   ```bash
   npm ci && npx prisma generate && npm run build
   ```
3. **Start Command**:
   ```bash
   npx prisma migrate deploy && npm start
   ```
4. Configure Environment Variables:
   - `NODE_ENV=production`
   - `PORT=5000`
   - `DATABASE_URL=<your-neon-or-supabase-url>`
   - `JWT_SECRET=<cryptographically-random-64-char-secret>`
   - `JWT_EXPIRES_IN=7d`
   - `CORS_ORIGIN=https://your-vercel-app.vercel.app`
   - `UPLOAD_DIR=./uploads` (attach a persistent disk in Render/Railway for uploaded files)
   - `GEMINI_API_KEY=<optional-gemini-api-key>`

### Step C: Frontend on Vercel
1. Import the repository in Vercel with Root Directory set to `frontend/`.
2. **Build Command**: `npm run build`
3. **Output Directory**: `dist`
4. Configure Environment Variable:
   - `VITE_API_URL=https://your-backend-service.onrender.com/api`
5. Add a `frontend/vercel.json` rewrite if needed for client-side React Router routes:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```

---

## 5. Production Verification Checklist
- `npm --prefix backend run build` succeeds with zero TypeScript errors.
- `npm --prefix frontend run build` succeeds with zero Vite/TypeScript errors.
- `npm --prefix backend test` executes API, auth, DB, upload, analytics, and isolation tests.
- `npm --prefix frontend test` executes component & routing tests.

---

## 6. Gmail OAuth 2.0 & Automatic Application Detection Setup

To connect a real Gmail inbox:

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Enable **Gmail API** (`gmail.googleapis.com`).
3. Configure **OAuth consent screen**:
   - Add scope `https://www.googleapis.com/auth/gmail.readonly` (read-only; CareerTrack AI never sends, modifies, or deletes emails).
   - Add your Gmail address under **Test users** while the app is in Testing mode.
4. Create **OAuth 2.0 Client ID** (Application type: **Web application**):
   - Authorized JavaScript origin: `http://localhost:5173` (or your deployed frontend URL)
   - Authorized redirect URI: `http://localhost:5000/api/gmail/oauth/callback` (or your deployed `https://<backend-domain>/api/gmail/oauth/callback`)
5. Set the generated credentials in `backend/.env`:
   ```env
   GOOGLE_CLIENT_ID="your-client-id.apps.googleusercontent.com"
   GOOGLE_CLIENT_SECRET="your-client-secret"
   GOOGLE_REDIRECT_URI="http://localhost:5000/api/gmail/oauth/callback"
   FRONTEND_URL="http://localhost:5173"
   GMAIL_TOKEN_ENCRYPTION_KEY="a-long-random-secret-for-aes-256-gcm"
   ```
6. *(Optional Real-Time Push)* Enable **Cloud Pub/Sub API**, create a topic, grant `serviceAccount:gmail-api-push@system.gserviceaccount.com` the **Pub/Sub Publisher** role, point a push subscription at `https://<backend-domain>/api/gmail/webhook`, and set `GMAIL_PUBSUB_TOPIC` in `backend/.env`. Without Pub/Sub, CareerTrack AI uses incremental Gmail History API polling + scheduled background fallback sync.
