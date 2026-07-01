# 🌀 Wisp — AI Chat Assistant

A full-stack AI chatbot with a custom-designed interface, real-time streaming
responses, persistent conversation history, and a light/dark theme — built
with Node.js, Express, and the Claude API.

> Built as a portfolio project to demonstrate full-stack skills: API
> integration, streaming data, state management, responsive UI design, and
> clean deployable architecture.

## ✨ Features

- **Real AI responses** — powered by Anthropic's Claude API, not a canned demo
- **Streaming replies** — tokens appear live via Server-Sent Events, just like ChatGPT/Claude
- **Conversation history** — multiple chats, saved locally, switch between them anytime
- **Markdown + code rendering** — formatted lists, bold text, and syntax-highlighted code blocks
- **Light & dark mode**
- **Fully responsive** — works on mobile, tablet, and desktop
- **No build step** — plain HTML/CSS/JS on the frontend, so it's easy to read, edit, and deploy
- **Clean, documented backend** — a single well-organized Express server

## 🖼️ Preview

Run it locally (steps below) — you'll see a clean chat interface with a
sidebar for conversation history, a message thread in the middle, and a
composer at the bottom.

## 🛠️ Tech stack

| Layer      | Tech                                   |
|------------|-----------------------------------------|
| Frontend   | HTML, CSS, vanilla JavaScript, marked.js, highlight.js |
| Backend    | Node.js, Express                       |
| AI         | Anthropic Claude API (`@anthropic-ai/sdk`) |
| Streaming  | Server-Sent Events (SSE)               |
| Storage    | Browser `localStorage` (no database needed) |

## 🚀 Getting started

### 1. Clone and install

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
cd YOUR_REPO_NAME
npm install
```

### 2. Add your API key

Get a free API key from the [Anthropic Console](https://console.anthropic.com/settings/keys).

```bash
cp .env.example .env
```

Then open `.env` and paste your key:

```
ANTHROPIC_API_KEY=sk-ant-your-key-here
```

### 3. Run it

```bash
npm start
```

Visit **http://localhost:3000** — that's it.

For auto-restart on file changes during development:

```bash
npm run dev
```

## 📂 Project structure

```
wisp-ai-chat/
├── server.js           # Express server + streaming Claude API proxy
├── package.json
├── .env.example         # Copy to .env and add your API key
├── public/
│   ├── index.html       # Chat UI markup
│   ├── style.css        # Custom design system (light + dark themes)
│   └── app.js            # Chat state, streaming, rendering, localStorage
└── README.md
```

## 🌐 Deploying it live

This is a standard Node.js app, so it deploys anywhere that runs Node:

**Render (free tier, easiest):**
1. Push this repo to GitHub
2. Go to [render.com](https://render.com) → New → Web Service → connect your repo
3. Build command: `npm install` · Start command: `npm start`
4. Add an environment variable `ANTHROPIC_API_KEY` with your key
5. Deploy — you'll get a live URL to put on your resume

**Railway / Fly.io / Vercel (serverless functions):** all work too — just make
sure `ANTHROPIC_API_KEY` is set as an environment variable in that platform's
dashboard, never committed to the repo.

## 🔒 Notes on the API key

Your key lives only on the server (`.env`, never committed — see
`.gitignore`). The browser never sees it; it only talks to your own `/api/chat`
endpoint. This is the correct pattern for any AI app — never call a paid LLM
API directly from client-side JavaScript.

## 🧠 How the streaming works

1. The browser POSTs the conversation to `/api/chat`.
2. The server opens a streaming request to Claude and pipes tokens back to the
   browser over Server-Sent Events as they're generated.
3. The frontend appends each chunk to the message bubble in real time and
   re-renders markdown as it grows.

This is the same technique used by production chat products, kept intentionally
simple so it's easy to explain in an interview.

## 🧩 Ideas for extending this project

- Swap `localStorage` for a real database (Postgres, SQLite, MongoDB) and add user accounts
- Add file/image upload support
- Add a "regenerate response" or "edit message" button
- Add usage/cost tracking per conversation
- Deploy behind a login wall with rate limiting

## 📄 License

MIT — free to use, modify, and build on for your own portfolio.

---

Built by [Your Name] · [your website] · [your LinkedIn]
