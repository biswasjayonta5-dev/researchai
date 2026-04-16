/**
 * writing.js — Academic Writing Assistant Component
 */

const WritingComponent = {
  currentSection: 'abstract',
  currentCitationStyle: 'APA',

  init() {
    this._bindEvents();
    this._updateSectionTitle();
  },

  _bindEvents() {
    // Section selector
    document.querySelectorAll('.section-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.section-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentSection = btn.dataset.section;
        this._updateSectionTitle();
      });
    });

    // AI action buttons
    document.querySelectorAll('.writing-action-btn').forEach(btn => {
      btn.addEventListener('click', () => this.executeAction(btn.dataset.action));
    });

    // Word count
    const editor = document.getElementById('writing-editor-textarea');
    editor.addEventListener('input', () => this._updateWordCount());

    // Citation style
    document.getElementById('citation-style').addEventListener('change', (e) => {
      this.currentCitationStyle = e.target.value;
    });

    // Copy button
    document.getElementById('copy-writing-btn').addEventListener('click', () => {
      const text = document.getElementById('writing-editor-textarea').value;
      if (text) {
        navigator.clipboard.writeText(text).then(() => App.showToast('Text copied!'));
      }
    });
  },

  _updateSectionTitle() {
    const labels = {
      abstract: 'Abstract',
      introduction: 'Introduction',
      literature_review: 'Literature Review',
      methodology: 'Methodology',
      results: 'Results & Findings',
      discussion: 'Discussion',
      conclusion: 'Conclusion',
      references: 'References'
    };
    document.getElementById('editor-section-title').textContent = labels[this.currentSection] || this.currentSection;
    this._updateWordCount();
  },

  _updateWordCount() {
    const text = document.getElementById('writing-editor-textarea').value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    document.getElementById('word-count').textContent = `${words.toLocaleString()} words`;
  },

  async executeAction(action) {
    if (!AppState.settings.apiKey) {
      App.showToast('Please configure your API key in Settings ⚙️', 'error');
      App.openModal('settings-modal');
      return;
    }

    const editorText = document.getElementById('writing-editor-textarea').value.trim();
    const feedbackEl = document.getElementById('writing-feedback-content');
    const proj = AppState.currentProject;

    const projectContext = proj
      ? `Research Project: "${proj.title}"\nResearch Question: "${proj.question || 'N/A'}"\nField: "${proj.field || 'N/A'}"`
      : 'No specific project selected.';

    const sectionLabels = {
      abstract: 'Abstract', introduction: 'Introduction',
      literature_review: 'Literature Review', methodology: 'Methodology',
      results: 'Results', discussion: 'Discussion',
      conclusion: 'Conclusion', references: 'References'
    };
    const sectionLabel = sectionLabels[this.currentSection] || this.currentSection;

    const prompts = {
      feedback: `You are an expert academic writing supervisor. Thoroughly review this ${sectionLabel} section and provide structured feedback.

${projectContext}

TEXT TO REVIEW:
---
${editorText || '(Empty — no text provided)'}
---

Provide your feedback as:
## ✅ Strengths
(What's working well)

## ⚠️ Areas for Improvement
(Specific issues with page/line references if possible)

## 🎯 Critical Issues
(Must-fix problems for publication quality)

## 💡 Specific Suggestions
(Concrete, actionable recommendations)

## 📊 Overall Rating
Rate: Structure (X/10) | Clarity (X/10) | Academic Tone (X/10) | Completeness (X/10)`,

      improve: `Improve the following ${sectionLabel} section for academic quality. Fix grammar, enhance clarity, strengthen argument flow, and elevate academic tone while preserving the author's voice and meaning.

${projectContext}

ORIGINAL TEXT:
---
${editorText}
---

Provide the IMPROVED VERSION directly (no preamble), then a brief "Changes Made" summary.`,

      expand: `Expand and enrich the following ${sectionLabel} section. Add more depth, detail, evidence, and academic substance. Maintain academic writing style.

${projectContext}

ORIGINAL TEXT:
---
${editorText}
---

Provide the EXPANDED VERSION directly.`,

      simplify: `Simplify and clarify the following ${sectionLabel} section. Make it more readable and concise without losing academic rigor. Remove jargon where possible.

${projectContext}

ORIGINAL TEXT:
---
${editorText}
---

Provide the SIMPLIFIED VERSION directly.`,

      generate: `Generate a high-quality, publication-ready ${sectionLabel} section for this research.

${projectContext}
Citation Style: ${this.currentCitationStyle}

${editorText ? `Additional context/notes from researcher:\n${editorText}\n\n` : ''}

Write a complete ${sectionLabel} section following best academic practices. Include appropriate academic discourse, structure, and ${this.currentCitationStyle} placeholders for citations where needed.`,

      citations: `Format and improve the following text's citations to ${this.currentCitationStyle} style. Also identify where citations are needed but missing.

${projectContext}

TEXT:
---
${editorText}
---

1. Format existing citations to ${this.currentCitationStyle}
2. Mark where citations are needed with [CITATION NEEDED: description]
3. Provide the corrected text
4. List all formatted references at the end`,

      academic_tone: `Rewrite the following ${sectionLabel} to use formal academic tone appropriate for peer-reviewed journals. Remove informal language, personal pronouns (unless methodology), and colloquialisms.

ORIGINAL:
---
${editorText}
---

Provide the REWRITTEN VERSION with academic tone, then note the key tone changes made.`,

      checklist: `Provide a detailed quality checklist for the ${sectionLabel} section of a research paper.

${projectContext}

Review the provided text against the checklist:
---
${editorText || '(No text provided — provide general checklist)'}
---

Format as:
### ${sectionLabel} Checklist

For each item, mark ✅ (present & good), ⚠️ (present but needs work), or ❌ (missing/problematic):

Cover all critical elements that reviewers and editors look for in this section.`
    };

    const prompt = prompts[action];
    if (!prompt) return;

    // Loading state
    feedbackEl.innerHTML = `
      <div class="analyzing-indicator">
        <div class="analysis-spinner"></div>
        <p>AI is ${action === 'generate' ? 'generating' : 'analyzing'} your text...</p>
      </div>`;

    // Highlight active button
    document.querySelectorAll('.writing-action-btn').forEach(b => b.classList.remove('action-active'));
    document.querySelector(`.writing-action-btn[data-action="${action}"]`)?.classList.add('action-active');

    try {
      let fullText = '';
      await GeminiClient.generate(
        prompt,
        null,
        AppState.settings.webSearch && ['feedback', 'generate'].includes(action),
        (chunk, full) => {
          fullText = full;
          feedbackEl.innerHTML = this._renderMarkdown(full);
        }
      );

      // If generate/improve/expand/simplify/academic_tone: offer to replace editor content
      if (['improve', 'expand', 'simplify', 'generate', 'academic_tone'].includes(action)) {
        feedbackEl.innerHTML = this._renderMarkdown(fullText) + `
          <div class="apply-to-editor-bar">
            <p>Apply this to your editor?</p>
            <button class="btn btn-primary btn-sm apply-btn">✓ Apply to Editor</button>
          </div>`;
        feedbackEl.querySelector('.apply-btn')?.addEventListener('click', () => {
          // Extract the text content (strip markdown HTML)
          const temp = document.createElement('div');
          temp.innerHTML = this._renderMarkdown(fullText);
          document.getElementById('writing-editor-textarea').value = temp.textContent || fullText;
          this._updateWordCount();
          App.showToast('Applied to editor!', 'success');
        });
      }

    } catch (err) {
      feedbackEl.innerHTML = `<p class="error-text">❌ Error: ${err.message}</p>`;
      App.showToast(`Error: ${err.message}`, 'error');
    } finally {
      document.querySelectorAll('.writing-action-btn').forEach(b => b.classList.remove('action-active'));
    }
  },

  _renderMarkdown(text) {
    try {
      return DOMPurify.sanitize(marked.parse(text || '', { breaks: true }));
    } catch { return text || ''; }
  }
};
