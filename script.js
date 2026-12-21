// ========================================
// Daily Flow - 主程式
// ========================================

const STORAGE_KEY = "daily-flow-v1";
const POMODORO_KEY = "daily-flow-pomodoro-v1";

function todayString() {
  const d = new Date();
  return formatDate(d);
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDate(value) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function shiftDate(value, amount) {
  const d = parseDate(value);
  d.setDate(d.getDate() + amount);
  return formatDate(d);
}

function makeId() {
  return Date.now().toString(36) +
    Math.random().toString(36).slice(2, 8);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// ========================================
// 資料初始化與自動儲存
// ========================================

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (saved && typeof saved === "object") {
      return {
        tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
        events: Array.isArray(saved.events) ? saved.events : [],
        habits: Array.isArray(saved.habits) ? saved.habits : []
      };
    }
  } catch (error) {
    console.error("讀取資料失敗：", error);
  }

  return {
    tasks: [],
    events: [],
    habits: []
  };
}

let data = loadData();
let selectedDate = todayString();
let habitSelectedDate = todayString();

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function renderAll() {
  renderDateScroller();
  renderTimeline();
  renderTasks();
  renderHabits();
}

// ========================================
// 分頁切換
// ========================================

document.querySelectorAll(".tab-btn").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.classList.remove("active");
    });

    button.classList.add("active");

    const page = button.dataset.page;

    document.getElementById("plannerPage").hidden =
      page !== "plannerPage";

    document.getElementById("habitPage").hidden =
      page !== "habitPage";

    if (page === "habitPage") {
      renderHabits();
    }
  });
});

// ========================================
// 日期卷軸
// ========================================

function renderDateScroller() {
  const container = document.getElementById("dateScroller");
  container.innerHTML = "";

  for (let offset = -7; offset <= 7; offset++) {
    const date = shiftDate(selectedDate, offset);
    const d = parseDate(date);

    const button = document.createElement("button");
    button.className = "date-item";

    if (date === selectedDate) {
      button.classList.add("active");
    }

    const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

    button.innerHTML = `
      <span>${weekdays[d.getDay()]}</span>
      <strong>${d.getMonth() + 1}/${d.getDate()}</strong>
    `;

    button.addEventListener("click", () => {
      selectedDate = date;
      renderAll();
    });

    container.appendChild(button);
  }

  const active = container.querySelector(".active");

  if (active) {
    active.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center"
    });
  }

  document.getElementById("selectedDateText").textContent =
    selectedDate;
}

document.getElementById("prevDate").addEventListener("click", () => {
  selectedDate = shiftDate(selectedDate, -1);
  renderAll();
});

document.getElementById("nextDate").addEventListener("click", () => {
  selectedDate = shiftDate(selectedDate, 1);
  renderAll();
});

document.getElementById("todayBtn").addEventListener("click", () => {
  selectedDate = todayString();
  renderAll();
});

// ========================================
// 行程新增
// ========================================

const eventRepeat = document.getElementById("eventRepeat");
const repeatOptions = document.getElementById("repeatOptions");
const repeatEndMode = document.getElementById("repeatEndMode");
const repeatEndDate = document.getElementById("repeatEndDate");

eventRepeat.addEventListener("change", () => {
  repeatOptions.hidden = eventRepeat.value !== "weekly";
});

repeatEndMode.addEventListener("change", () => {
  repeatEndDate.disabled = repeatEndMode.value !== "date";
});

