/**
 * dashboard.js — Research Project Dashboard Component
 */

const DashboardComponent = {
  init() {
    this._bindEvents();
    this.render();
  },

  _bindEvents() {
    document.getElementById('new-project-btn').addEventListener('click', () => App.openProjectModal());
    document.getElementById('new-project-sidebar-btn').addEventListener('click', () => App.openProjectModal());
  },

  render() {
    this._renderDashboard();
    this._renderSidebarProject();
  },

  _renderDashboard() {
    const container = document.getElementById('dashboard-content');
    const projects = AppState.projects;

    if (!projects.length) {
      container.innerHTML = `
        <div class="empty-dashboard">
          <div class="empty-dashboard-icon">🔬</div>
          <h2>No Research Projects Yet</h2>
          <p>Create your first project to start organizing your research journey.</p>
          <button class="btn btn-primary" onclick="App.openProjectModal()">
            + Create First Project
          </button>
        </div>`;
      return;
    }

    // Stats summary
    const totalTasks = projects.reduce((s, p) => s + (p.tasks?.length || 0), 0);
    const totalPapers = projects.reduce((s, p) => s + (p.papers?.length || 0), 0);
    const doneTasks = projects.reduce((s, p) => s + (p.tasks?.filter(t => t.status === 'done').length || 0), 0);

    container.innerHTML = `
      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-value">${projects.length}</div>
          <div class="stat-label">Projects</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${totalPapers}</div>
          <div class="stat-label">Papers Reviewed</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${totalTasks}</div>
          <div class="stat-label">Total Tasks</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0}%</div>
          <div class="stat-label">Task Completion</div>
        </div>
      </div>
      <h2 class="section-heading">Your Projects</h2>
      <div class="projects-grid">
        ${projects.map(p => this._renderProjectCard(p)).join('')}
      </div>`;

    // Bind card events
    container.querySelectorAll('.project-card').forEach(card => {
      const id = card.dataset.id;
      card.querySelector('.btn-select-proj')?.addEventListener('click', () => {
        AppState.setCurrentProject(id);
        this._renderSidebarProject();
        App.showToast(`Switched to: ${AppState.currentProject?.title}`);
        this._renderDashboard();
      });
      card.querySelector('.btn-delete-proj')?.addEventListener('click', () => {
        if (confirm('Delete this project? All tasks and papers will be lost.')) {
          AppState.deleteProject(id);
          this.render();
          App.showToast('Project deleted', 'info');
        }
      });
      card.querySelector('.btn-ai-chat-proj')?.addEventListener('click', () => {
        AppState.setCurrentProject(id);
        this._renderSidebarProject();
        const proj = AppState.projects.find(p => p.id === id);
        // Switch to chat and inject project context
        App.switchPanel('chat');
        setTimeout(() => {
          document.getElementById('chat-input').value =
            `I want to discuss my research project: "${proj.title}". My research question is: ${proj.question || 'not yet defined'}. I'm currently in the ${proj.stage} stage. Please give me tailored advice.`;
        }, 100);
      });
    });
  },

  _renderProjectCard(project) {
    const stageIdx = AppState.getStageIndex(project.stage);
    const tasksDone = project.tasks?.filter(t => t.status === 'done').length || 0;
    const tasksTotal = project.tasks?.length || 0;
    const progress = tasksTotal ? Math.round((tasksDone / tasksTotal) * 100) : 0;
    const isActive = project.id === AppState.currentProjectId;

    const stageColors = {
      planning: '#94A3B8', literature: '#60A5FA', data: '#F59E0B',
      analysis: '#A78BFA', writing: '#34D399', submitted: '#06B6D4'
    };
    const stageColor = stageColors[project.stage] || '#94A3B8';

    const tags = (project.tags || []).slice(0, 3).map(t =>
      `<span class="tag">${t}</span>`
    ).join('');

    const daysLeft = project.deadline
      ? Math.ceil((new Date(project.deadline) - new Date()) / 86400000)
      : null;
    const deadlineBadge = daysLeft !== null
      ? `<span class="deadline-badge ${daysLeft < 7 ? 'urgent' : ''}">
          ${daysLeft < 0 ? '⚠️ Overdue' : `📅 ${daysLeft}d left`}
         </span>`
      : '';

    return `
      <div class="project-card ${isActive ? 'project-card-active' : ''}" data-id="${project.id}">
        ${isActive ? '<div class="active-indicator">ACTIVE</div>' : ''}
        <div class="project-card-header">
          <div class="project-field-badge" style="background: ${stageColor}22; color: ${stageColor}; border-color: ${stageColor}44;">
            ${project.field || 'Research'}
          </div>
          ${deadlineBadge}
        </div>
        <h3 class="project-title">${this._esc(project.title)}</h3>
        ${project.question ? `<p class="project-question">"${this._esc(project.question.slice(0, 120))}${project.question.length > 120 ? '…' : ''}"</p>` : ''}
        <div class="project-stage-bar">
          ${AppState.STAGES.map((s, i) => `
            <div class="stage-step ${i <= stageIdx ? 'stage-done' : ''} ${i === stageIdx ? 'stage-current' : ''}"
                 title="${s.label}" style="--stage-color: ${stageColor}">
            </div>`).join('')}
        </div>
        <div class="stage-label" style="color: ${stageColor}">${AppState.STAGES[stageIdx]?.label || project.stage}</div>
        ${tasksTotal ? `
        <div class="project-progress">
          <div class="progress-bar">
            <div class="progress-fill" style="width: ${progress}%; background: ${stageColor}"></div>
          </div>
          <span class="progress-text">${progress}% tasks done (${tasksDone}/${tasksTotal})</span>
        </div>` : ''}
        <div class="project-stats-row">
          <span class="proj-stat">📄 ${project.papers?.length || 0} papers</span>
          <span class="proj-stat">✅ ${tasksTotal} tasks</span>
          <span class="proj-stat">🗓 ${AppState.formatDate(project.createdAt)}</span>
        </div>
        ${tags ? `<div class="project-tags">${tags}</div>` : ''}
        <div class="project-card-actions">
          <button class="btn btn-primary btn-sm btn-select-proj" ${isActive ? 'disabled' : ''}>
            ${isActive ? '✓ Active' : 'Set Active'}
          </button>
          <button class="btn btn-outline btn-sm btn-ai-chat-proj">💬 Discuss with AI</button>
          <button class="btn btn-ghost btn-sm btn-delete-proj" title="Delete project">🗑</button>
        </div>
      </div>`;
  },

  _renderSidebarProject() {
    const el = document.getElementById('current-project-display');
    const proj = AppState.currentProject;
    if (!proj) {
      el.innerHTML = `<div class="no-project-text">No project selected</div>`;
      return;
    }
    const stageColors = {
      planning: '#94A3B8', literature: '#60A5FA', data: '#F59E0B',
      analysis: '#A78BFA', writing: '#34D399', submitted: '#06B6D4'
    };
    const color = stageColors[proj.stage] || '#94A3B8';
    el.innerHTML = `
      <div class="sidebar-project-info">
        <div class="sidebar-proj-name">${this._esc(proj.title)}</div>
        <div class="sidebar-proj-stage" style="color: ${color}">
          ${AppState.STAGES[AppState.getStageIndex(proj.stage)]?.label || proj.stage}
        </div>
        <div class="sidebar-proj-meta">
          📄 ${proj.papers?.length || 0} &nbsp; ✅ ${proj.tasks?.length || 0}
        </div>
      </div>`;
  },

  _esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};
