/**
 * state.js — Application State Manager
 * Centralized state with localStorage persistence
 */

const AppState = {
  // ── Data ──────────────────────────────────────
  projects: [],
  currentProjectId: null,
  chatHistory: [],        // [{role, content, pdfText?, timestamp}]
  savedQuestions: [],     // [{id, question, topic, feasibility, savedAt}]

  settings: {
    apiKey: '',          // Gemini direct key
    openrouterKey: '',   // OpenRouter key
    model: 'openrouter/auto',
    provider: 'openrouter',
    webSearch: false,
    streaming: true
  },

  // ── Computed ──────────────────────────────────
  get currentProject() {
    return this.projects.find(p => p.id === this.currentProjectId) || null;
  },

  // ── Project CRUD ──────────────────────────────
  createProject(data) {
    const project = {
      id: this._genId('proj'),
      title: data.title || 'Untitled Project',
      question: data.question || '',
      field: data.field || '',
      stage: data.stage || 'planning',
      tags: data.tags || [],
      deadline: data.deadline || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      papers: [],
      tasks: [],
      questions: [],
      notes: ''
    };
    this.projects.push(project);
    this.currentProjectId = project.id;
    this.save();
    return project;
  },

  updateProject(id, data) {
    const idx = this.projects.findIndex(p => p.id === id);
    if (idx === -1) return null;
    this.projects[idx] = {
      ...this.projects[idx],
      ...data,
      updatedAt: new Date().toISOString()
    };
    this.save();
    return this.projects[idx];
  },

  deleteProject(id) {
    this.projects = this.projects.filter(p => p.id !== id);
    if (this.currentProjectId === id) {
      this.currentProjectId = this.projects.length ? this.projects[0].id : null;
    }
    this.save();
  },

  setCurrentProject(id) {
    this.currentProjectId = id;
    this.save();
  },

  // ── Papers (per project) ──────────────────────
  addPaper(projectId, paper) {
    const proj = this.projects.find(p => p.id === projectId);
    if (!proj) return null;
    const entry = {
      id: this._genId('paper'),
      title: paper.title || 'Untitled Paper',
      abstract: paper.abstract || '',
      analysis: paper.analysis || '',
      source: paper.source || 'manual',
      addedAt: new Date().toISOString()
    };
    proj.papers.push(entry);
    proj.updatedAt = new Date().toISOString();
    this.save();
    return entry;
  },

  deletePaper(projectId, paperId) {
    const proj = this.projects.find(p => p.id === projectId);
    if (!proj) return;
    proj.papers = proj.papers.filter(p => p.id !== paperId);
    proj.updatedAt = new Date().toISOString();
    this.save();
  },

  // ── Tasks (per project) ───────────────────────
  addTask(projectId, task) {
    const proj = this.projects.find(p => p.id === projectId);
    if (!proj) return null;
    const entry = {
      id: this._genId('task'),
      title: task.title || 'New Task',
      description: task.description || '',
      status: task.status || 'todo',
      priority: task.priority || 'medium',
      dueDate: task.dueDate || '',
      createdAt: new Date().toISOString()
    };
    proj.tasks.push(entry);
    proj.updatedAt = new Date().toISOString();
    this.save();
    return entry;
  },

  updateTask(projectId, taskId, updates) {
    const proj = this.projects.find(p => p.id === projectId);
    if (!proj) return;
    const idx = proj.tasks.findIndex(t => t.id === taskId);
    if (idx === -1) return;
    proj.tasks[idx] = { ...proj.tasks[idx], ...updates };
    proj.updatedAt = new Date().toISOString();
    this.save();
  },

  deleteTask(projectId, taskId) {
    const proj = this.projects.find(p => p.id === projectId);
    if (!proj) return;
    proj.tasks = proj.tasks.filter(t => t.id !== taskId);
    proj.updatedAt = new Date().toISOString();
    this.save();
  },

  // ── Global Saved Questions ────────────────────
  addSavedQuestion(questionData) {
    const entry = {
      id: this._genId('q'),
      question: questionData.question,
      topic: questionData.topic || '',
      feasibility: questionData.feasibility || '',
      methodology: questionData.methodology || '',
      projectId: this.currentProjectId || null,
      savedAt: new Date().toISOString()
    };
    this.savedQuestions.push(entry);
    this.save();
    return entry;
  },

  deleteSavedQuestion(id) {
    this.savedQuestions = this.savedQuestions.filter(q => q.id !== id);
    this.save();
  },

  // ── Chat ─────────────────────────────────────
  addChatMessage(role, content, pdfText = null, pdfName = null) {
    const msg = {
      id: this._genId('msg'),
      role,
      content,
      timestamp: new Date().toISOString()
    };
    if (pdfText) msg.pdfText = pdfText;
    if (pdfName) msg.pdfName = pdfName;
    this.chatHistory.push(msg);
    // Keep last 50 messages to avoid token limits
    if (this.chatHistory.length > 50) {
      this.chatHistory = this.chatHistory.slice(-50);
    }
    this.save();
    return msg;
  },

  clearChat() {
    this.chatHistory = [];
    this.save();
  },

  // ── Settings ─────────────────────────────────
  saveSettings(settings) {
    this.settings = { ...this.settings, ...settings };
    const key = this.settings.provider === 'openrouter'
      ? this.settings.openrouterKey
      : this.settings.apiKey;
    GeminiClient.setConfig(
      key,
      this.settings.model,
      this.settings.provider,
      this.settings.webSearch,
      this.settings.streaming
    );
    this.save();
  },

  // ── Persistence ───────────────────────────────
  save() {
    try {
      const data = {
        projects: this.projects,
        currentProjectId: this.currentProjectId,
        chatHistory: this.chatHistory,
        savedQuestions: this.savedQuestions,
        settings: this.settings
      };
      localStorage.setItem('researchai_v2', JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save state:', e);
    }
  },

  load() {
    try {
      const raw = localStorage.getItem('researchai_v2');
      if (!raw) return false;
      const data = JSON.parse(raw);
      this.projects = data.projects || [];
      this.currentProjectId = data.currentProjectId || null;
      this.chatHistory = data.chatHistory || [];
      this.savedQuestions = data.savedQuestions || [];
      this.settings = { ...this.settings, ...data.settings };
      return true;
    } catch (e) {
      console.warn('Failed to load state:', e);
      return false;
    }
  },

  clearAll() {
    this.projects = [];
    this.currentProjectId = null;
    this.chatHistory = [];
    this.savedQuestions = [];
    this.settings = {
      apiKey: '',
      model: 'gemini-2.0-flash',
      webSearch: true,
      streaming: true
    };
    localStorage.removeItem('researchai_v2');
  },

  // ── Utilities ─────────────────────────────────
  _genId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  },

  /** Format date nicely */
  formatDate(isoString) {
    if (!isoString) return '';
    return new Date(isoString).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
  },

  /** Stage metadata */
  STAGES: [
    { key: 'planning', label: '🗺️ Planning', color: '#94A3B8' },
    { key: 'literature', label: '📚 Literature', color: '#60A5FA' },
    { key: 'data', label: '📊 Data Collection', color: '#F59E0B' },
    { key: 'analysis', label: '🔬 Analysis', color: '#A78BFA' },
    { key: 'writing', label: '✍️ Writing', color: '#34D399' },
    { key: 'submitted', label: '🎓 Submitted', color: '#06B6D4' }
  ],

  getStageIndex(stageKey) {
    return this.STAGES.findIndex(s => s.key === stageKey);
  }
};