document.getElementById("eventForm").addEventListener("submit", event => {
  event.preventDefault();

  const title = document.getElementById("eventTitle").value.trim();
  const start = document.getElementById("eventStart").value;
  const end = document.getElementById("eventEnd").value;
  const note = document.getElementById("eventNote").value.trim();
  const repeat = eventRepeat.value;

  if (!title || !start || !end) {
    alert("請填寫完整的行程資料。");
    return;
  }

  if (end <= start) {
    alert("結束時間必須晚於開始時間。");
    return;
  }

  let endMode = "never";
  let endDate = null;

  if (repeat === "weekly") {
    endMode = repeatEndMode.value;

    if (endMode === "date") {
      endDate = repeatEndDate.value;

      if (!endDate || endDate < selectedDate) {
        alert("請設定有效的重複結束日期。");
        return;
      }
    }
  }

  data.events.push({
    id: makeId(),
    title,
    start,
    end,
    note,
    date: selectedDate,
    repeat,
    repeatEndMode: endMode,
    repeatEndDate: endDate,
    exceptions: []
  });

  saveData();

  event.target.reset();
  document.getElementById("eventStart").value = "09:00";
  document.getElementById("eventEnd").value = "10:00";
  repeatOptions.hidden = true;
  repeatEndDate.disabled = true;

  renderAll();
});

// ========================================
// 每週重複行程判斷
// ========================================

function isEventOnDate(event, date) {
  if (event.exceptions?.includes(date)) {
    return false;
  }

  if (event.repeat !== "weekly") {
    return event.date === date;
  }

  if (date < event.date) {
    return false;
  }

  if (event.repeatEndMode === "date" &&
      event.repeatEndDate &&
      date > event.repeatEndDate) {
    return false;
  }

  const original = parseDate(event.date);
  const current = parseDate(date);

  return original.getDay() === current.getDay();
}

