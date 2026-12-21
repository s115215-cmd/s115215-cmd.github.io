"use strict";

/* =========================
   資料與基本設定
========================= */

const STORAGE_KEY = "daily-flow-v1";
const POMODORO_KEY = "daily-flow-pomodoro-v1";

const $ = (id) => document.getElementById(id);

const todayString = () => {
  const d = new Date();
  return formatDate(d);
};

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

function addDays(value, amount) {
  const d = parseDate(value);
  d.setDate(d.getDate() + amount);
  return formatDate(d);
}

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function safeRead(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

let data = safeRead(STORAGE_KEY, {
  tasks: {},
  events: []
});

if (!data || typeof data !== "object") {
  data = { tasks: {}, events: [] };
}

if (!data.tasks || typeof data.tasks !== "object") {
  data.tasks = {};
}

if (!Array.isArray(data.events)) {
  data.events = [];
}

let selectedDate = todayString();

/* =========================
   日期卷軸
========================= */

function renderDateScroller() {
  const scroller = $("dateScroller");
  scroller.innerHTML = "";

  // 顯示選取日期前後各 7 天
  for (let offset = -7; offset <= 7; offset++) {
    const date = addDays(selectedDate, offset);
    const d = parseDate(date);

    const button = document.createElement("button");
    button.className = "date-item";

    if (date === selectedDate) button.classList.add("active");
    if (date === todayString()) button.classList.add("today");

    const dayNames = ["日", "一", "二", "三", "四", "五", "六"];

    button.innerHTML = `
      <span class="day-name">${dayNames[d.getDay()]}</span>
      <span class="day-number">${d.getDate()}</span>
    `;

    button.addEventListener("click", () => {
      selectedDate = date;
      renderAll();
    });

    scroller.appendChild(button);
  }

  const active = scroller.querySelector(".active");
  if (active) {
    active.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "center"
    });
  }

  const d = parseDate(selectedDate);

  $("selectedDateTitle").textContent =
    selectedDate === todayString() ? "今日行程" : "日期行程";

  $("selectedDateText").textContent =
    `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

$("prevDay").addEventListener("click", () => {
  selectedDate = addDays(selectedDate, -1);
  renderAll();
});

$("nextDay").addEventListener("click", () => {
  selectedDate = addDays(selectedDate, 1);
  renderAll();
});

$("todayBtn").addEventListener("click", () => {
  selectedDate = todayString();
  renderAll();
});

/* =========================
   每週重複行程
========================= */

// 取得指定日期應該顯示的行程
function getEventsForDate(date) {
  const target = parseDate(date);
  const targetDay = target.getDay();

  const result = [];

  for (const event of data.events) {
    if (!event || !event.id) continue;

    // 一般單次行程
    if (!event.repeat) {
      if (event.date === date) {
        result.push({
          ...event,
          occurrenceDate: date,
          series: false
        });
      }
      continue;
    }

    // 每週重複行程
    const startDate = event.date;
    if (!startDate || date < startDate) continue;

    // 星期必須相同
    const startDay = parseDate(startDate).getDay();
    if (targetDay !== startDay) continue;

    // 如果有設定結束日期，超過就不顯示
    if (event.repeatEndMode === "date") {
      if (event.repeatEndDate && date > event.repeatEndDate) {
        continue;
      }
    }

    result.push({
      ...event,
      occurrenceDate: date,
      series: true
    });
  }

  return result.sort((a, b) =>
    a.start.localeCompare(b.start)
  );
}

// 每週行程建立時，不會複製成大量資料。
// 系統會依照日期自動計算是否應該顯示。

/* =========================
   新增行程
========================= */

$("eventRepeat").addEventListener("change", () => {
  $("repeatOptions").hidden = !$("eventRepeat").checked;
});

$("repeatEndMode").addEventListener("change", () => {
  $("repeatEndDateWrap").hidden =
    $("repeatEndMode").value !== "date";
});

$("eventForm").addEventListener("submit", (e) => {
  e.preventDefault();

  const title = $("eventTitle").value.trim();
  const start = $("eventStart").value;
  const end = $("eventEnd").value;
  const note = $("eventNote").value.trim();
  const repeat = $("eventRepeat").checked;
  const repeatEndMode = $("repeatEndMode").value;
  const repeatEndDate = $("repeatEndDate").value;

  if (!title || !start || !end) {
    alert("請填寫行程名稱及時間。");
    return;
  }

  if (end <= start) {
    alert("結束時間必須晚於開始時間。");
    return;
  }

  if (repeat && repeatEndMode === "date") {
    if (!repeatEndDate) {
      alert("請設定重複行程的結束日期。");
      return;
    }

    if (repeatEndDate < selectedDate) {
      alert("結束日期不能早於行程開始日期。");
      return;
    }
  }

  const newEvent = {
    id: createId(),
    title,
    date: selectedDate,
    start,
    end,
    note,
    repeat,
    repeatEndMode: repeat ? repeatEndMode : null,
    repeatEndDate:
      repeat && repeatEndMode === "date"
        ? repeatEndDate
        : null
  };

  data.events.push(newEvent);
  saveData();

  $("eventForm").reset();
  $("eventStart").value = "09:00";
  $("eventEnd").value = "10:00";
  $("repeatOptions").hidden = true;
  $("repeatEndDateWrap").hidden = true;

  renderAll();
});

/* =========================
   編輯與刪除行程
========================= */

function editEvent(eventId) {
  const event = data.events.find((item) => item.id === eventId);
  if (!event) return;

  const title = prompt("修改行程名稱：", event.title);
  if (title === null) return;

  const newTitle = title.trim();
  if (!newTitle) {
    alert("行程名稱不能空白。");
    return;
  }

  const start = prompt("修改開始時間（例如 09:00）：", event.start);
  if (start === null) return;

  const end = prompt("修改結束時間（例如 10:00）：", event.end);
  if (end === null) return;

  if (!/^\d{2}:\d{2}$/.test(start) ||
      !/^\d{2}:\d{2}$/.test(end) ||
      end <= start) {
    alert("時間格式不正確，或結束時間沒有晚於開始時間。");
    return;
  }

  const note = prompt("修改備註：", event.note || "");
  if (note === null) return;

  const scope = event.repeat
    ? prompt(
        "輸入 1：只修改這一天\n輸入 2：修改整個重複系列",
        "2"
      )
    : "2";

  if (scope === null) return;

  if (event.repeat && scope === "1") {
    // 建立當天的單次例外行程
    const occurrenceDate = selectedDate;

    data.events.push({
      id: createId(),
      title: newTitle,
      date: occurrenceDate,
      start,
      end,
      note,
      repeat: false
    });

    saveData();
    renderAll();
    return;
  }

  event.title = newTitle;
  event.start = start;
  event.end = end;
  event.note = note;

  saveData();
  renderAll();
}

function deleteEvent(eventId) {
  const event = data.events.find((item) => item.id === eventId);
  if (!event) return;

  if (event.repeat) {
    const choice = prompt(
      "刪除方式：\n1：只刪除這一天的行程\n2：停止整個重複系列",
      "1"
    );

    if (choice === null) return;

    if (choice === "1") {
      // 將該日標記為取消，不影響其他星期
      event.exceptions = Array.isArray(event.exceptions)
        ? event.exceptions
        : [];

      if (!event.exceptions.includes(selectedDate)) {
        event.exceptions.push(selectedDate);
      }
    } else if (choice === "2") {
      if (!confirm("確定停止整個每週重複系列嗎？")) return;

      data.events = data.events.filter(
        (item) => item.id !== eventId
      );
    } else {
      return;
    }
  } else {
    if (!confirm("確定刪除這個行程嗎？")) return;

    data.events = data.events.filter(
      (item) => item.id !== eventId
    );
  }

  saveData();
  renderAll();
}

/* =========================
   行程列表
========================= */

function renderEventList() {
  const events = getEventsForDate(selectedDate);
  const list = $("eventList");

  list.innerHTML = "";
  $("eventCount").textContent = `${events.length} 項`;

  if (events.length === 0) {
    list.innerHTML =
      '<div class="empty-message">今天還沒有安排行程。</div>';
    return;
  }

  events.forEach((event) => {
    // 被取消的單日例外不顯示
    if (
      event.series &&
      Array.isArray(event.exceptions) &&
      event.exceptions.includes(selectedDate)
    ) {
      return;
    }

    const item = document.createElement("div");
    item.className = "event-item";

    const info = document.createElement("div");
    info.className = "event-info";

    const title = document.createElement("strong");
    title.textContent = event.title;

    const time = document.createElement("small");
    time.textContent =
      `${event.start} – ${event.end}` +
      (event.series ? " · 每週重複" : "");

    const note = document.createElement("small");
    note.textContent = event.note || "";

    info.append(title, time, note);

    const actions = document.createElement("div");
    actions.className = "event-actions";

    const edit = document.createElement("button");
    edit.textContent = "編輯";
    edit.addEventListener("click", () => editEvent(event.id));

    const del = document.createElement("button");
    del.textContent = "刪除";
    del.className = "delete-btn";
    del.addEventListener("click", () => deleteEvent(event.id));

    actions.append(edit, del);
    item.append(info, actions);
    list.appendChild(item);
  });
}

/* =========================
   時間軸
========================= */

function renderTimeline() {
  const timeline = $("timeline");
  timeline.innerHTML = "";

  for (let hour = 0; hour < 24; hour++) {
    const row = document.createElement("div");
    row.className = "timeline-hour";

    const label = document.createElement("span");
    label.className = "hour-label";
    label.textContent = `${String(hour).padStart(2, "0")}:00`;

    row.appendChild(label);
    timeline.appendChild(row);
  }

  const events = getEventsForDate(selectedDate).filter((event) => {
    return !(
      event.series &&
      Array.isArray(event.exceptions) &&
      event.exceptions.includes(selectedDate)
    );
  });

  events.forEach((event) => {
    const [startHour, startMinute] = event.start.split(":").map(Number);
    const [endHour, endMinute] = event.end.split(":").map(Number);

    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;

    const block = document.createElement("div");
    block.className = "timeline-event";

    block.style.top = `${startMinutes}px`;
    block.style.height = `${Math.max(24, endMinutes - startMinutes)}px`;

    const title = document.createElement("strong");
    title.textContent = event.title;

    const time = document.createElement("small");
    time.textContent = `${event.start}–${event.end}`;

    block.append(title, time);

    const layer = timeline.querySelector(".timeline-events");

    if (!layer) {
      const newLayer = document.createElement("div");
      newLayer.className = "timeline-events";
      timeline.appendChild(newLayer);
      newLayer.appendChild(block);
    } else {
      layer.appendChild(block);
    }
  });
}

/* =========================
   待辦事項
========================= */

function getTasks() {
  if (!Array.isArray(data.tasks[selectedDate])) {
    data.tasks[selectedDate] = [];
  }
  return data.tasks[selectedDate];
}

$("taskForm").addEventListener("submit", (e) => {
  e.preventDefault();

  const input = $("taskInput");
  const title = input.value.trim();

  if (!title) return;

  getTasks().push({
    id: createId(),
    title,
    completed: false,
    selected: false
  });

  input.value = "";
  saveData();
  renderTasks();
});

function renderTasks() {
  const tasks = getTasks();
  const list = $("taskList");

  list.innerHTML = "";

  $("taskCount").textContent = `${tasks.length} 項`;

  if (tasks.length === 0) {
    list.innerHTML =
      '<div class="empty-message">目前沒有待辦事項。</div>';
    return;
  }

  tasks.forEach((task) => {
    const item = document.createElement("div");
    item.className = "task-item";

    if (task.completed) item.classList.add("completed");

    const completed = document.createElement("input");
    completed.type = "checkbox";
    completed.checked = Boolean(task.completed);
    completed.title = "標記完成";

    completed.addEventListener("change", () => {
      task.completed = completed.checked;
      saveData();
      renderTasks();
    });

    const title = document.createElement("span");
    title.textContent = task.title;

    const selected = document.createElement("input");
    selected.type = "checkbox";
    selected.checked = Boolean(task.selected);
    selected.title = "選取刪除";

    selected.addEventListener("change", () => {
      task.selected = selected.checked;
      saveData();
    });

    item.append(completed, title, selected);
    list.appendChild(item);
  });
}

$("deleteTasksBtn").addEventListener("click", () => {
  const tasks = getTasks();
  const selected = tasks.filter((task) => task.selected);

  if (selected.length === 0) {
    alert("請先勾選要刪除的待辦事項。");
    return;
  }

  if (!confirm(`確定刪除選取的 ${selected.length} 項待辦事項嗎？`)) {
    return;
  }

  data.tasks[selectedDate] = tasks.filter((task) => !task.selected);

  saveData();
  renderTasks();
});

/* =========================
   番茄鐘
========================= */

const FOCUS_MS = 25 * 60 * 1000;
const BREAK_MS = 5 * 60 * 1000;

let pomodoro = safeRead(POMODORO_KEY, {
  phase: "focus",
  running: false,
  remainingMs: FOCUS_MS,
  endAt: null,
  totalFocusMs: 0,
  totalDate: todayString(),
  lastTick: null
});

function savePomodoro() {
  localStorage.setItem(POMODORO_KEY, JSON.stringify(pomodoro));
}

function checkPomodoroDate() {
  const today = todayString();

  if (pomodoro.totalDate !== today) {
    pomodoro.totalDate = today;
    pomodoro.totalFocusMs = 0;
    savePomodoro();
  }
}

function formatClock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function renderPomodoro() {
  checkPomodoroDate();

  $("pomodoroDisplay").textContent =
    formatClock(pomodoro.remainingMs);

  $("pomodoroPhaseLabel").textContent =
    pomodoro.phase === "focus" ? "專注時間" : "休息時間";

  $("pomodoroStatus").textContent =
    pomodoro.running
      ? "計時進行中，切換分頁也會持續計算。"
      : "按下開始即可啟動計時。";

  const minutes = Math.floor(pomodoro.totalFocusMs / 60000);
  const seconds = Math.floor((pomodoro.totalFocusMs % 60000) / 1000);

  $("focusTotal").textContent =
    seconds > 0 ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分鐘`;
}

