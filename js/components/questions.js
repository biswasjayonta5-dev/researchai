/**
 * questions.js — Research Question Generator Component
 */

const QuestionsComponent = {
  generatedQuestions: [],

  init() {
    this._bindEvents();
    this.renderSavedQuestions();
  },

  _bindEvents() {
    document.getElementById('generate-questions-btn').addEventListener('click', () => this.generate());
  },

  async generate() {
    const topic = document.getElementById('q-topic').value.trim();
    if (!topic) {
      App.showToast('Please enter a research topic', 'error');
      document.getElementById('q-topic').focus();
      return;
    }

    if (!AppState.settings.apiKey) {
      App.showToast('Please configure your API key in Settings ⚙️', 'error');
      App.openModal('settings-modal');
      return;
    }

    const type = document.getElementById('q-type').value;
    const count = document.getElementById('q-count').value;
    const context = document.getElementById('q-context').value.trim();
    const useSearch = document.getElementById('q-web-search').checked;

    const btn = document.getElementById('generate-questions-btn');
    btn.disabled = true;
    btn.textContent = '⏳ Generating...';

    const outputEl = document.getElementById('questions-output');
    outputEl.classList.remove('hidden');
    outputEl.innerHTML = `
      <div class="card">
        <div class="analyzing-indicator">
          <div class="analysis-spinner"></div>
          <p>Generating ${count} research questions on "${topic}"...</p>
        </div>
      </div>`;

    try {
      const typeDescriptions = {
        empirical: 'empirical study involving data collection and statistical analysis',
        theoretical: 'theoretical/conceptual analysis',
        systematic_review: 'systematic literature review or meta-analysis',
        mixed_methods: 'mixed-methods study combining quantitative and qualitative approaches',
        qualitative: 'qualitative study exploring experiences, perceptions, and meanings',
        quantitative: 'quantitative study using numerical data and statistical methods',
        case_study: 'in-depth case study'
      };
      const typeDesc = typeDescriptions[type] || type;

      const proj = AppState.currentProject;
      const projContext = proj
        ? `\nResearcher's active project: "${proj.title}" in ${proj.field || 'their field'}.\n`
        : '';

      const prompt = `You are an expert academic research supervisor specializing in research question formulation.

Generate ${count} high-quality, specific, and researchable research questions (RQs) for the following:

**Topic/Area**: ${topic}
**Research Type**: ${typeDesc}
${context ? `**Additional Context/Constraints**: ${context}` : ''}
${projContext}

${useSearch ? 'Use your knowledge of current literature and recent developments in this field to ensure the questions are novel and relevant.' : ''}

Return ONLY a valid JSON array (no code block, no markdown, pure JSON) with this exact structure:
[
  {
    "question": "The full research question text",
    "rationale": "Why this is a valuable and feasible research question (2-3 sentences)",
    "methodology_hint": "Most appropriate methodology for this question",
    "feasibility": "High | Medium | Low",
    "novelty": "High | Medium | Low",
    "keywords": ["keyword1", "keyword2", "keyword3"]
  }
]

Questions should be:
- Specific and focused (not too broad)
- Empirically answerable
- Original and contributing to knowledge
- Appropriate for ${typeDesc}
- Varied in scope (some broad, some narrow)`;

      const raw = await GeminiClient.generate(prompt, null, useSearch);

      // Parse JSON
      let questions = [];
      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        questions = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('Could not parse response. Try again.');
      }

      this.generatedQuestions = questions.map((q, i) => ({ ...q, id: `gen_${Date.now()}_${i}`, topic }));
      this._renderQuestions(this.generatedQuestions, topic, type);

    } catch (err) {
      outputEl.innerHTML = `
        <div class="card">
          <p class="error-text">❌ Error: ${err.message}</p>
          <p class="hint">Try simplifying your topic or checking your API key.</p>
        </div>`;
      App.showToast(`Error: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '⚡ Generate Research Questions';
    }
  },

  _renderQuestions(questions, topic, type) {
    const outputEl = document.getElementById('questions-output');
    outputEl.classList.remove('hidden');

    outputEl.innerHTML = `
      <div class="card">
        <div class="questions-header">
          <div>
            <h3 class="card-title">🎯 Generated Research Questions</h3>
            <p class="hint">Topic: ${this._esc(topic)} | Type: ${type} | ${questions.length} questions</p>
          </div>
          <button id="save-all-q-btn" class="btn btn-outline btn-sm">💾 Save All</button>
        </div>
        <div class="questions-list">
          ${questions.map((q, i) => this._renderQuestionCard(q, i)).join('')}
        </div>
      </div>`;

    // Save all button
    document.getElementById('save-all-q-btn')?.addEventListener('click', () => {
      questions.forEach(q => AppState.addSavedQuestion({ ...q, topic }));
      this.renderSavedQuestions();
      App.showToast(`${questions.length} questions saved!`, 'success');
    });

    // Individual save buttons
    outputEl.querySelectorAll('.save-q-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.idx);
        const q = questions[idx];
        AppState.addSavedQuestion({ ...q, topic });
        btn.textContent = '✓ Saved';
        btn.disabled = true;
        this.renderSavedQuestions();
        App.showToast('Question saved!', 'success');
      });
    });

    // Use in chat buttons
    outputEl.querySelectorAll('.chat-q-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.idx);
        const q = questions[idx];
        App.switchPanel('chat');
        setTimeout(() => {
          document.getElementById('chat-input').value =
            `I'm considering this research question: "${q.question}"\n\nPlease help me refine it and suggest how to approach the research design, including methodology, data collection, and potential challenges.`;
        }, 100);
      });
    });
  },

  _renderQuestionCard(q, index) {
    const feasibilityColors = { High: '#34D399', Medium: '#F59E0B', Low: '#F87171' };
    const noveltyColors = { High: '#8B5CF6', Medium: '#60A5FA', Low: '#94A3B8' };
    const fColor = feasibilityColors[q.feasibility] || '#94A3B8';
    const nColor = noveltyColors[q.novelty] || '#94A3B8';

    const keywords = (q.keywords || []).slice(0, 4).map(k =>
      `<span class="keyword-tag">${this._esc(k)}</span>`
    ).join('');

    return `
      <div class="question-card">
        <div class="question-number">RQ${index + 1}</div>
        <div class="question-content">
          <p class="question-text">"${this._esc(q.question)}"</p>
          ${q.rationale ? `
          <div class="question-detail">
            <span class="detail-label">💡 Rationale:</span>
            <span>${this._esc(q.rationale)}</span>
          </div>` : ''}
          ${q.methodology_hint ? `
          <div class="question-detail">
            <span class="detail-label">⚗️ Suggested Method:</span>
            <span>${this._esc(q.methodology_hint)}</span>
          </div>` : ''}
          <div class="question-badges">
            <span class="q-badge" style="color: ${fColor}; border-color: ${fColor}44; background: ${fColor}11;">
              Feasibility: ${q.feasibility || 'N/A'}
            </span>
            <span class="q-badge" style="color: ${nColor}; border-color: ${nColor}44; background: ${nColor}11;">
              Novelty: ${q.novelty || 'N/A'}
            </span>
          </div>
          ${keywords ? `<div class="question-keywords">${keywords}</div>` : ''}
          <div class="question-actions">
            <button class="btn btn-outline btn-sm save-q-btn" data-idx="${index}">💾 Save</button>
            <button class="btn btn-ghost btn-sm chat-q-btn" data-idx="${index}">💬 Discuss with AI</button>
          </div>
        </div>
      </div>`;
  },

  renderSavedQuestions() {
    const container = document.getElementById('saved-questions-list');
    const countEl = document.getElementById('saved-q-count');
    const questions = AppState.savedQuestions;

    countEl.textContent = questions.length;

    if (!questions.length) {
      container.innerHTML = `<div class="empty-state"><p class="hint">No saved questions yet.</p></div>`;
      return;
    }

    container.innerHTML = questions.map(q => `
      <div class="saved-q-item" data-id="${q.id}">
        <div class="saved-q-text">"${this._esc(q.question)}"</div>
        <div class="saved-q-meta">
          <span class="hint">📌 ${this._esc(q.topic || '')} — Saved ${AppState.formatDate(q.savedAt)}</span>
          <div class="saved-q-actions">
            <button class="btn-icon discuss-saved-q" data-question="${this._attr(q.question)}" title="Discuss with AI">💬</button>
            <button class="btn-icon delete-saved-q" data-id="${q.id}" title="Delete">🗑</button>
          </div>
        </div>
      </div>`).join('');

    container.querySelectorAll('.delete-saved-q').forEach(btn => {
      btn.addEventListener('click', () => {
        AppState.deleteSavedQuestion(btn.dataset.id);
        this.renderSavedQuestions();
      });
    });

    container.querySelectorAll('.discuss-saved-q').forEach(btn => {
      btn.addEventListener('click', () => {
        App.switchPanel('chat');
        setTimeout(() => {
          document.getElementById('chat-input').value =
            `Let's discuss this research question: "${btn.dataset.question}"\n\nHow should I approach this? What methodology do you recommend?`;
        }, 100);
      });
    });
  },

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },

  _attr(s) {
    return String(s || '').replace(/"/g, '&quot;');
  }
};
