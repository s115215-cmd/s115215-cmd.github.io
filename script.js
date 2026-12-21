
"use strict";

// ========================================
// 基本設定
// ========================================

const STORAGE_KEY = "daily-flow-v1";
const POMO_KEY = "daily-flow-pomodoro-v1";

const FOCUS_TIME = 25 * 60 * 1000;
const BREAK_TIME = 5 * 60 * 1000;

let selectedDate = getDateKey(new Date());

// ========================================
// 日期工具
// ========================================

function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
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

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// ========================================
// 一般資料儲存
// ========================================

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) {
      return { tasks: [], events: [] };
    }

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

let data = loadData();

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

    const status = document.getElementById("saveStatus");
    if (status) {
      status.textContent = "已自動儲存 ✓";
    }
  } catch (error) {
    alert("儲存失敗，請檢查瀏覽器儲存空間。");
    console.error(error);
  }
}

// ========================================
// 畫面總更新
// ========================================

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

// ========================================
// 待辦事項
// ========================================

function getTodayTasks() {
  return data.tasks.filter(task => task.date === selectedDate);
}

function renderTasks() {
  const list = document.getElementById("taskList");
  const tasks = getTodayTasks();

  list.innerHTML = "";

  const unfinished = tasks.filter(task => !task.done).length;

  document.getElementById("taskCount").textContent =
    `${unfinished} 項未完成`;

  if (tasks.length === 0) {
    list.innerHTML =
      '<li class="empty">今天還沒有待辦事項</li>';
    return;
  }

  tasks.forEach(task => {
    const li = document.createElement("li");
    li.className = "task-item";

    // 完成 checkbox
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

    // 任務文字
    const text = document.createElement("span");
    text.className = "task-text" + (task.done ? " done" : "");
    text.textContent = task.title;

    // 刪除選取 checkbox
    const selectCheckbox = document.createElement("input");
    selectCheckbox.type = "checkbox";
    selectCheckbox.className = "task-select";
    selectCheckbox.title = "選取以刪除";

    li.append(doneCheckbox, text, selectCheckbox);
    list.appendChild(li);
  });
}

// 新增待辦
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
  const selectedIds = new Set();

  document.querySelectorAll(".task-item").forEach(item => {
    const checkbox = item.querySelector(".task-select");

    if (checkbox && checkbox.checked) {
      const index = [...item.parentElement.children].indexOf(item);
      const task = getTodayTasks()[index];

      if (task) {
        selectedIds.add(task.id);
      }
    }
  });

  if (selectedIds.size === 0) {
    alert("請先勾選要刪除的待辦事項。");
    return;
  }

  if (!confirm(`確定要刪除選取的 ${selectedIds.size} 項待辦事項嗎？`)) {
    return;
  }

  data.tasks = data.tasks.filter(task => !selectedIds.has(task.id));

  saveData();
  renderTasks();
});

// ========================================
// 行程管理
// ========================================

function getTodayEvents() {
  return data.events
    .filter(item => item.date === selectedDate)
    .sort((a, b) => a.start.localeCompare(b.start));
}

// 新增行程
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

// 顯示行程
function renderEvents() {
  const list = document.getElementById("eventList");
  const events = getTodayEvents();

  list.innerHTML = "";

  if (events.length === 0) {
    list.innerHTML =
      '<div class="empty">今天還沒有安排行程</div>';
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

      data.events = data.events.filter(
        event => event.id !== item.id
      );

      saveData();
      renderEvents();
      renderTimeline();
    });

    card.append(content, deleteBtn);
    list.appendChild(card);
  });
}

// ========================================
// 全天時間軸
// ========================================

