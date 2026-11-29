# Rounds

A free, offline-capable review app for nursing students. Upload your modules, answer AI-generated situational questions, quiz yourself by voice, and track your weak topics. See [PLAN.md](PLAN.md) for the roadmap.

All data stays on your own device. AI features use your own free Google Gemini key.

## Run it locally

```bash
npm install
npm run dev
```

Then open the link it prints (usually http://localhost:5173).

## Deploy (GitHub Pages)

1. Push this project to a GitHub repository (branch `main`).
2. In the repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` builds and publishes the app automatically to `https://<username>.github.io/<repo>/`.
