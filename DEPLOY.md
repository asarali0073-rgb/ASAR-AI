# Deploy ASAR-AI on Vercel

This repository is prepared for two Vercel projects connected to one GitHub repository:

- **Web frontend:** repository root (`.`), Expo static web export to `dist/`.
- **API backend:** `backend/`, FastAPI Python Function.

Vercel Hobby is free for personal, non-commercial use and has usage limits. Gemini API usage is separate and has its own model availability, quotas, and possible charges.

## Before pushing to a public GitHub repository

The root `.gitignore` excludes `.env`, `backend/.env`, local virtual environments, and build output. Keep the real Gemini key and `ASAR_API_TOKEN` out of GitHub. Only the placeholder `backend/.env.example` belongs in the repository.

Check that `backend/.env` is not staged or tracked before pushing. If a real key was ever committed, rotate it in its provider dashboard; deleting it in a later commit does not make the old key private again.

## 1. Deploy the backend first

In Vercel, import the GitHub repository and create a project with:

- **Root Directory:** `backend`
- **Runtime:** let Vercel detect FastAPI/Python from `main.py` and `requirements.txt`
- The project contains `backend/vercel.json` to set the function duration and `.python-version` to use Python 3.13.

Add these Environment Variables to the backend project for Production (and Preview too if you test preview deployments):

| Name | Value |
| --- | --- |
| `ASAR_API_TOKEN` | A long random app-access token |
| `GEMINI_API_KEY` | Gemini key from Google AI Studio |
| `ASAR_LLM_PROVIDER` | `gemini` |
| `ASAR_MODEL` | `gemini-3.1-flash-lite` |
| `ASAR_WEB_ORIGINS` | The exact Vercel frontend origin; add after step 2 |

Keep `ASAR_API_TOKEN` and `GEMINI_API_KEY` only in the backend project's Environment Variables. Never put them in the frontend project, `.env.example`, `app.json`, or the Android app bundle.

After the first backend deploy, open `https://<backend-project>.vercel.app/health` and confirm it returns `{"status":"ok"}`. Open `/provider` and confirm it reports Gemini. `/chat` requires an `Authorization: Bearer <ASAR_API_TOKEN>` header.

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

Use the backend base URL only; the app adds `/chat`, `/provider`, or `/health` itself. This URL is public configuration, not a secret. The root `.env.example` shows the expected variable name and format.

After Vercel assigns the frontend domain, add that exact origin (including `https://`) as `ASAR_WEB_ORIGINS` in the backend project's Environment Variables and redeploy the backend. This is needed for browser-based frontend requests.

## 3. Connect the Android app

The Android APK is a separate build from the Vercel web deployment. Build the APK after the backend URL is final, with `EXPO_PUBLIC_API_URL` set in the EAS build environment so the URL is prefilled. The access token must still be entered once in **More → Online assistant**; it is saved securely on that phone. Do not compile the shared backend token into the APK.

The current screenshot shows `http://127.0.0.1:8000`; after installation, that address points to the phone itself. Replace it with the deployed Vercel backend URL. A token saved in the browser does not automatically transfer to an installed phone app.

## 4. Verify the complete connection

1. Backend `/health` returns `{"status":"ok"}`.
2. Backend `/provider` returns `Gemini`.
3. The frontend loads from its Vercel domain and can send a chat request.
4. A wrong app token returns `401`; the correct token receives a Gemini reply.
5. Install the APK on Android, enter its URL/token once if needed, and test chat plus a reminder notification.

## Vercel limits and app access

- The backend runs as a serverless FastAPI Function, not an always-on server. The function has a 60-second cap in `backend/vercel.json`; test slow model responses against the mobile app's 45-second request timeout.
- Vercel Hobby usage limits apply. Google Gemini API limits or charges are separate from Vercel hosting.
- This app currently uses a shared app-access token. That is suitable for personal/private use; a public multi-user app should add individual accounts and per-user authorization.