function renderTimeline() {
  const timeline = document.getElementById("timeline");
  timeline.innerHTML = "";

  // 00:00 至 23:00
  for (let hour = 0; hour < 24; hour++) {
    const label = document.createElement("div");

    label.className = "hour-label";
    label.style.top = `${hour * 60}px`;

    label.textContent =
      `${String(hour).padStart(2, "0")}:00`;

    timeline.appendChild(label);
  }

  // 顯示當日行程
  getTodayEvents().forEach(item => {
    const [startHour, startMinute] =
      item.start.split(":").map(Number);

    const [endHour, endMinute] =
      item.end.split(":").map(Number);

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

// ========================================
// 日期切換
// ========================================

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

// ========================================
// 番茄鐘資料
// ========================================

function createPomodoroState() {
  return {
    phase: "focus",
    running: false,
    remainingMs: FOCUS_TIME,
    phaseDurationMs: FOCUS_TIME,
    endAt: null,
    totalFocusMs: 0,
    totalDate: getDateKey(new Date())
  };
}

function loadPomodoro() {
  try {
    const saved = localStorage.getItem(POMO_KEY);

    if (!saved) {
      return createPomodoroState();
    }

    const parsed = JSON.parse(saved);

    if (
      !parsed ||
      !["focus", "break"].includes(parsed.phase) ||
      typeof parsed.remainingMs !== "number" ||
      !Number.isFinite(parsed.remainingMs) ||
      parsed.remainingMs < 0 ||
      typeof parsed.totalFocusMs !== "number" ||
      !Number.isFinite(parsed.totalFocusMs) ||
      parsed.totalFocusMs < 0
    ) {
      return createPomodoroState();
    }

    return {
      ...createPomodoroState(),
      ...parsed,
      running: parsed.running === true,
      endAt: Number.isFinite(parsed.endAt) ? parsed.endAt : null
    };
  } catch (error) {
    console.error("番茄鐘資料讀取失敗：", error);
    return createPomodoroState();
  }
}

let pomo = loadPomodoro();

function savePomodoro() {
  try {
    localStorage.setItem(POMO_KEY, JSON.stringify(pomo));
  } catch (error) {
    console.error("番茄鐘儲存失敗：", error);
  }
}

// 每日專注時間歸零
function checkPomodoroDate() {
  const today = getDateKey(new Date());

  if (pomo.totalDate !== today) {
    pomo.totalDate = today;
    pomo.totalFocusMs = 0;
    savePomodoro();
  }
}

// ========================================
// 番茄鐘時間格式
// ========================================

function formatClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return (
    String(minutes).padStart(2, "0") +
    ":" +
    String(remainingSeconds).padStart(2, "0")
  );
}

function formatTotal(ms) {
  const seconds = Math.floor(ms / 1000);

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  return (
    String(hours).padStart(2, "0") +
    ":" +
    String(minutes).padStart(2, "0") +
    ":" +
    String(remainingSeconds).padStart(2, "0")
  );
}

// 取得剩餘時間
function getPomodoroRemaining() {
  if (!pomo.running || !pomo.endAt) {
    return pomo.remainingMs;
  }

  return Math.max(0, pomo.endAt - Date.now());
}

// 取得今日累積時間
function getPomodoroTotal() {
  let total = pomo.totalFocusMs;

  if (pomo.running && pomo.phase === "focus") {
    const remaining = getPomodoroRemaining();

    total += Math.max(
      0,
      pomo.phaseDurationMs - remaining
    );
  }

  return total;
}

// ========================================
// 番茄鐘畫面
// ========================================

function renderPomodoro() {
  const timer = document.getElementById("pomodoroTimer");
  const phase = document.getElementById("pomodoroPhase");
  const progress = document.getElementById("pomodoroProgress");
  const total = document.getElementById("pomodoroTotal");
  const startBtn = document.getElementById("pomodoroStart");

  if (!timer || !phase || !progress || !total) return;

  const remaining = getPomodoroRemaining();

  timer.textContent = formatClock(remaining);

  if (pomo.phase === "focus") {
    phase.textContent = pomo.running
      ? "🌱 專注中"
      : "🌱 準備專注";
  } else {
    phase.textContent = pomo.running
      ? "☕ 休息時間"
      : "☕ 準備休息";
  }

  const percentage =
    pomo.phaseDurationMs > 0
      ? ((pomo.phaseDurationMs - remaining) /
          pomo.phaseDurationMs) * 100
      : 0;

  progress.style.width =
    Math.min(100, Math.max(0, percentage)) + "%";

  total.textContent = formatTotal(getPomodoroTotal());

  if (startBtn) {
    startBtn.disabled = pomo.running;
    startBtn.textContent = pomo.running
      ? "計時中..."
      : "開始 / 繼續";
  }
}

// ========================================
// 番茄鐘通知
// ========================================

async function requestPomodoroNotification() {
  if (!("Notification" in window)) {
    return;
  }

  if (Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch (error) {
      console.log("無法取得通知權限：", error);
    }
  }
}

function notifyPomodoro(title, message) {
  if (
    document.hidden &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      new Notification(title, {
        body: message
      });
      return;
    } catch (error) {
      console.log("通知顯示失敗：", error);
    }
  }

  alert(title + "\n\n" + message);
}

// ========================================
// 番茄鐘階段切換
// ========================================

function switchPomodoroPhase() {
  if (pomo.phase === "focus") {
    // 完成 25 分鐘專注
    pomo.totalFocusMs += pomo.phaseDurationMs;

    pomo.phase = "break";
    pomo.remainingMs = BREAK_TIME;
    pomo.phaseDurationMs = BREAK_TIME;

    pomo.running = true;
    pomo.endAt = Date.now() + BREAK_TIME;

    savePomodoro();
    renderPomodoro();

    notifyPomodoro(
      "🎉 專注 25 分鐘完成！",
      "做得很好！現在休息 5 分鐘吧。"
    );

  } else {
    // 完成 5 分鐘休息
    pomo.phase = "focus";
    pomo.remainingMs = FOCUS_TIME;
    pomo.phaseDurationMs = FOCUS_TIME;

    pomo.running = true;
    pomo.endAt = Date.now() + FOCUS_TIME;

    savePomodoro();
    renderPomodoro();

    notifyPomodoro(
      "☀️ 休息時間結束！",
      "準備好開始下一輪 25 分鐘專注了嗎？"
    );
  }
}

// ========================================
// 番茄鐘更新
// ========================================

function updatePomodoro() {
  checkPomodoroDate();

  if (!pomo.running) {
    renderPomodoro();
    return;
  }

  const remaining = getPomodoroRemaining();

  if (remaining <= 0) {
    switchPomodoroPhase();
  } else {
    renderPomodoro();
  }
}

// ========================================
// 開始 / 繼續
// ========================================

document.getElementById("pomodoroStart")
  .addEventListener("click", async () => {

    if (pomo.running) return;

    await requestPomodoroNotification();

    // 確保時間資料正確
    checkPomodoroDate();

    pomo.running = true;
    pomo.phaseDurationMs = pomo.remainingMs;
    pomo.endAt = Date.now() + pomo.remainingMs;

    savePomodoro();
    renderPomodoro();
  });

// ========================================
// 停止 / 暫停
// ========================================

document.getElementById("pomodoroStop")
  .addEventListener("click", () => {

    if (!pomo.running) return;

    const remaining = getPomodoroRemaining();

    // 專注期間只累積實際已經專注的時間
    if (pomo.phase === "focus") {
      const elapsed =
        pomo.phaseDurationMs - remaining;

      pomo.totalFocusMs += Math.max(0, elapsed);
    }

    pomo.remainingMs = remaining;
    pomo.phaseDurationMs = remaining;
    pomo.running = false;
    pomo.endAt = null;

    savePomodoro();
    renderPomodoro();
  });

// ========================================
// 背景計時與重新載入校正
// ========================================

// 每秒更新畫面。
// 計時依照 Date.now() 的時間戳記，而不是單純累加秒數。
setInterval(updatePomodoro, 1000);

// 切換回分頁時重新校正
document.addEventListener("visibilitychange", () => {
  updatePomodoro();
});

// 重新開啟網頁時也校正
window.addEventListener("focus", () => {
  updatePomodoro();
});

// ========================================
// 匯出備份
// ========================================

document.getElementById("exportBtn").addEventListener("click", () => {
  const backup = {
    app: "daily-flow",
    version: 2,
    exportedAt: new Date().toISOString(),
    tasks: data.tasks,
    events: data.events,
    pomodoro: pomo
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download =
    `每日時間管理備份_${getDateKey(new Date())}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// ========================================
// 匯入還原
// ========================================

document.getElementById("importBtn").addEventListener("click", () => {
  document.getElementById("importFile").click();
});

document.getElementById("importFile")
  .addEventListener("change", async event => {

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
        `備份檔包含 ${backup.tasks.length} 項待辦事項、` +
        `${backup.events.length} 個行程。\n\n` +
        "匯入後會取代目前瀏覽器內的資料，確定要還原嗎？\n\n" +
        "建議先匯出目前資料作為備份。"
      );

      if (!confirmed) return;

      data = {
        tasks: backup.tasks,
        events: backup.events
      };

      // 還原番茄鐘資料
      if (
        backup.pomodoro &&
        ["focus", "break"].includes(backup.pomodoro.phase) &&
        typeof backup.pomodoro.remainingMs === "number" &&
        Number.isFinite(backup.pomodoro.remainingMs) &&
        backup.pomodoro.remainingMs >= 0 &&
        typeof backup.pomodoro.totalFocusMs === "number" &&
        Number.isFinite(backup.pomodoro.totalFocusMs) &&
        backup.pomodoro.totalFocusMs >= 0
      ) {
        pomo = {
          ...createPomodoroState(),
          ...backup.pomodoro,
          running: backup.pomodoro.running === true,
          endAt: Number.isFinite(backup.pomodoro.endAt)
            ? backup.pomodoro.endAt
            : null
        };
      } else {
        pomo = createPomodoroState();
      }

      checkPomodoroDate();

      saveData();
      savePomodoro();

      renderAll();
      renderPomodoro();

      updatePomodoro();

      alert("資料已成功匯入還原！");
    } catch (error) {
      alert("匯入失敗：" + error.message);
    } finally {
      event.target.value = "";
    }
  });

// ========================================
// 網站啟動
// ========================================

checkPomodoroDate();
renderAll();
renderPomodoro();
updatePomodoro();
