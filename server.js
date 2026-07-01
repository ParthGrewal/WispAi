// server.js
// Minimal, production-lean Express server that proxies chat requests to the
// Anthropic Claude API and streams the response back to the browser over
// Server-Sent Events (SSE). The API key never touches the client.

require("dotenv").config();
const express = require("express");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");

const app = express();
const PORT = process.env.PORT || 3000;
const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-4-5-20250929";

if (!process.env.ANTHROPIC_API_KEY) {
  console.warn(
    "\n⚠️  ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.\n" +
      "   Get one at https://console.anthropic.com/settings/keys\n"
  );
}

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const SYSTEM_PROMPT =
  process.env.SYSTEM_PROMPT ||
  "You are Wisp, a friendly, sharp, and concise AI assistant built by a developer to showcase full-stack AI product skills. " +
    "Be helpful, honest, and clear. Use markdown formatting (code blocks, lists, bold) when it improves readability.";

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

// Health check — handy for uptime monitors on free hosting tiers.
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, model: MODEL });
});

// Main chat endpoint. Expects { messages: [{role, content}, ...] }.
// Streams back plain text chunks as they arrive from the model (SSE).
app.post("/api/chat", async (req, res) => {
  const { messages } = req.body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "messages[] is required" });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({
      error:
        "Server is missing ANTHROPIC_API_KEY. Add it to your .env file (see .env.example) and restart the server.",
    });
  }

  // Basic shape validation + trim to keep payloads sane.
  const cleanMessages = messages
    .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content.slice(0, 8000),
    }))
    .slice(-40); // keep last 40 turns to bound token usage

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const stream = anthropic.messages.stream({
      model: MODEL,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: cleanMessages,
    });

    stream.on("text", (chunk) => send("chunk", { text: chunk }));
    stream.on("error", (err) => {
      console.error("Stream error:", err);
      send("error", { message: "The model stream failed. Please try again." });
      res.end();
    });

    await stream.finalMessage();
    send("done", {});
    res.end();
  } catch (err) {
    console.error("Chat error:", err);
    send("error", {
      message: err?.error?.message || err.message || "Something went wrong talking to Claude.",
    });
    res.end();
  }
});

// Fallback to index.html for any unknown non-API route (simple SPA behavior).
app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n🚀 Wisp is running: http://localhost:${PORT}\n`);
});