function getEventsForDate(date) {
  return data.events
    .filter(event => isEventOnDate(event, date))
    .map(event => ({
      ...event,
      occurrenceDate: date,
      isRecurring: event.repeat === "weekly"
    }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

// ========================================
// 時間軸顯示
// ========================================

function renderTimeline() {
  const timeline = document.getElementById("timeline");
  timeline.innerHTML = "";

  for (let hour = 0; hour < 24; hour++) {
    const row = document.createElement("div");
    row.className = "timeline-hour";

    const label = document.createElement("span");
    label.className = "timeline-hour-label";
    label.textContent = `${String(hour).padStart(2, "0")}:00`;

    row.appendChild(label);
    timeline.appendChild(row);
  }

  const eventsLayer = document.createElement("div");
  eventsLayer.className = "timeline-events";
  eventsLayer.style.position = "absolute";
  eventsLayer.style.left = "68px";
  eventsLayer.style.right = "8px";
  eventsLayer.style.top = "0";
  eventsLayer.style.height = "1440px";
  eventsLayer.style.pointerEvents = "none";

  timeline.style.position = "relative";
  timeline.appendChild(eventsLayer);

  const events = getEventsForDate(selectedDate);

  events.forEach(event => {
    const [startHour, startMinute] = event.start.split(":").map(Number);
    const [endHour, endMinute] = event.end.split(":").map(Number);

    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;

    const block = document.createElement("div");
    block.className = "event-block";

    block.style.top = `${startMinutes}px`;
    block.style.height = `${Math.max(endMinutes - startMinutes, 25)}px`;

    const recurringText = event.isRecurring ? "（每週）" : "";

    block.innerHTML = `
      <strong>${escapeHTML(event.title)}${recurringText}</strong>
      <small>${event.start} - ${event.end}</small>
      ${event.note ? `<small>${escapeHTML(event.note)}</small>` : ""}
      <div class="event-actions">
        <button data-action="edit">編輯</button>
        <button data-action="delete">刪除</button>
      </div>
    `;

    block.querySelector('[data-action="edit"]')
      .addEventListener("click", () => editEvent(event));

    block.querySelector('[data-action="delete"]')
      .addEventListener("click", () => deleteEvent(event));

    eventsLayer.appendChild(block);
  });
}

// ========================================
// 行程編輯
// ========================================

function editEvent(event) {
  const newTitle = prompt("修改行程名稱：", event.title);

  if (newTitle === null) return;

  const title = newTitle.trim();

  if (!title) {
    alert("行程名稱不能空白。");
    return;
  }

  const newStart = prompt("修改開始時間（HH:MM）：", event.start);
  if (newStart === null) return;

  const newEnd = prompt("修改結束時間（HH:MM）：", event.end);
  if (newEnd === null) return;

  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

  if (!timePattern.test(newStart) ||
      !timePattern.test(newEnd) ||
      newEnd <= newStart) {
    alert("時間格式不正確，或結束時間早於開始時間。");
    return;
  }

  const newNote = prompt("修改備註：", event.note || "");
  if (newNote === null) return;

  const original = data.events.find(item => item.id === event.id);
  if (!original) return;

  if (original.repeat === "weekly") {
    const choice = prompt(
      "請輸入修改範圍：\n1 = 只修改這一天\n2 = 修改整個重複系列",
      "1"
    );

    if (choice === null) return;

    if (choice === "1") {
      // 將原本系列在當天的出現排除
      original.exceptions = original.exceptions || [];

      if (!original.exceptions.includes(selectedDate)) {
        original.exceptions.push(selectedDate);
      }

      // 新增當天的單次行程
      data.events.push({
        id: makeId(),
        title,
        start: newStart,
        end: newEnd,
        note: newNote,
        date: selectedDate,
        repeat: "none",
        exceptions: []
      });
    } else if (choice === "2") {
      original.title = title;
      original.start = newStart;
      original.end = newEnd;
      original.note = newNote;
    } else {
      alert("輸入無效，沒有修改。");
      return;
    }
  } else {
    original.title = title;
    original.start = newStart;
    original.end = newEnd;
    original.note = newNote;
  }

  saveData();
  renderAll();
}

// ========================================
// 行程刪除
// ========================================

function deleteEvent(event) {
  const original = data.events.find(item => item.id === event.id);
  if (!original) return;

  if (original.repeat === "weekly") {
    const choice = prompt(
      "請選擇刪除範圍：\n1 = 只刪除這一天\n2 = 刪除整個重複系列",
      "1"
    );

    if (choice === null) return;

    if (choice === "1") {
      original.exceptions = original.exceptions || [];

      if (!original.exceptions.includes(selectedDate)) {
        original.exceptions.push(selectedDate);
      }
    } else if (choice === "2") {
      if (!confirm("確定刪除整個每週重複系列嗎？")) {
        return;
      }

      data.events = data.events.filter(item => item.id !== event.id);
    } else {
      alert("輸入無效。");
      return;
    }
  } else {
    if (!confirm("確定刪除這個行程嗎？")) return;

    data.events = data.events.filter(item => item.id !== event.id);
  }

  saveData();
  renderAll();
}

// ========================================
// 待辦事項
// ========================================

document.getElementById("taskForm").addEventListener("submit", event => {
  event.preventDefault();

  const input = document.getElementById("taskInput");
  const title = input.value.trim();

  if (!title) return;

  data.tasks.push({
    id: makeId(),
    title,
    date: selectedDate,
    completed: false,
    selectedForDelete: false
  });

  input.value = "";
  saveData();
  renderTasks();
});

function renderTasks() {
  const list = document.getElementById("taskList");
  list.innerHTML = "";

  const tasks = data.tasks.filter(task => task.date === selectedDate);

  if (tasks.length === 0) {
    list.innerHTML = '<li class="task-empty">目前沒有待辦事項。</li>';
    return;
  }

  tasks.forEach(task => {
    const li = document.createElement("li");
    li.className = "task-item";

    if (task.completed) {
      li.classList.add("completed");
    }

    li.innerHTML = `
      <input type="checkbox" class="delete-select"
        aria-label="選取刪除">
      <input type="checkbox" class="complete-select"
        aria-label="完成待辦">
      <span class="task-name">${escapeHTML(task.title)}</span>
    `;

    const deleteCheckbox = li.querySelector(".delete-select");
    const completeCheckbox = li.querySelector(".complete-select");

    deleteCheckbox.checked = Boolean(task.selectedForDelete);
    completeCheckbox.checked = Boolean(task.completed);

    deleteCheckbox.addEventListener("change", () => {
      task.selectedForDelete = deleteCheckbox.checked;
      saveData();
    });

    completeCheckbox.addEventListener("change", () => {
      task.completed = completeCheckbox.checked;
      saveData();
      renderTasks();
    });

    list.appendChild(li);
  });
}

document.getElementById("deleteTasksBtn").addEventListener("click", () => {
  const selected = data.tasks.filter(task =>
    task.date === selectedDate && task.selectedForDelete
  );

  if (selected.length === 0) {
    alert("請先勾選要刪除的待辦事項。");
    return;
  }

  if (!confirm(`確定刪除選取的 ${selected.length} 項待辦事項嗎？`)) {
    return;
  }

  data.tasks = data.tasks.filter(task =>
    !(task.date === selectedDate && task.selectedForDelete)
  );

  saveData();
  renderTasks();
});

// ========================================
// 番茄鐘
// ========================================

const FOCUS_DURATION = 25 * 60 * 1000;
const BREAK_DURATION = 5 * 60 * 1000;

let pomodoro = loadPomodoro();

function loadPomodoro() {
  try {
    const saved = JSON.parse(localStorage.getItem(POMODORO_KEY));

    if (saved && typeof saved === "object") {
      return {
        running: Boolean(saved.running),
        mode: saved.mode === "break" ? "break" : "focus",
        endAt: Number(saved.endAt) || null,
        remaining: Number(saved.remaining) || FOCUS_DURATION,
        focusTotalMs: Number(saved.focusTotalMs) || 0,
        lastUpdate: Number(saved.lastUpdate) || null
      };
    }
  } catch (error) {
    console.error("讀取番茄鐘資料失敗：", error);
  }

  return {
    running: false,
    mode: "focus",
    endAt: null,
    remaining: FOCUS_DURATION,
    focusTotalMs: 0,
    lastUpdate: null
  };
}

function savePomodoro() {
  localStorage.setItem(POMODORO_KEY, JSON.stringify(pomodoro));
}

function showPomodoroNotification(message) {
  if ("Notification" in window &&
      Notification.permission === "granted") {
    new Notification("Daily Flow 番茄鐘", {
      body: message
    });
  } else if (document.visibilityState === "visible") {
    alert(message);
  }
}

async function requestNotificationPermission() {
  if ("Notification" in window &&
      Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch (error) {
      console.log("無法取得通知權限。", error);
    }
  }
}

function startPomodoro() {
  if (pomodoro.running) return;

  requestNotificationPermission();

  pomodoro.running = true;
  pomodoro.endAt = Date.now() + pomodoro.remaining;
  pomodoro.lastUpdate = Date.now();

  savePomodoro();
  updatePomodoroDisplay();
}

function stopPomodoro() {
  if (pomodoro.running) {
    const now = Date.now();

    if (pomodoro.mode === "focus" && pomodoro.lastUpdate) {
      const elapsed = Math.max(0, now - pomodoro.lastUpdate);
      const remainingBefore = Math.max(0, pomodoro.endAt - pomodoro.lastUpdate);

      pomodoro.focusTotalMs += Math.min(elapsed, remainingBefore);
    }
  }

  pomodoro.running = false;
  pomodoro.mode = "focus";
  pomodoro.endAt = null;
  pomodoro.remaining = FOCUS_DURATION;
  pomodoro.lastUpdate = null;

  savePomodoro();
  updatePomodoroDisplay();
}

function updatePomodoro() {
  if (!pomodoro.running) {
    updatePomodoroDisplay();
    return;
  }

  const now = Date.now();

  // 專注期間累積實際經過的時間
  if (pomodoro.mode === "focus" && pomodoro.lastUpdate) {
    const elapsed = Math.max(0, now - pomodoro.lastUpdate);
    const remainingBefore = Math.max(0, pomodoro.endAt - pomodoro.lastUpdate);

    pomodoro.focusTotalMs += Math.min(elapsed, remainingBefore);
  }

  pomodoro.lastUpdate = now;
  pomodoro.remaining = Math.max(0, pomodoro.endAt - now);

  if (pomodoro.remaining <= 0) {
    if (pomodoro.mode === "focus") {
      showPomodoroNotification("已完成 25 分鐘專注！現在開始休息 5 分鐘。");

      pomodoro.mode = "break";
      pomodoro.remaining = BREAK_DURATION;
      pomodoro.endAt = now + BREAK_DURATION;
    } else {
      showPomodoroNotification("休息時間結束！下一輪 25 分鐘專注開始。");

      pomodoro.mode = "focus";
      pomodoro.remaining = FOCUS_DURATION;
      pomodoro.endAt = now + FOCUS_DURATION;
    }
  }

  savePomodoro();
  updatePomodoroDisplay();
}

function updatePomodoroDisplay() {
  const remaining = Math.max(0, pomodoro.remaining);

  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  document.getElementById("pomodoroTimer").textContent =
    `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  document.getElementById("pomodoroMode").textContent =
    pomodoro.mode === "focus" ? "專注時間" : "休息時間";

  const totalMinutes = Math.floor(pomodoro.focusTotalMs / 60000);

  document.getElementById("focusTotal").textContent =
    `${totalMinutes} 分鐘`;
}

document.getElementById("pomodoroStart").addEventListener("click", startPomodoro);
document.getElementById("pomodoroStop").addEventListener("click", stopPomodoro);

setInterval(updatePomodoro, 1000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    updatePomodoro();
  }
});

window.addEventListener("focus", updatePomodoro);

// ========================================
// Habit Tracker
// ========================================

function isHabitCompleted(habit, date) {
  return Array.isArray(habit.completedDates) &&
    habit.completedDates.includes(date);
}

function getHabitTotal(habit) {
  return Array.isArray(habit.completedDates)
    ? habit.completedDates.length
    : 0;
}

function getCurrentHabitStreak(habit) {
  const completed = new Set(habit.completedDates || []);
  let cursor = todayString();

  // 今天尚未打卡時，從昨天開始計算
  if (!completed.has(cursor)) {
    cursor = shiftDate(cursor, -1);
  }

  let streak = 0;

  while (completed.has(cursor)) {
    streak++;
    cursor = shiftDate(cursor, -1);
  }

  return streak;
}

function getBestHabitStreak(habit) {
  const dates = [...new Set(habit.completedDates || [])].sort();

  if (dates.length === 0) return 0;

  let best = 1;
  let current = 1;

  for (let i = 1; i < dates.length; i++) {
    if (shiftDate(dates[i - 1], 1) === dates[i]) {
      current++;
    } else {
      current = 1;
    }

    best = Math.max(best, current);
  }

  return best;
}

function renderHabits() {
  const list = document.getElementById("habitList");
  list.innerHTML = "";

  const completedCount = data.habits.filter(habit =>
    isHabitCompleted(habit, habitSelectedDate)
  ).length;

  const totalChecks = data.habits.reduce((sum, habit) =>
    sum + getHabitTotal(habit), 0
  );

  document.getElementById("habitDateText").textContent =
    habitSelectedDate;

  document.getElementById("habitCompleted").textContent =
    completedCount;

  document.getElementById("habitTotalCount").textContent =
    data.habits.length;

  document.getElementById("habitTotalChecks").textContent =
    totalChecks;

  if (data.habits.length === 0) {
    list.innerHTML = `
      <div class="habit-empty">
        還沒有建立習慣，新增第一個想培養的習慣吧！
      </div>
    `;
    return;
  }

  data.habits.forEach(habit => {
    const checked = isHabitCompleted(habit, habitSelectedDate);

    const card = document.createElement("div");
    card.className = "habit-card";

    card.innerHTML = `
      <div class="habit-info">
        <h3>${escapeHTML(habit.name)}</h3>
        <p>${escapeHTML(habit.description || "尚未設定備註")}</p>
        <div class="habit-stats">
          <span>累積 ${getHabitTotal(habit)} 天</span>
          <span>目前連續 ${getCurrentHabitStreak(habit)} 天</span>
          <span>最佳連續 ${getBestHabitStreak(habit)} 天</span>
        </div>
      </div>

      <div class="habit-card-actions">
        <button class="habit-check-btn ${checked ? "checked" : ""}">
          ${checked ? "✓ 已打卡" : "＋ 打卡"}
        </button>
        <button class="habit-delete-btn">刪除</button>
      </div>
    `;

    card.querySelector(".habit-check-btn").addEventListener("click", () => {
      toggleHabit(habit.id);
    });

    card.querySelector(".habit-delete-btn").addEventListener("click", () => {
      deleteHabit(habit.id);
    });

    list.appendChild(card);
  });
}

document.getElementById("habitForm").addEventListener("submit", event => {
  event.preventDefault();

  const nameInput = document.getElementById("habitName");
  const descriptionInput = document.getElementById("habitDescription");

  const name = nameInput.value.trim();
  const description = descriptionInput.value.trim();

  if (!name) return;

  data.habits.push({
    id: makeId(),
    name,
    description,
    completedDates: []
  });

  nameInput.value = "";
  descriptionInput.value = "";

  saveData();
  renderHabits();
});

function toggleHabit(id) {
  const habit = data.habits.find(item => item.id === id);
  if (!habit) return;

  habit.completedDates = habit.completedDates || [];

  if (habit.completedDates.includes(habitSelectedDate)) {
    habit.completedDates = habit.completedDates.filter(
      date => date !== habitSelectedDate
    );
  } else {
    habit.completedDates.push(habitSelectedDate);
    habit.completedDates.sort();
  }

  saveData();
  renderHabits();
}

function deleteHabit(id) {
  const habit = data.habits.find(item => item.id === id);
  if (!habit) return;

  if (!confirm(`確定刪除習慣「${habit.name}」及其所有打卡紀錄嗎？`)) {
    return;
  }

  data.habits = data.habits.filter(item => item.id !== id);

  saveData();
  renderHabits();
}

// ========================================
// 習慣日期切換
// ========================================

document.getElementById("habitPrevDay").addEventListener("click", () => {
  habitSelectedDate = shiftDate(habitSelectedDate, -1);
  renderHabits();
});

document.getElementById("habitNextDay").addEventListener("click", () => {
  habitSelectedDate = shiftDate(habitSelectedDate, 1);
  renderHabits();
});

document.getElementById("habitTodayBtn").addEventListener("click", () => {
  habitSelectedDate = todayString();
  renderHabits();
});

// ========================================
// JSON 備份匯出
// ========================================

document.getElementById("exportBtn").addEventListener("click", () => {
  const backup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks: data.tasks,
    events: data.events,
    habits: data.habits
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `daily-flow-backup-${todayString()}.json`;
  link.click();

  URL.revokeObjectURL(url);
});

// ========================================
// JSON 備份匯入
// ========================================

document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});

document.getElementById("importFile").addEventListener("change", async event => {
  const file = event.target.files[0];

  if (!file) return;

  try {
    const text = await file.text();
    const importedData = JSON.parse(text);

    if (
      !importedData ||
      !Array.isArray(importedData.tasks) ||
      !Array.isArray(importedData.events)
    ) {
      throw new Error("備份檔案格式不正確。");
    }

    if (!confirm("匯入備份會覆蓋目前的待辦、行程與習慣資料，確定繼續嗎？")) {
      event.target.value = "";
      return;
    }

    data = {
      tasks: importedData.tasks,
      events: importedData.events,
      habits: Array.isArray(importedData.habits)
        ? importedData.habits
        : []
    };

    // 清除選取狀態，避免舊資料的刪除勾選被帶入
    data.tasks.forEach(task => {
      task.selectedForDelete = false;
    });

    saveData();
    renderAll();

    alert("備份還原成功！");
  } catch (error) {
    alert("匯入失敗：" + error.message);
  }

  event.target.value = "";
});

// ========================================
// 啟動
// ========================================

renderAll();
updatePomodoroDisplay();
