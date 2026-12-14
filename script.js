
(() => {
  "use strict";

  const STORAGE_KEY = "daily-flow-v1";
  const $ = selector => document.querySelector(selector);

  const state = loadState();
  let selectedDate = dateKey(new Date());
  let activeFilter = "all";
  let pendingConfirm = null;
  let toastTimer = null;

  function loadState() {
    try {
      const parsed = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "{}"
      );

      return {
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        events: Array.isArray(parsed.events) ? parsed.events : []
      };
    } catch {
      return { tasks: [], events: [] };
    }
  }

  function saveState() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(state)
    );
  }

  function dateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");

    return `${y}-${m}-${d}`;
  }

  function dateFromKey(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDate(key) {
    return new Intl.DateTimeFormat("zh-TW", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long"
    }).format(dateFromKey(key));
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 2200);
  }

  function renderHeader() {
    $("#topDate").textContent = formatDate(dateKey(new Date()));
    $("#timelineDate").textContent = formatDate(selectedDate);
  }

  function renderTasks() {
    const tasks = state.tasks.filter(
      task => task.date === selectedDate
    );

    const completed = tasks.filter(task => task.done).length;

    const visible = tasks.filter(task =>
      activeFilter === "all" ||
      (activeFilter === "active" && !task.done) ||
      (activeFilter === "done" && task.done)
    );

    $("#allCount").textContent = tasks.length;
    $("#activeCount").textContent = tasks.length - completed;
    $("#doneCount").textContent = completed;

    $("#progressPercent").textContent = tasks.length
      ? `${Math.round(completed / tasks.length * 100)}%`
      : "0%";

    $("#taskEmpty").hidden = visible.length > 0;

    $("#taskList").innerHTML = visible.map(task => `
      <div class="task-item ${task.done ? "completed" : ""}">
        <input
          class="task-check"
          type="checkbox"
          data-task-id="${escapeHTML(task.id)}"
          aria-label="選取任務：${escapeHTML(task.title)}"
        >
        <span class="task-text">${escapeHTML(task.title)}</span>
        <span class="task-date">
          ${task.done ? "已完成" : "待處理"}
        </span>
      </div>
    `).join("");

    $("#deleteSelected").disabled =
      !$("#taskList .task-check:checked");

    document.querySelectorAll(".filter-tab").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.filter === activeFilter
      );
    });
  }

  function renderEvents() {
    const events = state.events
      .filter(event => event.date === selectedDate)
      .sort((a, b) => a.start.localeCompare(b.start));

    $("#eventEmpty").hidden = events.length > 0;

    $("#eventList").innerHTML = events.map(event => `
      <article class="event-card">
        <div class="event-time">
          ${escapeHTML(event.start)}–${escapeHTML(event.end)}
        </div>

        <div class="event-info">
          <strong>${escapeHTML(event.title)}</strong>

          ${event.note
            ? `<p>${escapeHTML(event.note)}</p>`
            : ""}
        </div>

        <button
          class="event-delete"
          type="button"
          data-event-id="${escapeHTML(event.id)}"
          aria-label="刪除行程"
        >×</button>
      </article>
    `).join("");

    $("#eventSummary").textContent = events.length
      ? `今天安排了 ${events.length} 個行程`
      : "今天還沒有安排事件";
  }

  function toMinutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  function renderTimeline() {
    const grid = $("#timelineGrid");

    grid.innerHTML = Array.from(
      { length: 24 },
      (_, hour) => `
        <div class="hour-row">
          <span class="hour-label">
            ${String(hour).padStart(2, "0")}:00
          </span>
          <div class="hour-track"></div>
        </div>
      `
    ).join("");

    const events = state.events.filter(
      event => event.date === selectedDate
    );

    events.forEach(event => {
      const start = toMinutes(event.start);
      const end = toMinutes(event.end);

      const block = document.createElement("div");

      block.className = "timeline-event";
      block.style.top = `${start}px`;
      block.style.height = `${Math.max(end - start, 18)}px`;

      block.innerHTML = `
        <strong>${escapeHTML(event.title)}</strong>
        <span>
          ${escapeHTML(event.start)}–${escapeHTML(event.end)}
        </span>
      `;

      grid.appendChild(block);
    });

    const isToday = selectedDate === dateKey(new Date());
    const now = new Date();
    const line = $("#currentTimeLine");

    line.hidden = !isToday;

    if (isToday) {
      line.style.top =
        `${now.getHours() * 60 + now.getMinutes()}px`;
    }
  }

  function render() {
    renderHeader();
    renderTasks();
    renderEvents();
    renderTimeline();
  }

  function changeDate(offset) {
    const date = dateFromKey(selectedDate);

    date.setDate(date.getDate() + offset);

    selectedDate = dateKey(date);
    activeFilter = "all";

    render();
  }

  function askConfirm({ title, message, onAccept }) {
    pendingConfirm = onAccept;

    $("#confirmTitle").textContent = title;
    $("#confirmMessage").textContent = message;

    $("#confirmModal").showModal();
  }

  // 新增任務
  $("#taskForm").addEventListener("submit", event => {
    event.preventDefault();

    const input = $("#taskInput");
    const title = input.value.trim();

    if (!title) return;

    state.tasks.push({
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now() + Math.random()),

      title,
      date: selectedDate,
      done: false,
      createdAt: Date.now()
    });

    saveState();
    input.value = "";

    renderTasks();
    showToast("已新增任務");
  });

  // 勾選任務完成狀態
  $("#taskList").addEventListener("change", event => {
    if (!event.target.matches(".task-check")) return;

    const id = event.target.dataset.taskId;

    const task = state.tasks.find(
      item => item.id === id
    );

    if (task) {
      task.done = !task.done;
    }

    saveState();
    renderTasks();
  });

  // 選取任務以便批次刪除
  $("#taskList").addEventListener("click", event => {
    if (event.target.matches(".task-check")) return;

    const row = event.target.closest(".task-item");

    if (!row) return;

    const checkbox = row.querySelector(".task-check");

    checkbox.checked = !checkbox.checked;

    $("#deleteSelected").disabled =
      !$("#taskList .task-check:checked");
  });

  // 刪除任務前確認
  $("#deleteSelected").addEventListener("click", () => {
    const ids = [
      ...$("#taskList").querySelectorAll(
        ".task-check:checked"
      )
    ].map(input => input.dataset.taskId);

    if (!ids.length) return;

    askConfirm({
      title: "確定刪除選取的任務？",

      message: `你選取了 ${ids.length} 項任務。刪除後將無法復原。`,

      onAccept: () => {
        state.tasks = state.tasks.filter(
          task => !ids.includes(task.id)
        );

        saveState();
        renderTasks();
        showToast("已刪除選取的任務");
      }
    });
  });

  // 任務篩選
  document.querySelectorAll(".filter-tab").forEach(button => {
    button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      renderTasks();
    });
  });

  // 日期切換
  $("#prevDay").addEventListener(
    "click",
    () => changeDate(-1)
  );

  $("#nextDay").addEventListener(
    "click",
    () => changeDate(1)
  );

  $("#todayButton").addEventListener("click", () => {
    selectedDate = dateKey(new Date());
    activeFilter = "all";
    render();
  });

  // 新增行程視窗
  const eventModal = $("#eventModal");

  function closeEventModal() {
    eventModal.close();

    $("#eventForm").reset();
    $("#eventStart").value = "09:00";
    $("#eventEnd").value = "10:00";
    $("#eventError").textContent = "";
  }

  $("#openEventModal").addEventListener(
    "click",
    () => eventModal.showModal()
  );

  $("#closeEventModal").addEventListener(
    "click",
    closeEventModal
  );

  $("#cancelEvent").addEventListener(
    "click",
    closeEventModal
  );

  // 儲存行程
  $("#eventForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = $("#eventTitle").value.trim();
    const start = $("#eventStart").value;
    const end = $("#eventEnd").value;

    if (!title) {
      $("#eventError").textContent = "請輸入行程名稱。";
      return;
    }

    if (toMinutes(end) <= toMinutes(start)) {
      $("#eventError").textContent =
        "結束時間必須晚於開始時間。";
      return;
    }

    state.events.push({
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now() + Math.random()),

      title,
      start,
      end,
      note: $("#eventNote").value.trim(),
      date: selectedDate
    });

    saveState();
    closeEventModal();
    render();

    showToast("行程已儲存並加入時間軸");
  });

  // 刪除行程
  $("#eventList").addEventListener("click", event => {
    const button = event.target.closest(
      "[data-event-id]"
    );

    if (!button) return;

    const id = button.dataset.eventId;

    askConfirm({
      title: "確定刪除這個行程？",

      message:
        "刪除後，這個行程也會從左側時間軸移除。",

      onAccept: () => {
        state.events = state.events.filter(
          item => item.id !== id
        );

        saveState();
        render();

        showToast("已刪除行程");
      }
    });
  });

  // 確認刪除視窗
  $("#cancelConfirm").addEventListener("click", () => {
    pendingConfirm = null;
    $("#confirmModal").close();
  });

  $("#acceptConfirm").addEventListener("click", () => {
    const action = pendingConfirm;

    pendingConfirm = null;
    $("#confirmModal").close();

    if (action) action();
  });

  // 每分鐘更新目前時間線
  setInterval(() => {
    if (selectedDate === dateKey(new Date())) {
      renderTimeline();
    }
  }, 60000);

  // 初始載入
  render();

})();
