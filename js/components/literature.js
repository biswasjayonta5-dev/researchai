/**
 * literature.js — Literature Review Component
 */

const LiteratureComponent = {
  currentTab: 'paste',
  lastAnalysis: null, // temp storage before saving
  litPdfText: null,

  init() {
    this._bindEvents();
    this.render();
  },

  _bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => this._switchTab(btn.dataset.tab));
    });

    // Analyze button
    document.getElementById('lit-analyze-btn').addEventListener('click', () => this.analyze());

    // Save to reading list
    document.getElementById('lit-save-btn').addEventListener('click', () => this.savePaper());

    // PDF upload in literature
    document.getElementById('lit-pdf-browse-btn').addEventListener('click', () => {
      document.getElementById('lit-pdf-input').click();
    });
    document.getElementById('lit-pdf-input').addEventListener('change', (e) => {
      if (e.target.files[0]) this._handleLitPdf(e.target.files[0]);
    });

    // Drag and drop
    const dropZone = document.getElementById('lit-drop-zone');
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file?.type === 'application/pdf') this._handleLitPdf(file);
      else App.showToast('Please drop a PDF file', 'error');
    });

    // Web search papers button
    document.getElementById('search-paper-web-btn').addEventListener('click', () => {
      this._switchTab('search');
      document.getElementById('lit-search-query').focus();
    });
  },

  _switchTab(tab) {
    this.currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
      btn.setAttribute('aria-selected', btn.dataset.tab === tab);
    });
    document.querySelectorAll('.tab-content').forEach(el => {
      el.classList.toggle('active', el.id === `tab-${tab}`);
    });
  },

  async _handleLitPdf(file) {
    const statusEl = document.getElementById('lit-pdf-status');
    statusEl.textContent = '⏳ Extracting text from PDF...';
    statusEl.classList.remove('hidden');

    try {
      const { text, pages } = await GeminiClient.extractPdfText(file, (done, total) => {
        statusEl.textContent = `📄 Processing page ${done}/${total}...`;
      });
      this.litPdfText = text;
      document.getElementById('lit-paper-title').value = file.name.replace('.pdf', '');
      statusEl.textContent = `✅ Extracted ${pages} pages`;
      statusEl.style.color = 'var(--accent-emerald)';
      App.showToast(`PDF ready: ${pages} pages`, 'success');
    } catch (err) {
      statusEl.textContent = `❌ ${err.message}`;
      statusEl.style.color = 'var(--accent-rose)';
    }
  },

  async analyze() {
    if (!AppState.settings.apiKey) {
      App.showToast('Please configure your API key in Settings ⚙️', 'error');
      App.openModal('settings-modal');
      return;
    }

    const focus = document.getElementById('lit-analysis-focus').value;
    const focusLabels = {
      summary: 'Summarize the key findings, contributions, and conclusions',
      critique: 'Provide a critical analysis including strengths, weaknesses, and limitations',
      methodology: 'Analyze the research methodology, sample size, data collection, and validity',
      gaps: 'Identify research gaps, future work suggestions, and unanswered questions',
      full: 'Provide a comprehensive analysis: summary, critical evaluation, methodology review, and research gaps'
    };
    const focusPrompt = focusLabels[focus] || focusLabels.full;

    let paperContent = '';
    let paperTitle = '';
    let useSearch = false;

    if (this.currentTab === 'paste') {
      paperContent = document.getElementById('lit-paper-text').value.trim();
      paperTitle = document.getElementById('lit-paper-title').value.trim();
      if (!paperContent) { App.showToast('Please paste paper text first', 'error'); return; }

    } else if (this.currentTab === 'pdf') {
      if (!this.litPdfText) { App.showToast('Please upload a PDF first', 'error'); return; }
      paperContent = this.litPdfText;
      paperTitle = document.getElementById('lit-paper-title').value.trim() || 'Uploaded PDF';

    } else if (this.currentTab === 'search') {
      const query = document.getElementById('lit-search-query').value.trim();
      if (!query) { App.showToast('Please enter a search topic', 'error'); return; }
      paperContent = null;
      paperTitle = query;
      useSearch = true;
    }

    // Show loading state
    const btn = document.getElementById('lit-analyze-btn');
    btn.disabled = true;
    btn.textContent = '⏳ Analyzing...';

    const resultCard = document.getElementById('lit-analysis-result');
    const resultContent = document.getElementById('lit-result-content');
    resultCard.classList.remove('hidden');
    resultContent.innerHTML = `
      <div class="analyzing-indicator">
        <div class="analysis-spinner"></div>
        <p>AI is analyzing the paper...</p>
      </div>`;

    try {
      let prompt = '';
      if (this.currentTab === 'search') {
        prompt = `Search Google Scholar and recent academic databases for papers and research on the topic: "${paperTitle}".

Please:
1. Find 3-5 relevant recent papers on this topic
2. Summarize each paper briefly
3. Identify key trends and findings in the field
4. Note research gaps and open questions
5. Suggest keywords for further searching

Present this as a structured literature review overview.`;
      } else {
        const titlePrefix = paperTitle ? `Paper Title: "${paperTitle}"\n\n` : '';
        prompt = `You are a research supervisor conducting a literature review.

${titlePrefix}Paper Content:
---
${paperContent.slice(0, 15000)}
---

Task: ${focusPrompt}

Please structure your analysis with clear headings. Be academically rigorous and specific. Include:
- The paper's main contribution
- ${focus === 'full' || focus === 'summary' ? 'Key findings and conclusions\n-' : ''}
- ${focus === 'full' || focus === 'methodology' ? 'Research methodology assessment\n-' : ''}
- ${focus === 'full' || focus === 'critique' ? 'Strengths and limitations\n-' : ''}
- ${focus === 'full' || focus === 'gaps' ? 'Research gaps and future directions\n-' : ''}
- Overall significance and relevance rating (1-10)`;
      }

      let fullText = '';
      await GeminiClient.generate(
        prompt,
        'You are an expert academic research supervisor helping with literature review.',
        useSearch,
        (chunk, full) => {
          fullText = full;
          resultContent.innerHTML = this._renderMarkdown(full);
        }
      );

      this.lastAnalysis = {
        title: paperTitle || 'Paper Analysis',
        abstract: this.currentTab === 'paste' ? paperContent.slice(0, 500) : '',
        analysis: fullText,
        source: this.currentTab
      };

      App.showToast('Analysis complete!', 'success');
    } catch (err) {
      resultContent.innerHTML = `<p class="error-text">❌ Error: ${err.message}</p>`;
      App.showToast(`Error: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '⚡ Analyze Paper';
    }
  },

  savePaper() {
    if (!this.lastAnalysis) return;

    if (!AppState.currentProjectId) {
      App.showToast('Please select or create a project first', 'error');
      return;
    }

    AppState.addPaper(AppState.currentProjectId, this.lastAnalysis);
    this.render();
    App.showToast('Paper saved to reading list!', 'success');
    this.lastAnalysis = null;
  },

  render() {
    this._renderReadingList();
  },

  _renderReadingList() {
    const container = document.getElementById('lit-reading-list');
    const countEl = document.getElementById('lit-count');
    const proj = AppState.currentProject;
    const papers = proj?.papers || [];

    countEl.textContent = papers.length;

    if (!papers.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📚</div>
          <p>No papers yet</p>
          <p class="hint">Analyze papers to build your reading list</p>
        </div>`;
      return;
    }

    container.innerHTML = papers.map((p, i) => `
      <div class="paper-card" data-id="${p.id}">
        <div class="paper-card-header">
          <span class="paper-number">#${i + 1}</span>
          <button class="btn-icon delete-paper-btn" data-id="${p.id}" title="Remove">🗑</button>
        </div>
        <h4 class="paper-title">${this._esc(p.title)}</h4>
        <p class="paper-date">Added ${AppState.formatDate(p.addedAt)}</p>
        <div class="paper-analysis-preview">${this._renderMarkdown(p.analysis.slice(0, 400))}${p.analysis.length > 400 ? '…' : ''}</div>
        <button class="btn btn-ghost btn-sm expand-paper-btn" data-id="${p.id}">Read Full Analysis</button>
      </div>`).join('');

    // Bind delete
    container.querySelectorAll('.delete-paper-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (confirm('Remove this paper from reading list?')) {
          AppState.deletePaper(AppState.currentProjectId, btn.dataset.id);
          this.render();
          App.showToast('Paper removed');
        }
      });
    });

    // Bind expand
    container.querySelectorAll('.expand-paper-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const paperEl = btn.closest('.paper-card');
        const preview = paperEl.querySelector('.paper-analysis-preview');
        const paper = (proj?.papers || []).find(p => p.id === btn.dataset.id);
        if (!paper) return;
        if (btn.textContent === 'Read Full Analysis') {
          preview.innerHTML = this._renderMarkdown(paper.analysis);
          btn.textContent = 'Collapse';
        } else {
          preview.innerHTML = this._renderMarkdown(paper.analysis.slice(0, 400)) + '…';
          btn.textContent = 'Read Full Analysis';
        }
      });
    });
  },

  _renderMarkdown(text) {
    try {
      return DOMPurify.sanitize(marked.parse(text || '', { breaks: true }));
    } catch { return text || ''; }
  },

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};
