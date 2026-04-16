/**
 * chat.js — AI Supervisor Chat Component
 */

const ChatComponent = {
  attachedPdf: null, // { text, name, pages }
  isGenerating: false,

  init() {
    this._bindEvents();
    this._renderWelcome();
    this._renderHistory();
    this._updateSearchPill();
  },

  _bindEvents() {
    // Send button
    document.getElementById('send-btn').addEventListener('click', () => this.sendMessage());

    // Enter to send (Shift+Enter for new line)
    const input = document.getElementById('chat-input');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Auto-resize textarea
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 200) + 'px';
    });

    // PDF upload button
    document.getElementById('upload-pdf-btn').addEventListener('click', () => {
      document.getElementById('pdf-file-input').click();
    });

    document.getElementById('pdf-file-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) this._handlePdfUpload(file);
    });

    // Remove PDF
    document.getElementById('remove-pdf-btn').addEventListener('click', () => {
      this._clearAttachedPdf();
    });

    // Clear chat
    document.getElementById('clear-chat-btn').addEventListener('click', () => {
      if (confirm('Clear the entire chat history?')) {
        AppState.clearChat();
        this._clearMessages();
        this._renderWelcome();
      }
    });

    // Suggestion chips (delegated from welcome message)
    document.getElementById('chat-messages').addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (chip) {
        const msg = chip.dataset.msg;
        document.getElementById('chat-input').value = msg;
        this.sendMessage();
      }
    });
  },

  _updateSearchPill() {
    const on = AppState.settings.webSearch;
    const pill = document.getElementById('search-status-pill');
    const text = document.getElementById('search-pill-text');
    pill.className = `status-pill ${on ? 'active' : 'inactive'}`;
    text.textContent = `Web Search ${on ? 'ON' : 'OFF'}`;
  },

  _renderWelcome() {
    const container = document.getElementById('chat-messages');
    if (container.children.length > 0) return;
    container.innerHTML = `
      <div class="welcome-message">
        <div class="welcome-avatar">⚗️</div>
        <div class="welcome-content">
          <h2>Hello, Researcher! 👋</h2>
          <p>I'm <strong>Dr. ResearchAI</strong>, your AI research supervisor. I can help you with:</p>
          <ul class="welcome-list">
            <li>📚 Literature reviews &amp; paper analysis</li>
            <li>🔍 Finding research gaps &amp; formulating questions</li>
            <li>⚗️ Research methodology &amp; study design</li>
            <li>✍️ Academic writing, feedback &amp; editing</li>
            <li>📊 Data analysis guidance</li>
            <li>🎓 Publication &amp; grant writing strategy</li>
          </ul>
          <p>To enable AI features, add your <strong>Gemini API key</strong> in <strong>⚙️ Settings</strong>.</p>
          <div class="suggestion-chips">
            <button class="chip" data-msg="Help me plan a new research project from scratch. I'm a PhD student.">📋 Plan my research</button>
            <button class="chip" data-msg="Explain how to conduct a systematic literature review step by step.">📚 Literature review guide</button>
            <button class="chip" data-msg="What makes a strong research question? Give me examples.">🔍 Research questions</button>
            <button class="chip" data-msg="Review my research methodology: I'm planning a mixed-methods study on AI adoption in hospitals.">⚗️ Methodology review</button>
            <button class="chip" data-msg="What are the best tips for writing an academic paper? I'm writing my first one.">✍️ Writing tips</button>
          </div>
        </div>
      </div>`;
  },

  _renderHistory() {
    const history = AppState.chatHistory;
    if (!history.length) return;
    // Render existing messages (restore session)
    history.forEach(msg => {
      if (msg.role === 'user') {
        this._appendUserMessage(msg.content, msg.pdfName || null);
      } else if (msg.role === 'model') {
        this._appendAssistantMessage(msg.content);
      }
    });
  },

  _clearMessages() {
    document.getElementById('chat-messages').innerHTML = '';
  },

  async sendMessage() {
    if (this.isGenerating) return;

    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text) return;

    if (!AppState.settings.apiKey) {
      App.showToast('Please add your Gemini API key in Settings first! ⚙️', 'error');
      App.openModal('settings-modal');
      return;
    }

    // Attach project context if available
    let userContent = text;
    if (AppState.currentProject) {
      const proj = AppState.currentProject;
      userContent = text; // Project context is in system prompt through history
    }

    // Save user message
    const pdfText = this.attachedPdf?.text || null;
    const pdfName = this.attachedPdf?.name || null;
    AppState.addChatMessage('user', userContent, pdfText, pdfName);

    // Render user bubble
    this._appendUserMessage(userContent, pdfName);

    // Clear input
    input.value = '';
    input.style.height = 'auto';
    this._clearAttachedPdf();

    // Show typing indicator
    const typingEl = this._showTyping();
    this.isGenerating = true;
    document.getElementById('send-btn').disabled = true;

    try {
      // Build API-format history (exclude current message since we add it)
      const historyForApi = AppState.chatHistory.slice(0, -1).map(m => ({
        role: m.role,
        content: m.content,
        pdfText: m.pdfText || null
      }));

      // Add current message
      historyForApi.push({
        role: 'user',
        content: pdfText ? `${userContent}` : userContent,
        pdfText: pdfText || null
      });

      // Inject project context into the conversation if a project is selected
      let systemExtra = '';
      if (AppState.currentProject) {
        const p = AppState.currentProject;
        systemExtra = `\n\n## Current Research Project Context\n- **Title**: ${p.title}\n- **Research Question**: ${p.question || 'Not specified'}\n- **Field**: ${p.field || 'Not specified'}\n- **Stage**: ${p.stage}\n- **Tags**: ${(p.tags || []).join(', ')}\n\nPlease tailor all advice to this specific project.`;
      }

      // Stream the response
      let assistantBubble = null;
      const fullText = await GeminiClient.chat(
        historyForApi,
        (chunk, full) => {
          typingEl.remove();
          if (!assistantBubble) {
            assistantBubble = this._appendAssistantMessage('', true);
          }
          this._updateAssistantBubble(assistantBubble, full);
        },
        AppState.settings.webSearch
      );

      // Finalize
      typingEl.remove();
      if (!assistantBubble) {
        assistantBubble = this._appendAssistantMessage(fullText);
      } else {
        this._finalizeAssistantBubble(assistantBubble, fullText);
      }

      AppState.addChatMessage('model', fullText);
      this._scrollToBottom();

    } catch (err) {
      typingEl.remove();
      this._appendErrorMessage(err.message);
    } finally {
      this.isGenerating = false;
      document.getElementById('send-btn').disabled = false;
    }
  },

  _appendUserMessage(content, pdfName = null) {
    const container = document.getElementById('chat-messages');
    const el = document.createElement('div');
    el.className = 'message message-user';
    const pdfBadge = pdfName
      ? `<div class="message-pdf-badge">📄 ${pdfName}</div>`
      : '';
    el.innerHTML = `
      <div class="message-bubble user-bubble">
        ${pdfBadge}
        <p>${this._escapeHtml(content)}</p>
        <span class="message-time">${this._timeNow()}</span>
      </div>
      <div class="message-avatar user-avatar">👤</div>`;
    container.appendChild(el);
    this._scrollToBottom();
    return el;
  },

  _appendAssistantMessage(content, streaming = false) {
    const container = document.getElementById('chat-messages');
    const el = document.createElement('div');
    el.className = 'message message-assistant';
    el.innerHTML = `
      <div class="message-avatar ai-avatar">⚗️</div>
      <div class="message-bubble ai-bubble">
        <div class="message-text ai-content">${streaming ? '' : this._renderMarkdown(content)}</div>
        <div class="message-footer">
          <span class="message-time">${this._timeNow()}</span>
          <button class="copy-msg-btn btn-icon" title="Copy message">📋</button>
        </div>
      </div>`;
    container.appendChild(el);

    // Copy button
    el.querySelector('.copy-msg-btn').addEventListener('click', () => {
      navigator.clipboard.writeText(content).then(() => App.showToast('Copied!'));
    });

    this._scrollToBottom();
    return el;
  },

  _updateAssistantBubble(el, fullText) {
    const textEl = el.querySelector('.message-text');
    // During streaming, show as plain text for performance
    textEl.textContent = fullText;
    this._scrollToBottom();
  },

  _finalizeAssistantBubble(el, fullText) {
    const textEl = el.querySelector('.message-text');
    textEl.innerHTML = this._renderMarkdown(fullText);

    // Update copy button
    const copyBtn = el.querySelector('.copy-msg-btn');
    if (copyBtn) {
      copyBtn.onclick = () => {
        navigator.clipboard.writeText(fullText).then(() => App.showToast('Copied!'));
      };
    }
  },

  _showTyping() {
    const container = document.getElementById('chat-messages');
    const el = document.createElement('div');
    el.className = 'message message-assistant typing-message';
    el.innerHTML = `
      <div class="message-avatar ai-avatar">⚗️</div>
      <div class="message-bubble ai-bubble">
        <div class="typing-indicator">
          <span></span><span></span><span></span>
        </div>
      </div>`;
    container.appendChild(el);
    this._scrollToBottom();
    return el;
  },

  _appendErrorMessage(errorText) {
    const container = document.getElementById('chat-messages');
    const el = document.createElement('div');
    el.className = 'message message-error';
    el.innerHTML = `
      <div class="message-avatar ai-avatar">⚗️</div>
      <div class="message-bubble error-bubble">
        <p>❌ <strong>Error:</strong> ${this._escapeHtml(errorText)}</p>
        <p class="hint">Check your API key in Settings, or try again.</p>
      </div>`;
    container.appendChild(el);
    this._scrollToBottom();
  },

  async _handlePdfUpload(file) {
    if (file.size > 50 * 1024 * 1024) {
      App.showToast('PDF too large (max 50MB)', 'error');
      return;
    }

    const bar = document.getElementById('pdf-preview-bar');
    const nameEl = document.getElementById('pdf-filename-label');
    const pagesEl = document.getElementById('pdf-pages-label');

    nameEl.textContent = file.name;
    pagesEl.textContent = 'Extracting text...';
    bar.classList.remove('hidden');

    try {
      const { text, pages } = await GeminiClient.extractPdfText(file, (done, total) => {
        pagesEl.textContent = `Page ${done}/${total}...`;
      });

      this.attachedPdf = { text, name: file.name, pages };
      pagesEl.textContent = `${pages} pages • ${Math.round(text.length / 1000)}k chars`;
      App.showToast(`PDF loaded: ${pages} pages extracted`, 'success');
    } catch (err) {
      App.showToast(`PDF error: ${err.message}`, 'error');
      this._clearAttachedPdf();
    }
  },

  _clearAttachedPdf() {
    this.attachedPdf = null;
    document.getElementById('pdf-preview-bar').classList.add('hidden');
    document.getElementById('pdf-file-input').value = '';
  },

  _renderMarkdown(text) {
    if (!text) return '';
    try {
      const html = marked.parse(text, { breaks: true, gfm: true });
      return DOMPurify.sanitize(html);
    } catch {
      return `<p>${this._escapeHtml(text)}</p>`;
    }
  },

  _escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  _timeNow() {
    return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  },

  _scrollToBottom() {
    const el = document.getElementById('chat-messages');
    el.scrollTop = el.scrollHeight;
  }
};
