// app.js — Wisp frontend logic
// No build step needed: plain JS, talks to /api/chat over SSE, persists
// conversations to localStorage so refreshing the page doesn't lose history.

(() => {
  const STORAGE_KEY = "wisp.conversations.v1";
  const THEME_KEY = "wisp.theme";

  const el = {
    app: document.querySelector(".app"),
    sidebar: document.getElementById("sidebar"),
    openSidebarBtn: document.getElementById("openSidebarBtn"),
    closeSidebarBtn: document.getElementById("closeSidebarBtn"),
    newChatBtn: document.getElementById("newChatBtn"),
    conversationList: document.getElementById("conversationList"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIcon: document.getElementById("themeIcon"),
    themeLabel: document.getElementById("themeLabel"),
    clearAllBtn: document.getElementById("clearAllBtn"),
    chatTitle: document.getElementById("chatTitle"),
    chatScroll: document.getElementById("chatScroll"),
    emptyState: document.getElementById("emptyState"),
    suggestionGrid: document.getElementById("suggestionGrid"),
    messages: document.getElementById("messages"),
    composerForm: document.getElementById("composerForm"),
    promptInput: document.getElementById("promptInput"),
    sendBtn: document.getElementById("sendBtn"),
  };

  /** @type {{id:string, title:string, messages:{role:string,content:string}[]}[]} */
  let conversations = loadConversations();
  let activeId = conversations[0]?.id || null;
  let isStreaming = false;

  marked.setOptions({
    breaks: true,
    highlight: (code, lang) => {
      try {
        return lang && hljs.getLanguage(lang)
          ? hljs.highlight(code, { language: lang }).value
          : hljs.highlightAuto(code).value;
      } catch {
        return code;
      }
    },
  });

  // ---------- Persistence ----------

  function loadConversations() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveConversations() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
  }

  function getActive() {
    return conversations.find((c) => c.id === activeId) || null;
  }

  // ---------- Conversation list ----------

  function createConversation() {
    const convo = { id: crypto.randomUUID(), title: "New chat", messages: [] };
    conversations.unshift(convo);
    activeId = convo.id;
    saveConversations();
    renderAll();
    el.promptInput.focus();
  }

  function deleteConversation(id, evt) {
    evt.stopPropagation();
    conversations = conversations.filter((c) => c.id !== id);
    if (activeId === id) activeId = conversations[0]?.id || null;
    saveConversations();
    renderAll();
  }

  function switchConversation(id) {
    activeId = id;
    renderAll();
    closeSidebarOnMobile();
  }

  function renderConversationList() {
    el.conversationList.innerHTML = "";
    conversations.forEach((c) => {
      const item = document.createElement("div");
      item.className = "conv-item" + (c.id === activeId ? " active" : "");
      item.addEventListener("click", () => switchConversation(c.id));

      const title = document.createElement("span");
      title.className = "conv-title";
      title.textContent = c.title;

      const del = document.createElement("button");
      del.className = "conv-delete";
      del.textContent = "✕";
      del.setAttribute("aria-label", "Delete conversation");
      del.addEventListener("click", (evt) => deleteConversation(c.id, evt));

      item.append(title, del);
      el.conversationList.appendChild(item);
    });
  }

  // ---------- Rendering ----------

  function renderAll() {
    renderConversationList();
    renderChat();
  }

  function renderChat() {
    const convo = getActive();
    el.messages.innerHTML = "";

    if (!convo || convo.messages.length === 0) {
      el.emptyState.style.display = "block";
      el.chatTitle.textContent = "New chat";
      return;
    }

    el.emptyState.style.display = "none";
    el.chatTitle.textContent = convo.title;

    convo.messages.forEach((m) => el.messages.appendChild(renderMessage(m)));
    scrollToBottom();
  }

  function renderMessage(m) {
    const wrap = document.createElement("div");
    wrap.className = `msg ${m.role}`;

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";

    const body = document.createElement("div");
    body.className = "msg-body";

    const roleLabel = document.createElement("div");
    roleLabel.className = "msg-role";
    roleLabel.textContent = m.role === "user" ? "You" : "Wisp";

    const content = document.createElement("div");
    content.className = "msg-content";
    content.innerHTML = marked.parse(m.content || "");

    body.append(roleLabel, content);
    wrap.append(avatar, body);
    return wrap;
  }

  function scrollToBottom() {
    el.chatScroll.scrollTop = el.chatScroll.scrollHeight;
  }

  // ---------- Sending messages ----------

  async function sendMessage(text) {
    if (!text.trim() || isStreaming) return;

    let convo = getActive();
    if (!convo) {
      convo = { id: crypto.randomUUID(), title: "New chat", messages: [] };
      conversations.unshift(convo);
      activeId = convo.id;
    }

    convo.messages.push({ role: "user", content: text });
    if (convo.title === "New chat") {
      convo.title = text.slice(0, 42) + (text.length > 42 ? "…" : "");
    }
    saveConversations();
    renderAll();

    // Placeholder assistant message that we fill in as chunks stream in.
    convo.messages.push({ role: "assistant", content: "" });
    const assistantIndex = convo.messages.length - 1;
    renderAll();

    const assistantEl = el.messages.lastElementChild;
    assistantEl.classList.add("streaming");
    const contentEl = assistantEl.querySelector(".msg-content");
    contentEl.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span>`;

    setStreaming(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: convo.messages
            .slice(0, -1)
            .map(({ role, content }) => ({ role, content })),
        }),
      });

      if (!response.ok || !response.body) {
        const err = await safeJson(response);
        throw new Error(err?.error || "Request failed.");
      }

      await readSSE(response.body, {
        onChunk: (text) => {
          convo.messages[assistantIndex].content += text;
          contentEl.innerHTML = marked.parse(convo.messages[assistantIndex].content);
          scrollToBottom();
        },
        onError: (message) => {
          throw new Error(message);
        },
      });

      saveConversations();
    } catch (err) {
      convo.messages[assistantIndex].content =
        convo.messages[assistantIndex].content || "";
      contentEl.innerHTML = `<div class="msg-error">⚠ ${escapeHtml(
        err.message || "Something went wrong. Please try again."
      )}</div>`;
    } finally {
      assistantEl.classList.remove("streaming");
      setStreaming(false);
      renderConversationList();
    }
  }

  async function readSSE(bodyStream, { onChunk, onError }) {
    const reader = bodyStream.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop(); // keep incomplete trailing chunk

      for (const raw of events) {
        const lines = raw.split("\n");
        const eventLine = lines.find((l) => l.startsWith("event:"));
        const dataLine = lines.find((l) => l.startsWith("data:"));
        if (!eventLine || !dataLine) continue;

        const eventType = eventLine.replace("event:", "").trim();
        const data = JSON.parse(dataLine.replace("data:", "").trim());

        if (eventType === "chunk") onChunk(data.text);
        else if (eventType === "error") onError(data.message);
        else if (eventType === "done") return;
      }
    }
  }

  async function safeJson(response) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function setStreaming(state) {
    isStreaming = state;
    el.sendBtn.disabled = state;
  }

  // ---------- Composer ----------

  el.composerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = el.promptInput.value;
    el.promptInput.value = "";
    autosize();
    sendMessage(text);
  });

  el.promptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      el.composerForm.requestSubmit();
    }
  });

  el.promptInput.addEventListener("input", autosize);
  function autosize() {
    el.promptInput.style.height = "auto";
    el.promptInput.style.height = Math.min(el.promptInput.scrollHeight, 200) + "px";
  }

  el.suggestionGrid.addEventListener("click", (e) => {
    const card = e.target.closest(".suggestion-card");
    if (!card) return;
    sendMessage(card.dataset.prompt);
  });

  // ---------- Sidebar / theme ----------

  el.newChatBtn.addEventListener("click", createConversation);
  el.openSidebarBtn.addEventListener("click", () => el.app.classList.add("sidebar-open"));
  el.closeSidebarBtn.addEventListener("click", () => el.app.classList.remove("sidebar-open"));
  el.app.addEventListener("click", (e) => {
    if (e.target === el.app && el.app.classList.contains("sidebar-open")) {
      el.app.classList.remove("sidebar-open");
    }
  });
  function closeSidebarOnMobile() {
    if (window.innerWidth <= 860) el.app.classList.remove("sidebar-open");
  }

  el.clearAllBtn.addEventListener("click", () => {
    if (!conversations.length) return;
    if (confirm("Delete all conversations? This can't be undone.")) {
      conversations = [];
      activeId = null;
      saveConversations();
      renderAll();
    }
  });

  el.themeToggleBtn.addEventListener("click", () => {
    const next = el.app.dataset.theme === "dark" ? "light" : "dark";
    setTheme(next);
  });

  function setTheme(theme) {
    el.app.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
    el.themeIcon.textContent = theme === "dark" ? "☀" : "☾";
    el.themeLabel.textContent = theme === "dark" ? "Light mode" : "Dark mode";
  }

  // ---------- Init ----------

  setTheme(localStorage.getItem(THEME_KEY) || "light");
  renderAll();
})();
