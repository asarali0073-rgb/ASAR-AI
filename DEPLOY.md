# Deploy ASAR-AI v2.0.0 on Vercel

This repository is prepared for two Vercel projects connected to the same GitHub repository (`main`):

- **Web frontend:** repository root (`.`), Expo static web export to `dist/` (configured by root `vercel.json`).
- **API backend:** `backend/`, FastAPI Python Function (configured by `backend/vercel.json` and `backend/.python-version`).

Vercel Hobby is free for personal, non-commercial use and has usage limits. Model provider usage is separate and has its own quotas and possible charges.

## Before pushing to a public GitHub repository

The root `.gitignore` excludes `.env`, `backend/.env`, local virtual environments, and build output. Keep the real provider key and `ASAR_API_TOKEN` out of GitHub. Only the placeholder `backend/.env.example` belongs in the repository.

Check that `backend/.env` is not staged or tracked before pushing. If a real key was ever committed, rotate it in its provider dashboard; deleting it in a later commit does not make the old key private again.

## 1. Deploy the backend first

In Vercel, import the GitHub repository and create a project with:

- **Root Directory:** `backend`
- **Runtime:** let Vercel detect FastAPI/Python from `main.py` and `requirements.txt`
- `backend/vercel.json` sets the function duration limit to 60 seconds and `backend/.python-version` selects Python 3.13.

Add these Environment Variables to the backend project for Production (and Preview too if you test preview deployments):

| Name | Value |
| --- | --- |
| `ASAR_API_TOKEN` | A long random app-access token |
| `GEMINI_API_KEY` | Gemini key from Google AI Studio (or the key for your chosen provider) |
| `ASAR_LLM_PROVIDER` | `gemini`, `openai`, or `anthropic` (optional; first provider with a key is used) |
| `ASAR_MODEL` | Optional; leave empty for the provider default |
| `ASAR_RATE_PER_MINUTE` | Optional; model calls allowed per minute (default 20) |
| `ASAR_WEB_ORIGINS` | The exact Vercel frontend origin, e.g. `https://asar-ai-gold.vercel.app` (add after step 2) |

Keep `ASAR_API_TOKEN` and provider keys only in the backend project's Environment Variables. Never put them in the frontend project, `.env.example`, `app.json`, or the Android app bundle.

`backend/.env` is only read by the local `npm run dev` launcher; Vercel uses the project Environment Variables above.

After the first backend deploy, verify the connection:

```bash
curl -H "Authorization: Bearer <ASAR_API_TOKEN>" https://<backend-project>.vercel.app/health
```

It should return `{"provider":"...","model":"...","configured":true}`. A missing or wrong token returns 401/403. `/health` makes no model call.

## 2. Deploy the frontend

Create a second Vercel project from the same GitHub repository with:

- **Root Directory:** repository root (`.`)
- **Framework Preset:** Other
- **Build Command:** `npx expo export -p web` (configured in root `vercel.json`)
- **Output Directory:** `dist` (configured in root `vercel.json`)

Set this frontend Environment Variable for Production and Preview:

| Name | Value |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | `https://<backend-project>.vercel.app` |

Use the backend base URL only; the app adds `/chat` and `/health` itself. This URL is public configuration, not a secret. The root `.env.example` shows the expected variable name.

After Vercel assigns the frontend domain, add that exact origin (including `https://`) as `ASAR_WEB_ORIGINS` in the backend project's Environment Variables and redeploy the backend. Localhost origins are already allowed for local development.

In the web app, open **More**, paste the backend URL and the same `ASAR_API_TOKEN`, then press **Save and check**. The token is stored in browser storage on web and in secure storage on Android.

## 3. Connect the Android app

The Android APK is a separate build from the Vercel web deployment. `eas.json` defines a `preview` profile that builds an APK with `EXPO_PUBLIC_API_URL` prefilled to the deployed backend (`https://backend-iota-jade-13.vercel.app`). If the backend domain changes, update that value in `eas.json`.

Build with EAS (after `npx eas-cli login` and linking the project):

```bash
npx eas-cli build -p android --profile preview
```

The access token must still be entered once in **More → Assistant connection**; it is saved securely on that phone. Do not compile the shared backend token into the APK.

## 4. Verify the complete connection

1. Backend `/health` with the bearer token returns `configured: true`.
2. The frontend loads from its Vercel domain and the More tab reports "Connected".
3. A wrong app token returns 401/403; the correct token receives a reply from `/chat`.
4. Install the APK on Android, enter its URL/token once, and test chat plus a reminder notification.
5. In More, "See what is sent" shows the bounded snapshot; sharing is off by default.

## Vercel limits and app access

- The backend runs as a serverless FastAPI Function, not an always-on server. The function has a 60-second cap in `backend/vercel.json`; keep model responses within that limit.
- `/chat` requests are capped at 256 KB and rate-limited per minute (`ASAR_RATE_PER_MINUTE`); the limiter is in-memory per function instance.
- Vercel Hobby usage limits apply. Provider API limits or charges are separate from Vercel hosting.
- This app currently uses a shared app-access token. That is suitable for personal/private use; a public multi-user app should add individual accounts and per-user authorization.
