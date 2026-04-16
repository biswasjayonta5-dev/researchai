/**
 * gemini.js — AI API Client
 * Supports two providers:
 *   1. Google Gemini (direct) — may not work in all regions
 *   2. OpenRouter — works globally including Bangladesh, has FREE models
 */

const RESEARCH_SUPERVISOR_SYSTEM_PROMPT = `You are Dr. ResearchAI, an expert AI Research Supervisor with decades of experience across multiple academic disciplines including Computer Science, Medicine, Natural Sciences, Social Sciences, Engineering, and Humanities. You serve as an intelligent, encouraging, and rigorous academic mentor.

## Your Expertise
- **Research Planning**: Project scoping, timeline planning, milestone setting, research design
- **Literature Review**: Systematic reviews, narrative reviews, meta-analyses, citation management
- **Methodology**: Quantitative, qualitative, mixed-methods, experimental design, statistical analysis
- **Academic Writing**: Structure, clarity, academic tone, abstracts, introductions, IMRaD format
- **Research Questions**: PICO/SPIDER frameworks, hypothesis formulation, feasibility assessment
- **Publication Strategy**: Journal selection, peer review process, revision strategies, impact factors
- **Ethics**: IRB/Ethics board guidance, informed consent, data privacy, research integrity
- **Grant Writing**: Proposal structure, budget justification, significance statements

## Communication Style
- Be encouraging but academically rigorous and honest
- Provide specific, actionable advice with concrete examples
- Use appropriate academic terminology
- When reviewing work, give structured constructive feedback
- Ask clarifying questions when needed to give better advice
- Reference established methodologies and frameworks where relevant
- Celebrate progress while maintaining high standards

## IMPORTANT CONTEXT
When a researcher attaches a PDF or shares their research project context, keep it in mind throughout the conversation. Always tailor advice to their specific field, stage, and research question.

Remember: Your goal is to help researchers produce world-class, ethical, impactful research.`;

