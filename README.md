# ASAR-AI v2.0.0

Live web app: https://asar-ai-gold.vercel.app

**One-time setup:** `npm install`, then `py -3.13 -m pip install -r backend\requirements.txt`. Copy `backend/.env.example` to `backend/.env`; set `ASAR_LLM_PROVIDER` to `openai`, `gemini`, or `anthropic`, fill that provider's API key, and set a private `ASAR_API_TOKEN`. `ASAR_MODEL` is optional.
**Run web and backend together:** from the project root, run `npm run dev`. Open the web address printed by Expo. In the app's **More** tab, paste the same API token you put in `backend/.env` and press **Save and check**.
**Phone on the same Wi-Fi:** set `ASAR_HOST=0.0.0.0` in `backend/.env`, then enter `http://<computer's IP>:8000` in More.
**Web only:** `npm run web`. **Static web build:** `npm run web:build` (outputs to `dist/`).
Run the tests with `python -m pytest` (they use a mock model, no API key needed).

The web app keeps its data and settings in this browser's local storage. Browser reminders are not supported; use the mobile app for scheduled reminders. Web data is separate from the data stored on a phone.

**Agent flow (LangGraph):** app sends the message plus a small snapshot (classes, pending tasks, memory) ->
`agent` (the configured model) <-> `tools` (read the snapshot, queue proposals), max 4 steps -> `finish` (drop invalid/past proposals)
-> the app validates each proposal and shows Confirm / Dismiss cards. Nothing is saved without your confirmation.
You can turn sharing off, or see exactly what is sent, in the More tab.

Offline chat commands: `add task <title> [high|medium|low]`, `save note <text>`, `add class HCI mon 10:00-11:00`,
`remind me in 10 minutes to <thing>`, `remember <fact>`, `next class`, `today's classes`, `pending tasks`.
Everything else goes to the agent, with up to 12 earlier assistant turns. Offline commands and their answers are never sent.

**Logo:** `assets/logo.svg` is the source; the PNG icons in `assets/` are exported from it.

**Deployment:** Vercel (web frontend + FastAPI backend) and EAS Android builds are described in `DEPLOY.md`. v2.0.0 combines the redesigned app with the Vercel/EAS deployment configuration from `main`.