function showPomodoroNotice(message) {
  if ("Notification" in window &&
      Notification.permission === "granted") {
    new Notification("Daily Flow 番茄鐘", {
      body: message
    });
  } else if (!document.hidden) {
    alert(message);
  }
}

function startPomodoro() {
  if (pomodoro.running) return;

  if (pomodoro.remainingMs <= 0) {
    pomodoro.remainingMs =
      pomodoro.phase === "focus" ? FOCUS_MS : BREAK_MS;
  }

  pomodoro.running = true;
  pomodoro.endAt = Date.now() + pomodoro.remainingMs;

  savePomodoro();
  renderPomodoro();
}

function stopPomodoro() {
  if (!pomodoro.running) return;

  const now = Date.now();
  const remaining = Math.max(0, pomodoro.endAt - now);

  if (pomodoro.phase === "focus") {
    const elapsed = Math.max(0, pomodoro.remainingMs - remaining);
    pomodoro.totalFocusMs += elapsed;
  }

  pomodoro.remainingMs = remaining;
  pomodoro.running = false;
  pomodoro.endAt = null;

  savePomodoro();
  renderPomodoro();
}

function resetPomodoro() {
  if (!confirm("確定重設番茄鐘嗎？")) return;

  pomodoro.phase = "focus";
  pomodoro.running = false;
  pomodoro.remainingMs = FOCUS_MS;
  pomodoro.endAt = null;

  savePomodoro();
  renderPomodoro();
}

