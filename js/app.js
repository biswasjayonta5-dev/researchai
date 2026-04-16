/**
 * app.js — Main Application Controller
 */

const App = {
  currentPanel: 'chat',
  _activeProvider: 'openrouter',

  init() {
    AppState.load();

    // Apply saved settings to GeminiClient
    const s = AppState.settings;
    const key = s.provider === 'openrouter' ? s.openrouterKey : s.apiKey;
    GeminiClient.setConfig(key, s.model, s.provider || 'openrouter', s.webSearch, s.streaming);

    // Init components
    ChatComponent.init();
    DashboardComponent.init();
    LiteratureComponent.init();
    TasksComponent.init();
    WritingComponent.init();
    QuestionsComponent.init();

    // Wire UI
    this._initNavigation();
    this._initSettingsModal();
    this._initProjectModal();
    this._updateApiStatus();

    // Restore last panel
    if (AppState.settings.lastPanel) {
      this.switchPanel(AppState.settings.lastPanel);
    }

    console.log('🔬 ResearchAI initialized!');
  },

  // ── Navigation ─────────────────────────────────────────
  _initNavigation() {
    document.querySelectorAll('.nav-item[data-panel]').forEach(btn => {
      btn.addEventListener('click', () => this.switchPanel(btn.dataset.panel));
    });
  },

  switchPanel(panelId) {
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    const target = document.getElementById(`panel-${panelId}`);
    if (target) {
      target.classList.add('active');
      target.style.opacity = '0';
      requestAnimationFrame(() => {
        target.style.transition = 'opacity 0.25s ease';
        target.style.opacity = '1';
      });
    }
    document.querySelectorAll('.nav-item[data-panel]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.panel === panelId);
    });
    this.currentPanel = panelId;
    AppState.settings.lastPanel = panelId;
    AppState.save();

    if (panelId === 'dashboard')  DashboardComponent.render();
    if (panelId === 'literature') LiteratureComponent.render();
    if (panelId === 'tasks')      TasksComponent.render();
    if (panelId === 'questions')  QuestionsComponent.renderSavedQuestions();
  },

  // ── Settings Modal ─────────────────────────────────────
  _initSettingsModal() {
    document.getElementById('settings-btn').addEventListener('click', () => {
      this._populateSettings();
      this.openModal('settings-modal');
    });

    document.getElementById('close-settings').addEventListener('click',  () => this.closeModal('settings-modal'));
    document.getElementById('cancel-settings').addEventListener('click', () => this.closeModal('settings-modal'));
    document.getElementById('save-settings').addEventListener('click',   () => this._saveSettings());

    // Provider tab switching
    document.querySelectorAll('.provider-tab').forEach(btn => {
      btn.addEventListener('click', () => this._switchProviderTab(btn.dataset.provider));
    });

    // Toggle key visibility — Gemini key
    document.getElementById('toggle-api-key')?.addEventListener('click', () => {
      const inp = document.getElementById('api-key-input');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    // Toggle key visibility — OpenRouter key
    document.getElementById('toggle-or-key')?.addEventListener('click', () => {
      const inp = document.getElementById('openrouter-key-input');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    // Clear all data
    document.getElementById('clear-all-data-btn').addEventListener('click', () => {
      if (confirm('⚠️ This will permanently delete ALL your projects, tasks, papers, chat history, and settings. Are you sure?')) {
        const saved = {
          apiKey: AppState.settings.apiKey,
          openrouterKey: AppState.settings.openrouterKey,
          provider: AppState.settings.provider
        };
        AppState.clearAll();
        Object.assign(AppState.settings, saved);
        AppState.save();
        location.reload();
      }
    });

    // Backdrop click
    document.getElementById('settings-modal').addEventListener('click', (e) => {
      if (e.target.id === 'settings-modal') this.closeModal('settings-modal');
    });
  },

  _switchProviderTab(provider) {
    this._activeProvider = provider;

    // Update tab buttons
    document.querySelectorAll('.provider-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.provider === provider);
    });

    // Show/hide panels
    document.getElementById('provider-openrouter').classList.toggle('hidden', provider !== 'openrouter');
    document.getElementById('provider-gemini').classList.toggle('hidden', provider !== 'gemini');
  },

  _populateSettings() {
    const s = AppState.settings;
    this._activeProvider = s.provider || 'openrouter';

    // Switch to correct tab
    this._switchProviderTab(this._activeProvider);

    // Populate fields
    document.getElementById('api-key-input').value           = s.apiKey || '';
    document.getElementById('openrouter-key-input').value    = s.openrouterKey || '';
    document.getElementById('model-select').value            = s.provider === 'gemini' ? (s.model || 'gemini-2.0-flash') : 'gemini-2.0-flash';
    document.getElementById('openrouter-model-select').value = s.provider === 'openrouter' ? (s.model || 'google/gemini-2.0-flash-exp:free') : 'google/gemini-2.0-flash-exp:free';
    document.getElementById('web-search-toggle').checked     = s.webSearch !== false;
    document.getElementById('stream-toggle').checked         = s.streaming !== false;
  },

  _saveSettings() {
    const provider   = this._activeProvider;
    const streaming  = document.getElementById('stream-toggle').checked;
    const webSearch  = document.getElementById('web-search-toggle')?.checked || false;
    const apiKey     = document.getElementById('api-key-input').value.trim();
    const orKey      = document.getElementById('openrouter-key-input').value.trim();
    const model      = provider === 'openrouter'
      ? document.getElementById('openrouter-model-select').value
      : document.getElementById('model-select').value;

    AppState.saveSettings({ apiKey, openrouterKey: orKey, model, provider, webSearch, streaming });
    this.closeModal('settings-modal');
    this._updateApiStatus();
    this.showToast('Settings saved! ✅', 'success');
    ChatComponent._updateSearchPill();
  },

  _updateApiStatus() {
    const s      = AppState.settings;
    const hasKey = s.provider === 'openrouter' ? !!s.openrouterKey : !!s.apiKey;
    const dot    = document.querySelector('#api-status-badge .status-dot');
    const text   = document.getElementById('api-status-text');
    if (dot)  dot.className = `status-dot ${hasKey ? 'connected' : 'disconnected'}`;
    if (text) text.textContent = hasKey
      ? (s.provider === 'openrouter' ? 'OpenRouter ✓' : 'Gemini ✓')
      : 'Not Connected';
  },

  // ── Project Modal ──────────────────────────────────────
  openProjectModal() {
    ['project-title','project-question','project-tags','project-deadline'].forEach(id => {
      document.getElementById(id).value = '';
    });
    document.getElementById('project-field').value = '';
    document.getElementById('project-stage').value = 'planning';
    this.openModal('project-modal');
  },

  _initProjectModal() {
    document.getElementById('close-project-modal').addEventListener('click', () => this.closeModal('project-modal'));
    document.getElementById('cancel-project').addEventListener('click',      () => this.closeModal('project-modal'));
    document.getElementById('create-project-btn').addEventListener('click',  () => this._createProject());
    document.getElementById('project-title').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._createProject();
    });
    document.getElementById('project-modal').addEventListener('click', (e) => {
      if (e.target.id === 'project-modal') this.closeModal('project-modal');
    });
    document.getElementById('task-modal').addEventListener('click', (e) => {
      if (e.target.id === 'task-modal') this.closeModal('task-modal');
    });
  },

  _createProject() {
    const title = document.getElementById('project-title').value.trim();
    if (!title) {
      this.showToast('Please enter a project title', 'error');
      document.getElementById('project-title').focus();
      return;
    }
    const tagsRaw = document.getElementById('project-tags').value;
    const tags    = tagsRaw ? tagsRaw.split(',').map(t => t.trim()).filter(Boolean) : [];
    const project = AppState.createProject({
      title,
      question: document.getElementById('project-question').value.trim(),
      field:    document.getElementById('project-field').value,
      stage:    document.getElementById('project-stage').value,
      tags,
      deadline: document.getElementById('project-deadline').value
    });
    this.closeModal('project-modal');
    DashboardComponent.render();
    this.showToast(`Project "${project.title}" created!`, 'success');
    this.switchPanel('dashboard');
  },

  // ── Modal Utils ────────────────────────────────────────
  openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(() => { el.querySelector('input, textarea, select')?.focus(); }, 100);
  },

  closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('hidden');
    document.body.style.overflow = '';
  },

  // ── Toast ──────────────────────────────────────────────
  _toastTimer: null,
  showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    document.getElementById('toast-icon').textContent    = icons[type] || '✅';
    document.getElementById('toast-message').textContent = message;
    toast.className = `toast toast-${type}`;
    toast.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.add('hidden'), 3500);
  },

  // ── Keyboard Shortcuts ─────────────────────────────────
  _initKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['settings-modal','project-modal','task-modal'].forEach(id => this.closeModal(id));
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        this.switchPanel('chat');
        document.getElementById('chat-input')?.focus();
      }
    });
  }
};

document.addEventListener('DOMContentLoaded', () => {
  App._initKeyboardShortcuts();
  App.init();
});