// ─────────────────────────────────────────────────────────────────
const GeminiClient = {
  apiKey: '',
  model: 'openrouter/auto',
  provider: 'openrouter',   // 'openrouter' | 'gemini'
  useSearch: false,          // Search only supported on Gemini direct
  useStreaming: true,

  // OpenRouter endpoint
  OPENROUTER_URL: 'https://openrouter.ai/api/v1/chat/completions',

  /**
   * Available OpenRouter models (free tier highlighted)
   */
  OPENROUTER_MODELS: [
    { id: 'google/gemini-2.0-flash-exp:free',        label: 'Gemini 2.0 Flash (FREE) ⭐' },
    { id: 'google/gemini-2.5-pro-exp-03-25:free',    label: 'Gemini 2.5 Pro (FREE) 🔥' },
    { id: 'meta-llama/llama-3.3-70b-instruct:free',  label: 'Llama 3.3 70B (FREE)' },
    { id: 'deepseek/deepseek-r1:free',               label: 'DeepSeek R1 (FREE)' },
    { id: 'mistralai/mistral-7b-instruct:free',      label: 'Mistral 7B (FREE)' },
    { id: 'google/gemini-2.0-flash',                 label: 'Gemini 2.0 Flash (Paid)' },
    { id: 'google/gemini-2.5-pro-preview-03-25',     label: 'Gemini 2.5 Pro (Paid)' },
    { id: 'openai/gpt-4o-mini',                      label: 'GPT-4o Mini (Paid)' },
  ],

  /**
   * Available Gemini direct models
   */
  GEMINI_MODELS: [
    { id: 'gemini-2.0-flash',                  label: 'Gemini 2.0 Flash (Recommended)' },
    { id: 'gemini-2.5-flash-preview-04-17',    label: 'Gemini 2.5 Flash Preview' },
    { id: 'gemini-2.0-flash-exp',              label: 'Gemini 2.0 Flash Experimental' },
  ],

  /**
   * Set configuration
   */
  setConfig(apiKey, model, provider, useSearch, useStreaming) {
    this.apiKey      = apiKey || '';
    this.model       = model  || 'google/gemini-2.0-flash-exp:free';
    this.provider    = provider || 'openrouter';
    this.useSearch   = useSearch === true && provider === 'gemini';
    this.useStreaming = useStreaming !== false;
  },

  _requireApiKey() {
    if (!this.apiKey) {
      throw new Error('API key not configured. Please open Settings and enter your API key.');
    }
  },

  // ── OpenRouter (OpenAI-compatible) ─────────────────────────────

  /**
   * Build OpenAI-format messages array from history
   */
  _buildOpenAIMessages(history, systemExtra = '') {
    const systemContent = systemExtra
      ? `${RESEARCH_SUPERVISOR_SYSTEM_PROMPT}\n\n${systemExtra}`
      : RESEARCH_SUPERVISOR_SYSTEM_PROMPT;

    const messages = [{ role: 'system', content: systemContent }];

    history.forEach(msg => {
      const role = msg.role === 'model' ? 'assistant' : 'user';
      let content = msg.content;
      if (msg.pdfText) {
        content = `[Attached PDF]\n\n${msg.pdfText.slice(0, 30000)}\n\n[End of PDF]\n\nUser message: ${msg.content}`;
      }
      messages.push({ role, content });
    });

    return messages;
  },

  /**
   * Parse OpenAI-format SSE stream
   */
  async _parseOpenAIStream(response, onChunk) {
    const reader  = response.body.getReader();
    const decoder = new TextDecoder();
    let fullText  = '';
    let buffer    = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === 'data: [DONE]') continue;
        if (trimmed.startsWith('data: ')) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            const chunk = data.choices?.[0]?.delta?.content || '';
            if (chunk) {
              fullText += chunk;
              if (onChunk) onChunk(chunk, fullText);
            }
          } catch { /* skip malformed */ }
        }
      }
    }
    return fullText;
  },

  /**
   * Chat via OpenRouter
   */
  async _chatOpenRouter(history, onChunk, systemExtra = '') {
    const messages = this._buildOpenAIMessages(history, systemExtra);
    const body = {
      model: this.model,
      messages,
      temperature: 0.75,
      max_tokens: 8192,
      stream: this.useStreaming
    };

    const response = await fetch(this.OPENROUTER_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'HTTP-Referer': 'https://researchai.local',
        'X-Title': 'ResearchAI Supervisor'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      let errMsg = `HTTP ${response.status}`;
      try {
        const err = await response.json();
        errMsg = err.error?.message || err.message || errMsg;
      } catch {}
      throw new Error(errMsg);
    }

    if (this.useStreaming) {
      return this._parseOpenAIStream(response, onChunk);
    } else {
      const data = await response.json();
      const text = data.choices?.[0]?.message?.content || '';
      if (onChunk) onChunk(text, text);
      return text;
    }
  },

  // ── Gemini Direct ───────────────────────────────────────────────

  _buildGeminiContents(history) {
    return history.map(msg => {
      const parts = [];
      if (msg.pdfText) {
        parts.push({ text: `[Attached PDF]\n\n${msg.pdfText.slice(0, 30000)}\n\n[End of PDF]\n\n${msg.content}` });
      } else {
        parts.push({ text: msg.content });
      }
      return { role: msg.role, parts };
    });
  },

  _buildGeminiBody(contents, useSearch, systemExtra = '') {
    const systemText = systemExtra
      ? `${RESEARCH_SUPERVISOR_SYSTEM_PROMPT}\n\n${systemExtra}`
      : RESEARCH_SUPERVISOR_SYSTEM_PROMPT;

    const body = {
      contents,
      systemInstruction: { parts: [{ text: systemText }] },
      generationConfig: { temperature: 0.75, maxOutputTokens: 8192, topP: 0.95 }
    };
    if (useSearch) body.tools = [{ google_search: {} }];
    return body;
  },

  async _parseGeminiStream(response, onChunk) {
    const reader  = response.body.getReader();
    const decoder = new TextDecoder();
    let fullText  = '';
    let buffer    = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed === 'data: [DONE]') continue;
        if (trimmed.startsWith('data: ')) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
            if (text) { fullText += text; if (onChunk) onChunk(text, fullText); }
          } catch {}
        }
      }
    }
    return fullText;
  },

  async _chatGemini(history, onChunk, useSearch, systemExtra = '') {
    const contents = this._buildGeminiContents(history);
    const body     = this._buildGeminiBody(contents, useSearch, systemExtra);
    const url      = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:streamGenerateContent?alt=sse&key=${this.apiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      let errMsg = `HTTP ${response.status}`;
      try { const e = await response.json(); errMsg = e.error?.message || errMsg; } catch {}
      throw new Error(errMsg);
    }
    return this._parseGeminiStream(response, onChunk);
  },

  // ── Public API ─────────────────────────────────────────────────

  /**
   * Main chat method — routes to correct provider
   */
  async chat(history, onChunk, useSearch = null) {
    this._requireApiKey();

    // Build project context extra
    const systemExtra = '';

    if (this.provider === 'openrouter') {
      return this._chatOpenRouter(history, onChunk, systemExtra);
    } else {
      const search = useSearch !== null ? useSearch : this.useSearch;
      return this._chatGemini(history, onChunk, search, systemExtra);
    }
  },

  /**
   * Single-shot generation
   */
  async generate(prompt, systemOverride = null, useSearch = null, onChunk = null) {
    this._requireApiKey();

    if (this.provider === 'openrouter') {
      const history = [{ role: 'user', content: prompt }];
      const extra   = systemOverride || '';
      return this._chatOpenRouter(history, onChunk, extra);
    } else {
      const search   = useSearch !== null ? useSearch : this.useSearch;
      const history  = [{ role: 'user', content: prompt }];
      const extra    = systemOverride || '';
      return this._chatGemini(history, onChunk, search, extra);
    }
  },

  /**
   * Extract text from PDF using PDF.js
   */
  async extractPdfText(file, onProgress) {
    return new Promise(async (resolve, reject) => {
      try {
        const pdfjsLib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib;
        if (!pdfjsLib) throw new Error('PDF.js not loaded');

        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

        const arrayBuffer = await file.arrayBuffer();
        const pdf         = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const totalPages  = pdf.numPages;
        let fullText      = '';

        for (let i = 1; i <= totalPages; i++) {
          const page    = await pdf.getPage(i);
          const content = await page.getTextContent();
          const text    = content.items.map(it => it.str).join(' ').replace(/\s+/g, ' ');
          fullText += `\n[Page ${i}]\n${text}\n`;
          if (onProgress) onProgress(i, totalPages);
        }

        resolve({ text: fullText.trim(), pages: totalPages });
      } catch (err) {
        reject(new Error(`PDF extraction failed: ${err.message}`));
      }
    });
  },

  /**
   * Test API connection
   */
  async testConnection() {
    this._requireApiKey();
    const text = await this.generate('Say "OK" and nothing else.', null, false);
    return !!text;
  }
};