function switchPomodoroPhase() {
  if (pomodoro.phase === "focus") {
    pomodoro.totalFocusMs += FOCUS_MS;
    pomodoro.phase = "break";
    pomodoro.remainingMs = BREAK_MS;

    showPomodoroNotice("已完成 25 分鐘專注！現在休息 5 分鐘。");
  } else {
    pomodoro.phase = "focus";
    pomodoro.remainingMs = FOCUS_MS;

    showPomodoroNotice("休息時間結束！新一輪 25 分鐘專注開始。");
  }

  // 自動開始下一階段
  pomodoro.running = true;
  pomodoro.endAt = Date.now() + pomodoro.remainingMs;

  savePomodoro();
}

function updatePomodoro() {
  checkPomodoroDate();

  if (!pomodoro.running || !pomodoro.endAt) {
    renderPomodoro();
    return;
  }

  const remaining = pomodoro.endAt - Date.now();

  if (remaining <= 0) {
    // 避免瀏覽器背景節流造成時間落後
    let safety = 0;

    while (pomodoro.running &&
           pomodoro.endAt &&
           Date.now() >= pomodoro.endAt &&
           safety < 20) {
      const oldEnd = pomodoro.endAt;
      const nextPhase = pomodoro.phase === "focus" ? "break" : "focus";

      if (pomodoro.phase === "focus") {
        pomodoro.totalFocusMs += FOCUS_MS;
      }

      pomodoro.phase = nextPhase;
      pomodoro.remainingMs =
        nextPhase === "focus" ? FOCUS_MS : BREAK_MS;

      pomodoro.endAt =
        oldEnd + pomodoro.remainingMs;

      showPomodoroNotice(
        nextPhase === "break"
          ? "已完成 25 分鐘專注！現在休息 5 分鐘。"
          : "休息時間結束！新一輪 25 分鐘專注開始。"
      );

      safety++;
    }

    if (pomodoro.endAt && Date.now() < pomodoro.endAt) {
      pomodoro.remainingMs = pomodoro.endAt - Date.now();
    }
  } else {
    pomodoro.remainingMs = remaining;
  }

  savePomodoro();
  renderPomodoro();
}

