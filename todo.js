// --- State Management ---
const defaultLists = [
    { id: '1', name: 'My Day', icon: '☀' },
    { id: '2', name: 'Work', icon: '💼' },
    { id: '3', name: 'Personal', icon: '🏠' },
    { id: '4', name: 'Shopping', icon: '🛒' }
];

let lists = JSON.parse(localStorage.getItem('tm_lists')) || defaultLists;
let tasks = JSON.parse(localStorage.getItem('tm_tasks')) || [];
let selectedListId = localStorage.getItem('tm_selectedList') || '1';
let currentFilter = 'all';
let editingTaskId = null;

// --- DOM Elements ---
const listsContainer = document.getElementById('lists-container');
const tasksContainer = document.getElementById('tasks-container');
const taskForm = document.getElementById('task-form');
const newListForm = document.getElementById('new-list-form');
const currentListTitle = document.getElementById('current-list-title');
const currentDateDisplay = document.getElementById('current-date');
const progressBar = document.getElementById('progress-bar');
const filterTabs = document.querySelectorAll('.filter-tab');
const menuToggle = document.getElementById('menu-toggle');
const sidebar = document.getElementById('sidebar');
const addBtn = document.getElementById('add-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

// --- Initialization ---
function init() {
    updateDate();
    renderLists();
    renderTasks();
    
    // Mobile Menu
    menuToggle.addEventListener('click', () => {
        sidebar.classList.toggle('mobile-open');
    });

    // Close sidebar when clicking outside on mobile
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 && 
            !sidebar.contains(e.target) && 
            !menuToggle.contains(e.target)) {
            sidebar.classList.remove('mobile-open');
        }
    });
}

// --- Core Logic ---

function saveData() {
    localStorage.setItem('tm_lists', JSON.stringify(lists));
    localStorage.setItem('tm_tasks', JSON.stringify(tasks));
    localStorage.setItem('tm_selectedList', selectedListId);
    updateProgress();
}

function updateDate() {
    const options = { weekday: 'long', month: 'long', day: 'numeric' };
    currentDateDisplay.textContent = new Date().toLocaleDateString('en-US', options);
}

function updateProgress() {
    const listTasks = tasks.filter(t => t.listId === selectedListId);
    const total = listTasks.length;
    const completed = listTasks.filter(t => t.completed).length;
    const percent = total === 0 ? 0 : (completed / total) * 100;
    progressBar.style.width = `${percent}%`;
}

// --- Render Functions ---

function renderLists() {
    listsContainer.innerHTML = '';
    lists.forEach(list => {
        const count = tasks.filter(t => t.listId === list.id && !t.completed).length;
        const el = document.createElement('div');
        el.className = `list-item ${list.id === selectedListId ? 'active' : ''}`;
        el.innerHTML = `
            <span style="display:flex; align-items:center; gap:10px;">
                <span>${list.icon || '📝'}</span> ${list.name}
            </span>
            <span class="list-count">${count}</span>
            ${!['1','2','3','4'].includes(list.id) ? `<span class="delete-list-btn" onclick="deleteList('${list.id}', event)">×</span>` : ''}
        `;
        el.onclick = () => {
            selectedListId = list.id;
            editingTaskId = null;
            resetForm();
            renderLists();
            renderTasks();
            saveData();
            if(window.innerWidth <= 768) sidebar.classList.remove('mobile-open');
        };
        listsContainer.appendChild(el);
    });

    const currentList = lists.find(l => l.id === selectedListId);
    currentListTitle.textContent = currentList ? currentList.name : 'Tasks';
}

