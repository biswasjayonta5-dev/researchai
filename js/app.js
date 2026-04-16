/**
 * app.js — Main Application Controller
 */

const App = {
  currentPanel: 'chat',

  init() {
    AppState.load();

    // Apply saved settings to GeminiClient
    const s = AppState.settings;
    GeminiClient.setConfig(s.openrouterKey, s.model, 'openrouter', false, s.streaming);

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

    // Toggle key visibility
    document.getElementById('toggle-or-key')?.addEventListener('click', () => {
      const inp = document.getElementById('openrouter-key-input');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    // Clear all data
    document.getElementById('clear-all-data-btn').addEventListener('click', () => {
      if (confirm('⚠️ This will permanently delete ALL your projects, tasks, papers, chat history, and settings. Are you sure?')) {
        const savedKey = AppState.settings.openrouterKey;
        AppState.clearAll();
        AppState.settings.openrouterKey = savedKey;
        AppState.save();
        location.reload();
      }
    });

    // Backdrop click
    document.getElementById('settings-modal').addEventListener('click', (e) => {
      if (e.target.id === 'settings-modal') this.closeModal('settings-modal');
    });
  },

  _populateSettings() {
    const s = AppState.settings;
    document.getElementById('openrouter-key-input').value    = s.openrouterKey || '';
    document.getElementById('openrouter-model-select').value = s.model || 'openrouter/auto';
    document.getElementById('stream-toggle').checked         = s.streaming !== false;
  },

  _saveSettings() {
    const orKey    = document.getElementById('openrouter-key-input').value.trim();
    const model    = document.getElementById('openrouter-model-select').value;
    const streaming = document.getElementById('stream-toggle').checked;
    AppState.saveSettings({ openrouterKey: orKey, model, provider: 'openrouter', webSearch: false, streaming });
    this.closeModal('settings-modal');
    this._updateApiStatus();
    this.showToast('Settings saved! ✅', 'success');
    ChatComponent._updateSearchPill();
  },

  _updateApiStatus() {
    const hasKey = !!AppState.settings.openrouterKey;
    const dot    = document.querySelector('#api-status-badge .status-dot');
    const text   = document.getElementById('api-status-text');
    if (dot)  dot.className = `status-dot ${hasKey ? 'connected' : 'disconnected'}`;
    if (text) text.textContent = hasKey ? 'OpenRouter ✓' : 'Not Connected';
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