$("pomodoroStart").addEventListener("click", startPomodoro);
$("pomodoroStop").addEventListener("click", stopPomodoro);
$("pomodoroReset").addEventListener("click", resetPomodoro);

$("notificationBtn").addEventListener("click", async () => {
  if (!("Notification" in window)) {
    alert("目前瀏覽器不支援通知功能。");
    return;
  }

  const permission = await Notification.requestPermission();

  alert(
    permission === "granted"
      ? "通知功能已開啟！"
      : "尚未取得通知權限，請在瀏覽器設定中允許通知。"
  );
});

// 每秒更新畫面；實際時間以 endAt 校正
setInterval(updatePomodoro, 1000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updatePomodoro();
});

window.addEventListener("focus", updatePomodoro);

/* =========================
   備份與還原
========================= */

$("exportBtn").addEventListener("click", () => {
  const backup = {
    app: "daily-flow",
    version: 3,
    exportedAt: new Date().toISOString(),
    data,
    pomodoro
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

$("importBtn").addEventListener("click", () => {
  $("importFile").click();
});

$("importFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const backup = JSON.parse(text);

    if (!confirm("匯入會覆蓋目前資料，確定繼續嗎？")) {
      e.target.value = "";
      return;
    }

    let importedData;

    if (backup.data) {
      importedData = backup.data;
    } else {
      // 相容舊版直接包含 tasks、events 的備份
      importedData = backup;
    }

    if (!importedData ||
        typeof importedData !== "object" ||
        !Array.isArray(importedData.events) ||
        !importedData.tasks ||
        typeof importedData.tasks !== "object") {
      throw new Error("備份格式不正確");
    }

    data = {
      tasks: importedData.tasks,
      events: importedData.events
    };

    if (backup.pomodoro) {
      pomodoro = backup.pomodoro;
    }

    saveData();
    savePomodoro();

    alert("資料還原成功！");
    renderAll();
  } catch (error) {
    alert("匯入失敗：" + error.message);
  }

  e.target.value = "";
});

/* =========================
   整體畫面更新
========================= */

function renderAll() {
  renderDateScroller();
  renderTimeline();
  renderEventList();
  renderTasks();
  renderPomodoro();
}

// 啟動時載入畫面
renderAll();
