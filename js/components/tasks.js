/**
 * tasks.js — Kanban Task Manager Component
 */

const TasksComponent = {
  _pendingStatus: 'todo',

  init() {
    this._bindEvents();
    this.render();
  },

  _bindEvents() {
    // Main add task button
    document.getElementById('add-task-btn').addEventListener('click', () => {
      this._pendingStatus = 'todo';
      document.getElementById('task-status-input').value = 'todo';
      App.openModal('task-modal');
    });

    // Column add buttons
    document.querySelectorAll('.add-task-col-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._pendingStatus = btn.dataset.status;
        document.getElementById('task-status-input').value = btn.dataset.status;
        App.openModal('task-modal');
      });
    });

    // Save task modal
    document.getElementById('save-task-btn').addEventListener('click', () => this._saveTask());
    document.getElementById('cancel-task-btn').addEventListener('click', () => App.closeModal('task-modal'));
    document.getElementById('close-task-modal').addEventListener('click', () => App.closeModal('task-modal'));

    // Enter to save task
    document.getElementById('task-title-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._saveTask();
    });

    // AI generate tasks
    document.getElementById('ai-generate-tasks-btn').addEventListener('click', () => this.generateAITasks());
  },

  _saveTask() {
    const title = document.getElementById('task-title-input').value.trim();
    if (!title) { App.showToast('Please enter a task title', 'error'); return; }

    if (!AppState.currentProjectId) {
      App.showToast('Please select a project first', 'error');
      App.closeModal('task-modal');
      return;
    }

    AppState.addTask(AppState.currentProjectId, {
      title,
      description: document.getElementById('task-desc-input').value.trim(),
      priority: document.getElementById('task-priority-input').value,
      status: document.getElementById('task-status-input').value,
      dueDate: document.getElementById('task-due-input').value
    });

    // Reset form
    document.getElementById('task-title-input').value = '';
    document.getElementById('task-desc-input').value = '';
    document.getElementById('task-due-input').value = '';
    App.closeModal('task-modal');
    this.render();
    App.showToast('Task added!', 'success');
  },

  async generateAITasks() {
    if (!AppState.settings.apiKey) {
      App.showToast('Please configure your API key in Settings ⚙️', 'error');
      App.openModal('settings-modal');
      return;
    }

    if (!AppState.currentProjectId) {
      App.showToast('Please select a research project first', 'error');
      return;
    }

    const proj = AppState.currentProject;
    const btn = document.getElementById('ai-generate-tasks-btn');
    btn.disabled = true;
    btn.textContent = '⏳ Generating...';

    try {
      const existingTasks = proj.tasks.map(t => `- ${t.title} (${t.status})`).join('\n');
      const prompt = `You are an expert research supervisor. Generate a practical task list for this research project.

**Project**: ${proj.title}
**Research Question**: ${proj.question || 'Not specified'}
**Field**: ${proj.field || 'Not specified'}
**Current Stage**: ${proj.stage}
**Existing Tasks**:
${existingTasks || 'None yet'}

Generate 8-12 specific, actionable research tasks appropriate for the "${proj.stage}" stage.
Return ONLY a JSON array (no markdown, no explanation), where each task is:
{
  "title": "Task title",
  "description": "Brief description of what to do",
  "priority": "high" | "medium" | "low",
  "status": "todo"
}

Focus on practical next steps the researcher should actually do.`;

      const raw = await GeminiClient.generate(prompt, null, false);

      // Extract JSON from response
      const jsonMatch = raw.match(/\[[\s\S]*\]/);
      if (!jsonMatch) throw new Error('No valid task list returned');

      const tasks = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(tasks)) throw new Error('Invalid task format');

      let added = 0;
      tasks.forEach(t => {
        if (t.title) {
          AppState.addTask(AppState.currentProjectId, {
            title: t.title,
            description: t.description || '',
            priority: t.priority || 'medium',
            status: 'todo',
            dueDate: ''
          });
          added++;
        }
      });

      this.render();
      App.showToast(`Added ${added} AI-generated tasks!`, 'success');
    } catch (err) {
      App.showToast(`Failed to generate tasks: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '🤖 AI Generate Tasks';
    }
  },

  render() {
    const proj = AppState.currentProject;
    const tasks = proj?.tasks || [];

    const statuses = ['todo', 'inprogress', 'done'];
    statuses.forEach(status => {
      const listEl = document.getElementById(`${status}-list`);
      const countEl = document.getElementById(`${status}-count`);
      const filtered = tasks.filter(t => t.status === status);
      countEl.textContent = filtered.length;

      if (!filtered.length) {
        listEl.innerHTML = `<div class="column-empty">No tasks here yet</div>`;
        return;
      }

      listEl.innerHTML = filtered
        .sort((a, b) => this._priorityOrder(b.priority) - this._priorityOrder(a.priority))
        .map(task => this._renderTaskCard(task))
        .join('');

      // Bind events
      listEl.querySelectorAll('.task-card').forEach(card => {
        const id = card.dataset.id;

        card.querySelector('.task-delete-btn')?.addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm('Delete this task?')) {
            AppState.deleteTask(AppState.currentProjectId, id);
            this.render();
          }
        });

        // Move buttons
        card.querySelectorAll('.move-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            AppState.updateTask(AppState.currentProjectId, id, { status: btn.dataset.to });
            this.render();
          });
        });
      });
    });
  },

  _renderTaskCard(task) {
    const priorityMap = {
      high: { icon: '🔴', label: 'High', cls: 'priority-high' },
      medium: { icon: '🟡', label: 'Medium', cls: 'priority-medium' },
      low: { icon: '🟢', label: 'Low', cls: 'priority-low' }
    };
    const prio = priorityMap[task.priority] || priorityMap.medium;

    const dueDisplay = task.dueDate
      ? (() => {
          const days = Math.ceil((new Date(task.dueDate) - new Date()) / 86400000);
          return `<span class="task-due ${days < 0 ? 'overdue' : days < 3 ? 'due-soon' : ''}">
            📅 ${days < 0 ? 'Overdue' : days === 0 ? 'Due today' : `${days}d left`}
          </span>`;
        })()
      : '';

    const moveButtons = (() => {
      if (task.status === 'todo') return `<button class="move-btn btn-tag" data-to="inprogress">→ Start</button>`;
      if (task.status === 'inprogress') return `
        <button class="move-btn btn-tag" data-to="todo">← Back</button>
        <button class="move-btn btn-tag done-btn" data-to="done">✓ Done</button>`;
      return `<button class="move-btn btn-tag" data-to="inprogress">↩ Reopen</button>`;
    })();

    return `
      <div class="task-card ${task.status === 'done' ? 'task-done' : ''}" data-id="${task.id}">
        <div class="task-header">
          <span class="priority-badge ${prio.cls}">${prio.icon}</span>
          <button class="task-delete-btn btn-icon" title="Delete task">✕</button>
        </div>
        <p class="task-title">${this._esc(task.title)}</p>
        ${task.description ? `<p class="task-desc">${this._esc(task.description)}</p>` : ''}
        <div class="task-footer">
          ${dueDisplay}
          <div class="task-actions">${moveButtons}</div>
        </div>
      </div>`;
  },

  _priorityOrder(p) { return { high: 3, medium: 2, low: 1 }[p] || 2; },

  _esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
};
