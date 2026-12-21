const STORAGE_KEY = "daily-flow-v1";

let selectedDate = getDateKey(new Date());
let data = loadData();

function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { tasks: [], events: [] };

    const parsed = JSON.parse(saved);
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      events: Array.isArray(parsed.events) ? parsed.events : []
    };
  } catch (error) {
    console.error("讀取資料失敗：", error);
    return { tasks: [], events: [] };
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    document.getElementById("saveStatus").textContent =
      "已自動儲存 ✓";
  } catch (error) {
    alert("儲存失敗，可能是瀏覽器儲存空間不足。請先匯出備份。");
    console.error(error);
  }
}

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getDateLabel(dateKey) {
  const date = new Date(dateKey + "T00:00:00");
  return date.toLocaleDateString("zh-TW", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  });
}

function renderAll() {
  renderDate();
  renderTasks();
  renderEvents();
  renderTimeline();
}

function renderDate() {
  document.getElementById("dateLabel").textContent =
    getDateLabel(selectedDate);
}

function getTodayTasks() {
  return data.tasks.filter(task => task.date === selectedDate);
}

function getTodayEvents() {
  return data.events
    .filter(event => event.date === selectedDate)
    .sort((a, b) => a.start.localeCompare(b.start));
}

// 待辦事項
function renderTasks() {
  const list = document.getElementById("taskList");
  const tasks = getTodayTasks();

  list.innerHTML = "";

  document.getElementById("taskCount").textContent =
    `${tasks.filter(task => !task.done).length} 項未完成`;

  if (tasks.length === 0) {
    list.innerHTML = '<li class="empty">今天還沒有待辦事項</li>';
    return;
  }

  tasks.forEach(task => {
    const li = document.createElement("li");
    li.className = "task-item";

    const doneCheckbox = document.createElement("input");
    doneCheckbox.type = "checkbox";
    doneCheckbox.className = "task-done";
    doneCheckbox.checked = !!task.done;
    doneCheckbox.title = "標記完成";

    doneCheckbox.addEventListener("change", () => {
      task.done = doneCheckbox.checked;
      saveData();
      renderTasks();
    });

    const text = document.createElement("span");
    text.className = "task-text" + (task.done ? " done" : "");
    text.textContent = task.title;

    const selectCheckbox = document.createElement("input");
    selectCheckbox.type = "checkbox";
    selectCheckbox.className = "task-select";
    selectCheckbox.title = "選取以刪除";

    li.append(doneCheckbox, text, selectCheckbox);
    list.appendChild(li);
  });
}

document.getElementById("taskForm").addEventListener("submit", event => {
  event.preventDefault();

  const input = document.getElementById("taskInput");
  const title = input.value.trim();

  if (!title) return;

  data.tasks.push({
    id: createId(),
    date: selectedDate,
    title,
    done: false
  });

  input.value = "";
  saveData();
  renderTasks();
});

// 批次刪除待辦
document.getElementById("deleteTasksBtn").addEventListener("click", () => {
  const checked = [
    ...document.querySelectorAll(".task-select:checked")
  ];

  if (checked.length === 0) {
    alert("請先勾選要刪除的待辦事項。");
    return;
  }

  if (!confirm(`確定要刪除選取的 ${checked.length} 項待辦事項嗎？`)) {
    return;
  }

  const allItems = [...document.querySelectorAll(".task-item")];
  const selectedTitles = checked.map(box => {
    return box.closest(".task-item").querySelector(".task-text").textContent;
  });

  // 以當日清單的順序取得被選取項目
  const selectedTasks = [];
  allItems.forEach((item, index) => {
    if (item.querySelector(".task-select").checked) {
      selectedTasks.push(getTodayTasks()[index]);
    }
  });

  const selectedIds = new Set(selectedTasks.map(task => task.id));
  data.tasks = data.tasks.filter(task => !selectedIds.has(task.id));

  saveData();
  renderTasks();
});

// 行程
document.getElementById("eventForm").addEventListener("submit", event => {
  event.preventDefault();

  const title = document.getElementById("eventTitle").value.trim();
  const start = document.getElementById("eventStart").value;
  const end = document.getElementById("eventEnd").value;
  const note = document.getElementById("eventNote").value.trim();

  if (!title || !start || !end) return;

  if (end <= start) {
    alert("結束時間必須晚於開始時間。");
    return;
  }

  data.events.push({
    id: createId(),
    date: selectedDate,
    title,
    start,
    end,
    note
  });

  document.getElementById("eventForm").reset();
  document.getElementById("eventStart").value = "09:00";
  document.getElementById("eventEnd").value = "10:00";

  saveData();
  renderEvents();
  renderTimeline();
});