function renderTasks() {
    tasksContainer.innerHTML = '';
    
    let filteredTasks = tasks.filter(t => t.listId === selectedListId);
    
    if (currentFilter === 'active') filteredTasks = filteredTasks.filter(t => !t.completed);
    if (currentFilter === 'completed') filteredTasks = filteredTasks.filter(t => t.completed);

    // Sort: Non-completed first, then by priority (high>med>low), then by date
    const priorityVal = { 'high': 3, 'medium': 2, 'low': 1 };
    
    filteredTasks.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed - b.completed;
        if (priorityVal[b.priority] !== priorityVal[a.priority]) return priorityVal[b.priority] - priorityVal[a.priority];
        return new Date(a.date) - new Date(b.date);
    });

    if (filteredTasks.length === 0) {
        tasksContainer.innerHTML = `
            <div class="empty-state">
                <div style="font-size: 3rem; margin-bottom: 10px;">☕</div>
                <p>No tasks found here.</p>
                <p style="font-size: 0.8rem">Enjoy your free time!</p>
            </div>`;
        updateProgress();
        return;
    }

    filteredTasks.forEach(task => {
        const dateObj = task.date ? new Date(task.date) : null;
        const dateStr = dateObj ? dateObj.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit' }) : '';
        
        // Check if overdue
        const isOverdue = !task.completed && dateObj && dateObj < new Date();
        const dateClass = isOverdue ? 'color: var(--danger);' : '';

        const el = document.createElement('div');
        el.className = `task-item ${task.completed ? 'completed' : ''} priority-${task.priority}`;
        el.innerHTML = `
            <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} onchange="toggleTask('${task.id}')">
            <div class="task-content">
                <div class="task-title">${escapeHtml(task.title)}</div>
                <div class="task-meta">
                    ${dateStr ? `<span style="${dateClass}">📅 ${dateStr}</span>` : ''}
                    <span style="text-transform: capitalize; color: var(--${task.priority === 'high' ? 'danger' : (task.priority === 'medium' ? 'warning' : 'success')})">
                        • ${task.priority}
                    </span>
                </div>
            </div>
            <div class="task-actions">
                <button class="action-btn" onclick="startEditTask('${task.id}')">✎</button>
                <button class="action-btn delete" onclick="deleteTask('${task.id}')">🗑</button>
            </div>
        `;
        tasksContainer.appendChild(el);
    });
    updateProgress();
}

// --- Task Operations ---

taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const titleInput = document.getElementById('task-input');
    const dateInput = document.getElementById('task-date');
    const priorityInput = document.getElementById('task-priority');

    if (!titleInput.value.trim()) return;

    if (editingTaskId) {
        // Update existing
        const taskIndex = tasks.findIndex(t => t.id === editingTaskId);
        if (taskIndex > -1) {
            tasks[taskIndex].title = titleInput.value;
            tasks[taskIndex].date = dateInput.value;
            tasks[taskIndex].priority = priorityInput.value;
        }
        editingTaskId = null;
        addBtn.textContent = 'Add Task';
        cancelEditBtn.classList.add('hidden');
    } else {
        // Create new
        const newTask = {
            id: Date.now().toString(),
            listId: selectedListId,
            title: titleInput.value,
            completed: false,
            date: dateInput.value,
            priority: priorityInput.value,
            createdAt: new Date().toISOString()
        };
        tasks.push(newTask);
    }

    saveData();
    renderTasks();
    renderLists(); // to update counts
    resetForm();
});

function toggleTask(id) {
    const task = tasks.find(t => t.id === id);
    if (task) {
        task.completed = !task.completed;
        saveData();
        renderTasks();
        renderLists(); // Update counts
    }
}

function deleteTask(id) {
    tasks = tasks.filter(t => t.id !== id);
    saveData();
    renderTasks();
    renderLists();
}

function startEditTask(id) {
    const task = tasks.find(t => t.id === id);
    if (task) {
        editingTaskId = id;
        document.getElementById('task-input').value = task.title;
        document.getElementById('task-date').value = task.date;
        document.getElementById('task-priority').value = task.priority;
        
        addBtn.textContent = 'Update';
        cancelEditBtn.classList.remove('hidden');
        document.getElementById('task-input').focus();
    }
}

cancelEditBtn.addEventListener('click', () => {
    editingTaskId = null;
    resetForm();
});

function resetForm() {
    document.getElementById('task-input').value = '';
    document.getElementById('task-date').value = '';
    document.getElementById('task-priority').value = 'medium';
    addBtn.textContent = 'Add Task';
    cancelEditBtn.classList.add('hidden');
}

// --- List Operations ---

newListForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('new-list-input');
    const name = input.value.trim();
    if (name) {
        lists.push({
            id: Date.now().toString(),
            name: name,
            icon: '📝'
        });
        input.value = '';
        saveData();
        renderLists();
    }
});

window.deleteList = function(id, e) {
    e.stopPropagation(); // Prevent selecting the list while deleting
    if (confirm('Are you sure you want to delete this list and all its tasks?')) {
        lists = lists.filter(l => l.id !== id);
        tasks = tasks.filter(t => t.listId !== id);
        if (selectedListId === id) selectedListId = lists[0].id;
        saveData();
        renderLists();
        renderTasks();
    }
};

// --- Filter Tabs ---
filterTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        filterTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentFilter = tab.dataset.filter;
        renderTasks();
    });
});

// --- Utilities ---
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Start
init();
