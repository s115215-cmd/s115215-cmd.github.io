/* ========================================
   Daily Flow 2.0
   數位與紙本生活手帳
   ======================================== */

(() => {
  "use strict";

  /* ======================================
     一、資料與基本工具
     ====================================== */

  const DATA_KEY = "daily-flow-v1";
  const POMODORO_KEY = "daily-flow-pomodoro-v1";

  const $ = (id) => document.getElementById(id);

  const today = () => formatDate(new Date());

  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseDate(value) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(dateString, amount) {
    const date = parseDate(dateString);
    date.setDate(date.getDate() + amount);
    return formatDate(date);
  }

  function dateDifference(start, end) {
    const a = parseDate(start);
    const b = parseDate(end);
    return Math.round((b - a) / 86400000);
  }

  function createId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function escapeText(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function safeArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function safeObject(value) {
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : {};
  }

  function formatMinutes(minutes) {
    const total = Math.floor(minutes);
    const hours = Math.floor(total / 60);
    const mins = total % 60;

    if (hours === 0) return `${mins} 分鐘`;
    if (mins === 0) return `${hours} 小時`;
    return `${hours} 小時 ${mins} 分鐘`;
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function notify(title, message) {
    if (!("Notification" in window)) return;

    if (Notification.permission === "granted") {
      new Notification(title, { body: message });
    }
  }

  function requestNotificationPermission() {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }

  /* ======================================
     二、資料初始化與舊版相容
     ====================================== */

  function normalizeTask(task) {
    if (typeof task === "string") {
      return {
        id: createId(),
        text: task,
        completed: false
      };
    }

    if (!task || typeof task !== "object") return null;

    return {
      id: String(task.id || createId()),
      text: String(task.text ?? task.title ?? task.name ?? ""),
      completed: Boolean(task.completed ?? task.done),
      selected: false
    };
  }

  function normalizeEvent(event) {
    if (!event || typeof event !== "object") return null;

    const date = event.date || today();

    return {
      id: String(event.id || createId()),
      title: String(event.title || event.name || "未命名行程"),
      start: String(event.start || "09:00"),
      end: String(event.end || "10:00"),
      note: String(event.note || ""),
      date,
      repeat: event.repeat === "weekly" ? "weekly" : "none",
      repeatEndMode: event.repeatEndMode === "date" ? "date" : "never",
      repeatEndDate: event.repeatEndDate || "",
      exceptions: safeArray(event.exceptions).map(String)
    };
  }

  function normalizeHabit(habit) {
    if (!habit || typeof habit !== "object") return null;

    return {
      id: String(habit.id || createId()),
      name: String(habit.name || "未命名習慣"),
      description: String(habit.description || ""),
      completedDates: [...new Set(
        safeArray(habit.completedDates).map(String)
      )]
    };
  }

  function loadData() {
    let raw = null;

    try {
      raw = JSON.parse(localStorage.getItem(DATA_KEY) || "null");
    } catch (error) {
      console.warn("讀取舊資料失敗，將使用空白資料。", error);
    }

    const source = safeObject(raw);

    const data = {
      version: 2,
      events: safeArray(source.events)
        .map(normalizeEvent)
        .filter(Boolean),

      tasks: {},
      dailyNotes: safeObject(source.dailyNotes || source.notes),
      journals: safeObject(source.journals),

      habits: safeArray(source.habits)
        .map(normalizeHabit)
        .filter(Boolean)
    };

    // 相容舊版 tasks 陣列或日期物件。
    if (Array.isArray(source.tasks)) {
      source.tasks.forEach((task) => {
        if (!task || typeof task !== "object") return;

        const date = task.date || today();
        if (!data.tasks[date]) data.tasks[date] = [];

        const normalized = normalizeTask(task);
        if (normalized) data.tasks[date].push(normalized);
      });
    } else {
      Object.entries(safeObject(source.tasks)).forEach(([date, tasks]) => {
        data.tasks[date] = safeArray(tasks)
          .map(normalizeTask)
          .filter(Boolean);
      });
    }

    // 相容舊版每日隨手記。
    if (typeof source.dailyNote === "string") {
      data.dailyNotes[today()] ??= source.dailyNote;
    }

    return data;
  }

  let data = loadData();

  function saveData() {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
    } catch (error) {
      alert("儲存失敗，可能是瀏覽器儲存空間不足。請先匯出備份。");
      console.error(error);
    }
  }

  function getTasks(date) {
    if (!Array.isArray(data.tasks[date])) {
      data.tasks[date] = [];
    }
    return data.tasks[date];
  }

  function getJournal(date) {
    if (!data.journals[date]) {
      data.journals[date] = {
        highlight: "",
        gratitude: "",
        reflection: "",
        tomorrow: ""
      };
    }

    return data.journals[date];
  }

  /* ======================================
     三、日期與分頁
     ====================================== */

  let selectedDate = today();
  let habitDate = today();
  let journalDate = today();

  function showPage(pageId) {
    ["plannerPage", "habitPage", "journalPage"].forEach((id) => {
      $(id).hidden = id !== pageId;
    });

    document.querySelectorAll(".tab-btn").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageId
      );
    });

    if (pageId === "habitPage") renderHabits();
    if (pageId === "journalPage") renderJournal();
  }

  document.querySelectorAll(".tab-btn").forEach((button) => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  function renderDateScroller() {
    const container = $("dateScroller");
    container.innerHTML = "";

    // 顯示所選日期前後各七天。
    for (let offset = -7; offset <= 7; offset++) {
      const dateString = addDays(selectedDate, offset);
      const date = parseDate(dateString);

      const button = document.createElement("button");
      button.className = "date-item";
      button.classList.toggle("active", dateString === selectedDate);

      const weekday = ["日", "一", "二", "三", "四", "五", "六"][date.getDay()];

      button.innerHTML = `
        <span class="date-weekday">${weekday}</span>
        <span class="date-number">${date.getDate()}</span>
        <span class="date-month">${date.getMonth() + 1} 月</span>
      `;

      button.addEventListener("click", () => {
        selectedDate = dateString;
        renderPlanner();
      });

      container.appendChild(button);
    }
  }

  function changeSelectedDate(amount) {
    selectedDate = addDays(selectedDate, amount);
    renderPlanner();
  }

  $("prevDate").addEventListener("click", () => changeSelectedDate(-1));
  $("nextDate").addEventListener("click", () => changeSelectedDate(1));

  $("todayBtn").addEventListener("click", () => {
    selectedDate = today();
    renderPlanner();
  });

  $("habitPrevDay").addEventListener("click", () => {
    habitDate = addDays(habitDate, -1);
    renderHabits();
  });

  $("habitNextDay").addEventListener("click", () => {
    habitDate = addDays(habitDate, 1);
    renderHabits();
  });

  $("habitTodayBtn").addEventListener("click", () => {
    habitDate = today();
    renderHabits();
  });

  $("journalPrevDay").addEventListener("click", () => {
    journalDate = addDays(journalDate, -1);
    renderJournal();
  });

  $("journalNextDay").addEventListener("click", () => {
    journalDate = addDays(journalDate, 1);
    renderJournal();
  });

  $("journalTodayBtn").addEventListener("click", () => {
    journalDate = today();
    renderJournal();
  });

  /* ======================================
     四、行程管理
     ====================================== */

  function timeToMinutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  function isValidEvent(event) {
    return (
      /^\d{2}:\d{2}$/.test(event.start) &&
      /^\d{2}:\d{2}$/.test(event.end) &&
      timeToMinutes(event.end) > timeToMinutes(event.start)
    );
  }

  function getEventsForDate(date) {
    const result = [];

    data.events.forEach((event) => {
      if (event.repeat === "weekly") {
        const difference = dateDifference(event.date, date);

        if (difference < 0 || difference % 7 !== 0) return;

        if (
          event.repeatEndMode === "date" &&
          event.repeatEndDate &&
          date > event.repeatEndDate
        ) {
          return;
        }

        if (event.exceptions.includes(date)) return;

        result.push({
          ...event,
          _seriesId: event.id,
          _occurrenceDate: date
        });
      } else if (event.date === date) {
        result.push({
          ...event,
          _occurrenceDate: date
        });
      }
    });

    return result.sort((a, b) => {
      return timeToMinutes(a.start) - timeToMinutes(b.start);
    });
  }

  function renderTimeline() {
    const timeline = $("timeline");
    timeline.innerHTML = "";

    const events = getEventsForDate(selectedDate);

    // 建立 24 小時時間軸。
    for (let hour = 0; hour < 24; hour++) {
      const row = document.createElement("div");
      row.className = "time-row";

      const label = document.createElement("div");
      label.className = "time-label";
      label.textContent = `${String(hour).padStart(2, "0")}:00`;

      const slot = document.createElement("div");
      slot.className = "time-slot";

      row.append(label, slot);
      timeline.appendChild(row);
    }

    // 所有行程直接定位在整條時間軸上。
    events.forEach((event) => {
      const start = timeToMinutes(event.start);
      const end = timeToMinutes(event.end);

      const block = document.createElement("div");
      block.className = "event-block";

      block.style.top = `${start}px`;
      block.style.height = `${Math.max(24, end - start)}px`;
      block.style.left = "72px";
      block.style.right = "8px";

      block.innerHTML = `
        <strong>${escapeText(event.title)}</strong>
        <span>${escapeText(event.start)}–${escapeText(event.end)}</span>
        ${event.note ? `<small>${escapeText(event.note)}</small>` : ""}
      `;

      block.title = "點擊可編輯或刪除行程";
      block.style.cursor = "pointer";

      block.addEventListener("click", () => {
        manageEvent(event);
      });

      timeline.appendChild(block);
    });

    $("selectedDateText").textContent = selectedDate;
    $("printDate").textContent = selectedDate;
  }

  function manageEvent(event) {
    const action = prompt(
      `行程：${event.title}\n\n輸入 1 編輯行程，輸入 2 刪除行程：`,
      "1"
    );

    if (action === "1") {
      editEvent(event);
    } else if (action === "2") {
      deleteEvent(event);
    }
  }

  function editEvent(event) {
    const title = prompt("行程名稱：", event.title);
    if (title === null) return;

    const start = prompt("開始時間（HH:MM）：", event.start);
    if (start === null) return;

    const end = prompt("結束時間（HH:MM）：", event.end);
    if (end === null) return;

    const note = prompt("備註：", event.note || "");
    if (note === null) return;

    const updated = {
      title: title.trim(),
      start,
      end,
      note
    };

    if (!updated.title) {
      alert("行程名稱不能空白。");
      return;
    }

    if (!isValidEvent(updated)) {
      alert("時間格式不正確，且結束時間必須晚於開始時間。");
      return;
    }

    const original = data.events.find((item) => {
      return item.id === (event._seriesId || event.id);
    });

    if (!original) return;

    if (original.repeat === "weekly") {
      const wholeSeries = confirm(
        "要修改整個每週重複系列嗎？\n\n按「確定」修改整個系列。\n按「取消」只修改這一天。"
      );

      if (wholeSeries) {
        Object.assign(original, updated);
      } else {
        // 將原系列的這一天排除，再建立單日替代行程。
        if (!original.exceptions.includes(event._occurrenceDate)) {
          original.exceptions.push(event._occurrenceDate);
        }

        data.events.push({
          id: createId(),
          ...updated,
          date: event._occurrenceDate,
          repeat: "none",
          repeatEndMode: "never",
          repeatEndDate: "",
          exceptions: []
        });
      }
    } else {
      Object.assign(original, updated);
    }

    saveData();
    renderPlanner();
  }

  function deleteEvent(event) {
    const original = data.events.find((item) => {
      return item.id === (event._seriesId || event.id);
    });

    if (!original) return;

    if (original.repeat === "weekly") {
      const wholeSeries = confirm(
        "要刪除整個每週重複系列嗎？\n\n按「確定」刪除整個系列。\n按「取消」只刪除這一天的行程。"
      );

      if (wholeSeries) {
        data.events = data.events.filter((item) => item.id !== original.id);
      } else if (!original.exceptions.includes(event._occurrenceDate)) {
        original.exceptions.push(event._occurrenceDate);
      }
    } else {
      if (!confirm("確定要刪除這個行程嗎？")) return;

      data.events = data.events.filter((item) => item.id !== original.id);
    }

    saveData();
    renderPlanner();
  }

  $("eventRepeat").addEventListener("change", () => {
    $("repeatOptions").hidden = $("eventRepeat").value !== "weekly";
  });

  $("repeatEndMode").addEventListener("change", () => {
    const useDate = $("repeatEndMode").value === "date";
    $("repeatEndDate").disabled = !useDate;
  });

  $("eventForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const title = $("eventTitle").value.trim();
    const start = $("eventStart").value;
    const end = $("eventEnd").value;
    const note = $("eventNote").value.trim();
    const repeat = $("eventRepeat").value;
    const repeatEndMode = $("repeatEndMode").value;
    const repeatEndDate = $("repeatEndDate").value;

    const newEvent = {
      title,
      start,
      end
    };

    if (!title) {
      alert("請輸入行程名稱。");
      return;
    }

    if (!isValidEvent(newEvent)) {
      alert("結束時間必須晚於開始時間，且目前不支援跨日行程。");
      return;
    }

    if (
      repeat === "weekly" &&
      repeatEndMode === "date" &&
      (
        !repeatEndDate ||
        !/^\d{4}-\d{2}-\d{2}$/.test(repeatEndDate) ||
        repeatEndDate < selectedDate
      )
    ) {
      alert("請設定有效的重複結束日期，且不可早於行程開始日期。");
      return;
    }

    data.events.push({
      id: createId(),
      title,
      start,
      end,
      note,
      date: selectedDate,
      repeat,
      repeatEndMode,
      repeatEndDate: repeatEndMode === "date" ? repeatEndDate : "",
      exceptions: []
    });

    saveData();
    $("eventForm").reset();
    $("eventStart").value = "09:00";
    $("eventEnd").value = "10:00";
    $("repeatOptions").hidden = true;
    $("repeatEndDate").disabled = true;

    renderPlanner();
  });

  /* ======================================
     五、待辦事項
     ====================================== */

  function renderTasks() {
    const list = $("taskList");
    const tasks = getTasks(selectedDate);

    list.innerHTML = "";

    if (tasks.length === 0) {
      const empty = document.createElement("li");
      empty.className = "task-empty";
      empty.textContent = "今天還沒有待辦事項。";
      list.appendChild(empty);
      return;
    }

    tasks.forEach((task) => {
      const item = document.createElement("li");
      item.className = "task-item";
      if (task.completed) item.classList.add("completed");

      const selected = document.createElement("input");
      selected.type = "checkbox";
      selected.checked = Boolean(task.selected);
      selected.title = "選取刪除";

      selected.addEventListener("change", () => {
        task.selected = selected.checked;
        saveData();
      });

      const completed = document.createElement("input");
      completed.type = "checkbox";
      completed.checked = Boolean(task.completed);
      completed.title = "標記完成";

      completed.addEventListener("change", () => {
        task.completed = completed.checked;
        saveData();
        renderTasks();
      });

      const text = document.createElement("span");
      text.className = "task-text";
      text.textContent = task.text;

      item.append(selected, completed, text);
      list.appendChild(item);
    });
  }

  $("taskForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const input = $("taskInput");
    const text = input.value.trim();

    if (!text) return;

    getTasks(selectedDate).push({
      id: createId(),
      text,
      completed: false,
      selected: false
    });

    input.value = "";
    saveData();
    renderTasks();
  });

  $("deleteTasksBtn").addEventListener("click", () => {
    const tasks = getTasks(selectedDate);
    const selectedTasks = tasks.filter((task) => task.selected);

    if (selectedTasks.length === 0) {
      alert("請先勾選想刪除的待辦事項。");
      return;
    }

    if (!confirm(`確定刪除選取的 ${selectedTasks.length} 個項目嗎？`)) {
      return;
    }

    data.tasks[selectedDate] = tasks.filter((task) => !task.selected);

    saveData();
    renderTasks();
  });

  /* ======================================
     六、每日隨手記
     ====================================== */

  function renderDailyNote() {
    $("dailyNote").value = data.dailyNotes[selectedDate] || "";
    $("noteSaveStatus").textContent = "內容會自動儲存";
  }

  $("dailyNote").addEventListener("input", () => {
    data.dailyNotes[selectedDate] = $("dailyNote").value;
    saveData();
    $("noteSaveStatus").textContent = "已自動儲存";
  });

  /* ======================================
     七、習慣追蹤
     ====================================== */

  function isHabitCompleted(habit, date) {
    return habit.completedDates.includes(date);
  }

  function getHabitTotal(habit, date = habitDate) {
    return habit.completedDates.filter((item) => item <= date).length;
  }

  function getCurrentHabitStreak(habit, date = habitDate) {
    let count = 0;
    let current = date;

    // 如果所選日期尚未打卡，從前一天開始檢查。
    if (!isHabitCompleted(habit, current)) {
      current = addDays(current, -1);
    }

    while (isHabitCompleted(habit, current)) {
      count++;
      current = addDays(current, -1);
    }

    return count;
  }

  function getBestHabitStreak(habit, date = habitDate) {
    const dates = habit.completedDates
      .filter((item) => item <= date)
      .sort();

    if (dates.length === 0) return 0;

    let best = 1;
    let current = 1;

    for (let i = 1; i < dates.length; i++) {
      if (dateDifference(dates[i - 1], dates[i]) === 1) {
        current++;
      } else {
        current = 1;
      }

      best = Math.max(best, current);
    }

    return best;
  }

  function renderHabits() {
    const list = $("habitList");
    list.innerHTML = "";

    $("habitDateText").textContent = habitDate;

    const completedCount = data.habits.filter((habit) => {
      return isHabitCompleted(habit, habitDate);
    }).length;

    $("habitCompleted").textContent = completedCount;
    $("habitTotalCount").textContent = data.habits.length;

    $("habitTotalChecks").textContent = data.habits.reduce((total, habit) => {
      return total + getHabitTotal(habit, habitDate);
    }, 0);

    if (data.habits.length === 0) {
      const empty = document.createElement("div");
      empty.className = "habit-empty";
      empty.textContent = "還沒有建立習慣，從一件小事開始吧。";
      list.appendChild(empty);
      return;
    }

    data.habits.forEach((habit) => {
      const completed = isHabitCompleted(habit, habitDate);

      const card = document.createElement("article");
      card.className = "habit-card";
      if (completed) card.classList.add("completed");

      const header = document.createElement("div");
      header.className = "habit-card-header";

      const info = document.createElement("div");

      const name = document.createElement("h3");
      name.textContent = habit.name;

      const description = document.createElement("p");
      description.textContent = habit.description || "持續累積每一天。";

      info.append(name, description);

      const checkButton = document.createElement("button");
      checkButton.className = "habit-check-btn";
      checkButton.textContent = completed ? "✓ 已完成" : "＋ 打卡";

      checkButton.addEventListener("click", () => {
        if (completed) {
          habit.completedDates = habit.completedDates.filter((date) => {
            return date !== habitDate;
          });
        } else {
          habit.completedDates.push(habitDate);
          habit.completedDates = [...new Set(habit.completedDates)];
        }

        saveData();
        renderHabits();
      });

      header.append(info, checkButton);

      const stats = document.createElement("div");
      stats.className = "habit-stats";

      stats.innerHTML = `
        <span>累積 <strong>${getHabitTotal(habit)}</strong> 天</span>
        <span>目前連續 <strong>${getCurrentHabitStreak(habit)}</strong> 天</span>
        <span>最佳紀錄 <strong>${getBestHabitStreak(habit)}</strong> 天</span>
      `;

      const deleteButton = document.createElement("button");
      deleteButton.className = "danger-btn";
      deleteButton.textContent = "刪除習慣";
      deleteButton.style.marginTop = "12px";
      deleteButton.style.padding = "6px 10px";
      deleteButton.style.fontSize = "12px";

      deleteButton.addEventListener("click", () => {
        if (!confirm(`確定刪除「${habit.name}」及其打卡紀錄嗎？`)) {
          return;
        }

        data.habits = data.habits.filter((item) => item.id !== habit.id);
        saveData();
        renderHabits();
      });

      card.append(header, stats, deleteButton);
      list.appendChild(card);
    });
  }

  $("habitForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const name = $("habitName").value.trim();
    const description = $("habitDescription").value.trim();

    if (!name) return;

    data.habits.push({
      id: createId(),
      name,
      description,
      completedDates: []
    });

    $("habitName").value = "";
    $("habitDescription").value = "";

    saveData();
    renderHabits();
  });

  /* ======================================
     八、每日手帳與回顧
     ====================================== */

  const journalFields = [
    "journalHighlight",
    "journalGratitude",
    "journalReflection",
    "journalTomorrow"
  ];

  const journalKeys = [
    "highlight",
    "gratitude",
    "reflection",
    "tomorrow"
  ];

  function renderJournal() {
    $("journalDateText").textContent = journalDate;

    const journal = getJournal(journalDate);

    journalFields.forEach((id, index) => {
      $(id).value = journal[journalKeys[index]] || "";
    });

    $("journalSaveStatus").textContent = "內容會自動儲存";
  }

  journalFields.forEach((id, index) => {
    $(id).addEventListener("input", () => {
      const journal = getJournal(journalDate);
      journal[journalKeys[index]] = $(id).value;

      saveData();
      $("journalSaveStatus").textContent = "已自動儲存";
    });
  });

  /* ======================================
     九、番茄鐘
     ====================================== */

  const FOCUS_DURATION = 25 * 60 * 1000;
  const BREAK_DURATION = 5 * 60 * 1000;

  function loadPomodoro() {
    try {
      const saved = JSON.parse(localStorage.getItem(POMODORO_KEY) || "null");

      if (!saved || typeof saved !== "object") {
        return {
          mode: "focus",
          running: false,
          endAt: null,
          remainingMs: FOCUS_DURATION,
          focusStartAt: null,
          focusByDate: {}
        };
      }

      return {
        mode: saved.mode === "break" ? "break" : "focus",
        running: Boolean(saved.running),
        endAt: Number(saved.endAt) || null,
        remainingMs: Number(saved.remainingMs) > 0
          ? Number(saved.remainingMs)
          : FOCUS_DURATION,
        focusStartAt: Number(saved.focusStartAt) || null,
        focusByDate: safeObject(saved.focusByDate)
      };
    } catch {
      return {
        mode: "focus",
        running: false,
        endAt: null,
        remainingMs: FOCUS_DURATION,
        focusStartAt: null,
        focusByDate: {}
      };
    }
  }

  let pomodoro = loadPomodoro();
  let pomodoroInterval = null;

  function savePomodoro() {
    try {
      localStorage.setItem(POMODORO_KEY, JSON.stringify(pomodoro));
    } catch (error) {
      console.warn("番茄鐘資料儲存失敗。", error);
    }
  }

  function addFocusDuration(startTimestamp, endTimestamp) {
    if (!startTimestamp || endTimestamp <= startTimestamp) return;

    // 將專注時間按日期拆分，正確處理跨午夜。
    let cursor = startTimestamp;

    while (cursor < endTimestamp) {
      const date = formatDate(new Date(cursor));
      const nextDay = parseDate(addDays(date, 1)).getTime();
      const segmentEnd = Math.min(endTimestamp, nextDay);
      const minutes = (segmentEnd - cursor) / 60000;

      pomodoro.focusByDate[date] =
        (Number(pomodoro.focusByDate[date]) || 0) + minutes;

      cursor = segmentEnd;
    }
  }

  function getTodayFocusMinutes() {
    return Math.floor(Number(pomodoro.focusByDate[today()]) || 0);
  }

  function renderPomodoro() {
    const modeText = pomodoro.mode === "focus" ? "專注時間" : "休息時間";

    $("pomodoroMode").textContent = pomodoro.running
      ? `正在${modeText}`
      : "準備專注";

    let remaining = pomodoro.remainingMs;

    if (pomodoro.running && pomodoro.endAt) {
      remaining = Math.max(0, pomodoro.endAt - Date.now());
    }

    $("pomodoroTimer").textContent = formatTime(remaining);
    $("pomodoroStart").textContent = pomodoro.running ? "進行中" : "開始";
    $("pomodoroStart").disabled = pomodoro.running;

    $("focusTotal").textContent = formatMinutes(getTodayFocusMinutes());
  }

  function transitionPomodoro() {
    const now = Date.now();

    if (pomodoro.mode === "focus") {
      if (pomodoro.focusStartAt && pomodoro.endAt) {
        addFocusDuration(pomodoro.focusStartAt, pomodoro.endAt);
      }

      pomodoro.mode = "break";
      pomodoro.remainingMs = BREAK_DURATION;
      pomodoro.focusStartAt = null;

      notify("專注完成！", "25 分鐘專注時間結束，現在休息 5 分鐘。");
    } else {
      pomodoro.mode = "focus";
      pomodoro.remainingMs = FOCUS_DURATION;
      pomodoro.focusStartAt = now;

      notify("休息結束！", "休息時間結束，下一輪專注開始。");
    }

    pomodoro.endAt = now + pomodoro.remainingMs;
  }

  function updatePomodoro() {
    if (!pomodoro.running || !pomodoro.endAt) {
      renderPomodoro();
      return;
    }

    const now = Date.now();

    // 即使瀏覽器背景暫停計時器，也逐段補完已經經過的階段。
    let safety = 0;

    while (now >= pomodoro.endAt && safety < 100) {
      const oldEndAt = pomodoro.endAt;

      if (pomodoro.mode === "focus") {
        if (pomodoro.focusStartAt) {
          addFocusDuration(pomodoro.focusStartAt, oldEndAt);
        }

        pomodoro.mode = "break";
        pomodoro.remainingMs = BREAK_DURATION;
        pomodoro.focusStartAt = null;

        notify("專注完成！", "25 分鐘專注時間結束，現在休息 5 分鐘。");
      } else {
        pomodoro.mode = "focus";
        pomodoro.remainingMs = FOCUS_DURATION;
        pomodoro.focusStartAt = oldEndAt;

        notify("休息結束！", "休息時間結束，下一輪專注開始。");
      }

      pomodoro.endAt = oldEndAt + pomodoro.remainingMs;
      safety++;
    }

    pomodoro.remainingMs = Math.max(0, pomodoro.endAt - now);

    savePomodoro();
    renderPomodoro();
  }

  function startPomodoro() {
    if (pomodoro.running) return;

    requestNotificationPermission();

    pomodoro.running = true;

    if (pomodoro.remainingMs <= 0) {
      pomodoro.remainingMs = pomodoro.mode === "focus"
        ? FOCUS_DURATION
        : BREAK_DURATION;
    }

    const now = Date.now();

    pomodoro.endAt = now + pomodoro.remainingMs;

    if (pomodoro.mode === "focus") {
      pomodoro.focusStartAt = now;
    }

    savePomodoro();
    renderPomodoro();

    if (pomodoroInterval) clearInterval(pomodoroInterval);

    pomodoroInterval = setInterval(updatePomodoro, 1000);
  }

  function stopPomodoro() {
    if (pomodoro.running && pomodoro.mode === "focus" && pomodoro.focusStartAt) {
      const now = Date.now();
      const actualEnd = Math.min(now, pomodoro.endAt || now);

      addFocusDuration(pomodoro.focusStartAt, actualEnd);
    }

    pomodoro.running = false;
    pomodoro.mode = "focus";
    pomodoro.endAt = null;
    pomodoro.remainingMs = FOCUS_DURATION;
    pomodoro.focusStartAt = null;

    if (pomodoroInterval) {
      clearInterval(pomodoroInterval);
      pomodoroInterval = null;
    }

    savePomodoro();
    renderPomodoro();
  }

  $("pomodoroStart").addEventListener("click", startPomodoro);
  $("pomodoroStop").addEventListener("click", stopPomodoro);

  // 背景分頁回到前景時重新校正時間。
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updatePomodoro();
  });

  window.addEventListener("focus", updatePomodoro);

  /* ======================================
     十、匯出備份與匯入還原
     ====================================== */

  function exportBackup() {
    const backup = {
      app: "Daily Flow",
      version: 2,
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
    link.download = `daily-flow-backup-${today()}.json`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  function validateBackup(source) {
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      return false;
    }

    const backupData = source.data || source;

    if (
      !backupData ||
      typeof backupData !== "object" ||
      Array.isArray(backupData)
    ) {
      return false;
    }

    const hasRecognizedField = [
      "events",
      "tasks",
      "habits",
      "dailyNotes",
      "journals",
      "notes"
    ].some((key) => Object.prototype.hasOwnProperty.call(backupData, key));

    if (!hasRecognizedField) return false;

    if (
      backupData.events !== undefined &&
      !Array.isArray(backupData.events)
    ) return false;

    if (
      backupData.habits !== undefined &&
      !Array.isArray(backupData.habits)
    ) return false;

    return true;
  }

  function importBackup(file) {
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const source = JSON.parse(reader.result);

        if (!validateBackup(source)) {
          alert("這不是有效的 Daily Flow 備份檔，原有資料沒有變更。");
          return;
        }

        if (!confirm("匯入備份會取代目前的行程、待辦、習慣與手帳資料。\n\n建議先匯出目前備份。確定繼續嗎？")) {
          return;
        }

        const backupData = source.data || source;

        // 先建立並檢查新資料，再正式替換目前資料。
        const oldData = data;

        try {
          data = normalizeImportedData(backupData);
          saveData();

          if (source.pomodoro && typeof source.pomodoro === "object") {
            const importedPomodoro = source.pomodoro;

            pomodoro = {
              mode: importedPomodoro.mode === "break" ? "break" : "focus",
              running: Boolean(importedPomodoro.running),
              endAt: Number(importedPomodoro.endAt) || null,
              remainingMs: Number(importedPomodoro.remainingMs) > 0
                ? Number(importedPomodoro.remainingMs)
                : FOCUS_DURATION,
              focusStartAt: Number(importedPomodoro.focusStartAt) || null,
              focusByDate: safeObject(importedPomodoro.focusByDate)
            };

            savePomodoro();
          }

          if (pomodoroInterval) clearInterval(pomodoroInterval);
          pomodoroInterval = null;

          if (pomodoro.running) {
            updatePomodoro();
            pomodoroInterval = setInterval(updatePomodoro, 1000);
          }

          renderAll();
          alert("備份匯入成功！");
        } catch (error) {
          data = oldData;
          saveData();
          throw error;
        }
      } catch (error) {
        console.error(error);
        alert("讀取備份失敗，請確認檔案是否完整。");
      }
    };

    reader.onerror = () => {
      alert("無法讀取這個檔案。");
    };

    reader.readAsText(file);
  }

  function normalizeImportedData(source) {
    const imported = {
      version: 2,
      events: safeArray(source.events)
        .map(normalizeEvent)
        .filter(Boolean),
      tasks: {},
      dailyNotes: safeObject(source.dailyNotes || source.notes),
      journals: safeObject(source.journals),
      habits: safeArray(source.habits)
        .map(normalizeHabit)
        .filter(Boolean)
    };

    if (Array.isArray(source.tasks)) {
      source.tasks.forEach((task) => {
        if (!task || typeof task !== "object") return;

        const date = task.date || today();
        if (!imported.tasks[date]) imported.tasks[date] = [];

        const normalized = normalizeTask(task);
        if (normalized) imported.tasks[date].push(normalized);
      });
    } else {
      Object.entries(safeObject(source.tasks)).forEach(([date, tasks]) => {
        imported.tasks[date] = safeArray(tasks)
          .map(normalizeTask)
          .filter(Boolean);
      });
    }

    if (typeof source.dailyNote === "string") {
      imported.dailyNotes[today()] ??= source.dailyNote;
    }

    return imported;
  }

  $("exportBtn").addEventListener("click", exportBackup);

  $("importBtn").addEventListener("click", () => {
    $("importFile").click();
  });

  $("importFile").addEventListener("change", (event) => {
    const file = event.target.files[0];
    importBackup(file);
    event.target.value = "";
  });

  /* ======================================
     十一、列印
     ====================================== */

  function printCurrentPage() {
    window.print();
  }

  $("printBtn").addEventListener("click", printCurrentPage);
  $("journalPrintBtn").addEventListener("click", printCurrentPage);

  /* ======================================
     十二、畫面更新
     ====================================== */

  function renderPlanner() {
    renderDateScroller();
    renderTimeline();
    renderTasks();
    renderDailyNote();
  }

  function renderAll() {
    renderPlanner();
    renderHabits();
    renderJournal();
    renderPomodoro();
  }

  /* ======================================
     十三、啟動程式
     ====================================== */

  function initialize() {
    // 確保舊資料已整理並保存為新版結構。
    saveData();

    renderAll();

    if (pomodoro.running) {
      updatePomodoro();

      if (pomodoro.running) {
        pomodoroInterval = setInterval(updatePomodoro, 1000);
      }
    }
  }

  initialize();

})();