function renderEvents() {
  const list = document.getElementById("eventList");
  const events = getTodayEvents();

  list.innerHTML = "";

  if (events.length === 0) {
    list.innerHTML = '<div class="empty">今天還沒有安排行程</div>';
    return;
  }

  events.forEach(item => {
    const card = document.createElement("div");
    card.className = "event-card";

    const content = document.createElement("div");

    const title = document.createElement("strong");
    title.textContent = item.title;

    const time = document.createElement("span");
    time.className = "event-time";
    time.textContent = `${item.start}－${item.end}`;

    content.append(title, time);

    if (item.note) {
      const note = document.createElement("p");
      note.textContent = item.note;
      content.appendChild(note);
    }

    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "刪除";
    deleteBtn.addEventListener("click", () => {
      if (!confirm(`確定刪除「${item.title}」這個行程嗎？`)) {
        return;
      }

      data.events = data.events.filter(event => event.id !== item.id);
      saveData();
      renderEvents();
      renderTimeline();
    });

    card.append(content, deleteBtn);
    list.appendChild(card);
  });
}

// 全天時間軸
function renderTimeline() {
  const timeline = document.getElementById("timeline");
  timeline.innerHTML = "";

  for (let hour = 0; hour < 24; hour++) {
    const label = document.createElement("div");
    label.className = "hour-label";
    label.style.top = `${hour * 60}px`;
    label.textContent = `${String(hour).padStart(2, "0")}:00`;
    timeline.appendChild(label);
  }

  getTodayEvents().forEach(item => {
    const [startHour, startMinute] = item.start.split(":").map(Number);
    const [endHour, endMinute] = item.end.split(":").map(Number);

    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;
    const duration = endMinutes - startMinutes;

    const block = document.createElement("div");
    block.className = "timeline-event";
    block.style.top = `${startMinutes}px`;
    block.style.height = `${Math.max(duration, 24)}px`;

    const title = document.createElement("strong");
    title.textContent = item.title;

    const time = document.createElement("span");
    time.textContent = `${item.start}－${item.end}`;

    block.append(title, time);
    timeline.appendChild(block);
  });
}

// 日期切換
function changeDate(amount) {
  const date = new Date(selectedDate + "T00:00:00");
  date.setDate(date.getDate() + amount);
  selectedDate = getDateKey(date);
  renderAll();
}

document.getElementById("prevDay").addEventListener("click", () => {
  changeDate(-1);
});

document.getElementById("nextDay").addEventListener("click", () => {
  changeDate(1);
});

document.getElementById("todayBtn").addEventListener("click", () => {
  selectedDate = getDateKey(new Date());
  renderAll();
});

// 匯出 JSON 備份
document.getElementById("exportBtn").addEventListener("click", () => {
  const backup = {
    app: "daily-flow",
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks: data.tasks,
    events: data.events
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `每日時間管理備份_${getDateKey(new Date())}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
});

// 匯入 JSON 還原
document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});

document.getElementById("importFile").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const backup = JSON.parse(text);

    if (
      !backup ||
      !Array.isArray(backup.tasks) ||
      !Array.isArray(backup.events)
    ) {
      throw new Error("備份檔格式不正確。");
    }

    const validTasks = backup.tasks.every(task =>
      task &&
      typeof task.id === "string" &&
      typeof task.date === "string" &&
      typeof task.title === "string" &&
      typeof task.done === "boolean"
    );

    const validEvents = backup.events.every(item =>
      item &&
      typeof item.id === "string" &&
      typeof item.date === "string" &&
      typeof item.title === "string" &&
      typeof item.start === "string" &&
      typeof item.end === "string" &&
      typeof item.note === "string"
    );

    if (!validTasks || !validEvents) {
      throw new Error("備份檔內的資料格式不完整或不正確。");
    }

    const confirmed = confirm(
      `備份檔包含 ${backup.tasks.length} 項待辦事項及 ` +
      `${backup.events.length} 個行程。\n\n` +
      "匯入後會取代目前瀏覽器內的所有資料，確定要還原嗎？\n\n" +
      "建議先匯出目前資料作為備份。"
    );

    if (!confirmed) return;

    data = {
      tasks: backup.tasks,
      events: backup.events
    };

    saveData();
    renderAll();

    alert("資料已成功匯入還原！");
  } catch (error) {
    alert("匯入失敗：" + error.message);
  } finally {
    event.target.value = "";
  }
});

// 啟動網站
renderAll();
