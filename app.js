"use strict";

const STORAGE_KEY = "qingkong-journal-v1";
const DATA_VERSION = 1;
const SUBJECTS = ["数学", "语文", "英语", "物理", "化学", "生物", "政治", "历史", "地理", "技术", "日语", "综合", "其他"];
const EXAM_DAY = new Date(2028, 5, 7);
const JOURNEY_START = new Date(2027, 0, 2);
const $ = (id) => document.getElementById(id);
const PAGE = document.body.dataset.page || "home";
let toastTimer = null;
let state = loadState();

function createEmptyState() {
  return {
    version: DATA_VERSION,
    focusSessions: [],
    exams: [],
    journals: [],
    timer: { subject: "数学", elapsed: 0, startedAt: null }
  };
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toLocalISODate(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function fromISODate(value) {
  const [year, month, day] = String(value).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function startOfDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isISODate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const date = fromISODate(value);
  return !Number.isNaN(date.getTime()) && toLocalISODate(date) === value;
}

function clampNumber(value, min, max, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function normalizeState(raw) {
  const clean = createEmptyState();
  if (!raw || typeof raw !== "object") return clean;

  if (Array.isArray(raw.focusSessions)) {
    clean.focusSessions = raw.focusSessions.filter((item) => item && isISODate(item.date)).map((item) => ({
      id: String(item.id || makeId()),
      subject: SUBJECTS.includes(item.subject) ? item.subject : "其他",
      seconds: Math.round(clampNumber(item.seconds, 1, 86400, 1)),
      date: item.date,
      note: String(item.note || "").slice(0, 80),
      source: item.source === "manual" ? "manual" : "timer",
      createdAt: String(item.createdAt || "")
    }));
  }

  if (Array.isArray(raw.exams)) {
    clean.exams = raw.exams.filter((item) => item && isISODate(item.date) && Array.isArray(item.scores)).map((item) => ({
      id: String(item.id || makeId()),
      name: String(item.name || "未命名考试").slice(0, 50),
      date: item.date,
      createdAt: String(item.createdAt || ""),
      scores: item.scores.filter((score) => score && Number(score.full) > 0).map((score) => ({
        subject: SUBJECTS.includes(score.subject) ? score.subject : "其他",
        score: clampNumber(score.score, 0, 1000, 0),
        full: clampNumber(score.full, 1, 1000, 100)
      })).filter((score) => score.score <= score.full)
    }));
  }

  if (Array.isArray(raw.journals)) {
    clean.journals = raw.journals.filter((item) => item && isISODate(item.date) && String(item.content || "").trim()).map((item) => ({
      id: String(item.id || makeId()),
      date: item.date,
      title: String(item.title || "").slice(0, 50),
      mood: ["晴", "多云", "微风", "雨"].includes(item.mood) ? item.mood : "晴",
      content: String(item.content).slice(0, 5000),
      createdAt: String(item.createdAt || "")
    }));
  }

  if (raw.timer && typeof raw.timer === "object") {
    clean.timer.subject = SUBJECTS.includes(raw.timer.subject) ? raw.timer.subject : "数学";
    clean.timer.elapsed = Math.round(clampNumber(raw.timer.elapsed, 0, 31536000000, 0));
    const startedAt = Number(raw.timer.startedAt);
    clean.timer.startedAt = Number.isFinite(startedAt) && startedAt > 0 && startedAt <= Date.now() + 60000 ? startedAt : null;
  }
  return clean;
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeState(JSON.parse(saved)) : createEmptyState();
  } catch (error) {
    console.warn("无法读取本地备考数据：", error);
    return createEmptyState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.warn("无法保存本地备考数据：", error);
    showToast("保存失败：浏览器存储不可用或空间不足，请先导出备份。 ");
    return false;
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
  })[character]);
}

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function openDialog(id) {
  const dialog = $(id);
  if (dialog && !dialog.open) dialog.showModal();
}

function closeDialog(dialog) {
  if (dialog?.open) dialog.close();
}

function formatShortDate(value) {
  const date = fromISODate(value);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function renderDate() {
  const today = startOfDay();
  const daysLeft = Math.max(0, Math.ceil((EXAM_DAY - today) / 86400000));
  const journeyDay = Math.max(1, Math.floor((today - startOfDay(JOURNEY_START)) / 86400000) + 1);
  const daysLeftEl = $("days-left");
  const todayTextEl = $("today-text");
  const journeyDayEl = $("journey-day");
  if (daysLeftEl) daysLeftEl.textContent = String(daysLeft);
  if (todayTextEl) todayTextEl.textContent = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit", weekday: "long"
  }).format(today).replaceAll("/", ".");
  if (journeyDayEl) journeyDayEl.textContent = `DAY ${String(journeyDay).padStart(3, "0")}`;
}

function renderSubjects() {
  const picker = $("subject-picker");
  if (!picker) return;
  picker.replaceChildren();
  SUBJECTS.forEach((subject) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "subject-button";
    button.textContent = subject;
    button.dataset.subject = subject;
    button.setAttribute("aria-pressed", String(state.timer.subject === subject));
    button.addEventListener("click", () => {
      if (state.timer.startedAt) return;
      state.timer.subject = subject;
      saveState();
      renderSubjects();
      renderTimer();
    });
    picker.append(button);
  });

  const select = $("manual-subject");
  if (!select) return;
  select.replaceChildren();
  SUBJECTS.forEach((subject) => select.add(new Option(subject, subject)));
  select.value = state.timer.subject;
}

function currentTimerElapsed() {
  if (!state.timer.startedAt) return state.timer.elapsed;
  return state.timer.elapsed + Math.max(0, Date.now() - state.timer.startedAt);
}

function splitTime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  return {
    hours: String(Math.floor(totalSeconds / 3600)).padStart(2, "0"),
    minutes: String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0"),
    seconds: String(totalSeconds % 60).padStart(2, "0")
  };
}

function renderTimer() {
  const timerHours = $("timer-hours");
  if (!timerHours) return;
  const elapsed = currentTimerElapsed();
  const time = splitTime(elapsed);
  const running = Boolean(state.timer.startedAt);
  timerHours.textContent = time.hours;
  $("timer-minutes").textContent = time.minutes;
  $("timer-seconds").textContent = time.seconds;
  $("timer-toggle").querySelector("span").textContent = running ? "暂停计时" : elapsed > 0 ? "继续专注" : "开始专注";
  $("timer-finish").disabled = elapsed < 1000;
  $("timer-reset").disabled = elapsed < 1000 && !running;
  $("timer-status").classList.toggle("running", running);
  $("timer-status").lastChild.textContent = running ? `正在专注 · ${state.timer.subject}` : elapsed > 0 ? "计时已暂停" : "准备开始";
  document.querySelectorAll(".subject-button").forEach((button) => { button.disabled = running; });
  document.title = running ? `${time.hours}:${time.minutes}:${time.seconds} · reticentia` : "reticentia · 2028 高考备考";
}

function toggleTimer() {
  if (state.timer.startedAt) {
    state.timer.elapsed = currentTimerElapsed();
    state.timer.startedAt = null;
  } else {
    state.timer.startedAt = Date.now();
  }
  saveState();
  renderTimer();
}

function finishTimer() {
  const elapsed = currentTimerElapsed();
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 1) {
    showToast("本次计时尚不足 1 秒，暂时无需保存。 ");
    return;
  }
  state.focusSessions.push({
    id: makeId(),
    subject: state.timer.subject,
    seconds,
    date: toLocalISODate(),
    note: "",
    source: "timer",
    createdAt: new Date().toISOString()
  });
  state.timer.elapsed = 0;
  state.timer.startedAt = null;
  saveState();
  renderAll();
  showToast(`已记录 ${state.timer.subject} 专注 ${Math.max(1, Math.round(seconds / 60))} 分钟。`);
}

function resetTimer() {
  if (currentTimerElapsed() < 1000 && !state.timer.startedAt) return;
  if (!window.confirm("确定清除这次尚未保存的计时吗？此操作不会影响已经保存的学习记录。")) return;
  state.timer.elapsed = 0;
  state.timer.startedAt = null;
  saveState();
  renderTimer();
  showToast("本次计时已清零。 ");
}

function renderFocusStats() {
  const today = toLocalISODate();
  const todaySessions = state.focusSessions.filter((item) => item.date === today);
  const todaySeconds = todaySessions.reduce((sum, item) => sum + item.seconds, 0);
  const todayMinutesEl = $("today-minutes");
  const todaySessionsEl = $("today-sessions");
  if (todayMinutesEl) todayMinutesEl.innerHTML = `${Math.floor(todaySeconds / 60)} <small>分钟</small>`;
  if (todaySessionsEl) todaySessionsEl.innerHTML = `${todaySessions.length} <small>次</small>`;
  const totalSeconds = state.focusSessions.reduce((sum, item) => sum + item.seconds, 0);
  const totalMinutesEl = $("total-minutes");
  const totalDaysEl = $("total-days");
  if (totalMinutesEl) totalMinutesEl.textContent = String(Math.floor(totalSeconds / 60));
  if (totalDaysEl) totalDaysEl.textContent = String(new Set(state.focusSessions.map((item) => item.date)).size);
}

function heatLevel(minutes) {
  if (minutes <= 0) return 0;
  if (minutes <= 30) return 1;
  if (minutes <= 60) return 2;
  if (minutes <= 120) return 3;
  return 4;
}

function renderHeatmap() {
  const grid = $("heatmap-grid");
  if (!grid) return;
  const totals = new Map();
  state.focusSessions.forEach((item) => totals.set(item.date, (totals.get(item.date) || 0) + item.seconds / 60));
  const today = startOfDay();
  const mondayOffset = (today.getDay() + 6) % 7;
  const currentMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset);
  const firstMonday = new Date(currentMonday.getFullYear(), currentMonday.getMonth(), currentMonday.getDate() - 24 * 7);
  const months = $("heatmap-months");
  grid.replaceChildren();
  if (months) months.replaceChildren();

  for (let week = 0; week < 25; week += 1) {
    const monday = new Date(firstMonday.getFullYear(), firstMonday.getMonth(), firstMonday.getDate() + week * 7);
    const previousMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7);
    if ((week === 0 || monday.getMonth() !== previousMonday.getMonth()) && months) {
      const label = document.createElement("span");
      label.textContent = `${monday.getMonth() + 1}月`;
      label.style.gridColumn = `${week + 1} / span 3`;
      months.append(label);
    }

    for (let weekday = 0; weekday < 7; weekday += 1) {
      const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + weekday);
      const key = toLocalISODate(date);
      const minutes = Math.floor(totals.get(key) || 0);
      const cell = document.createElement("span");
      cell.className = "heatmap-cell";
      cell.dataset.level = String(heatLevel(minutes));
      cell.title = `${formatShortDate(key)} · ${minutes} 分钟`;
      if (date > today) cell.classList.add("future");
      if (key === toLocalISODate(today)) cell.classList.add("today");
      grid.append(cell);
    }
  }
}

function sortedExams() {
  return [...state.exams].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

function sortedJournals() {
  return [...state.journals].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

function examCard(exam, deletable = false) {
  const total = exam.scores.reduce((sum, item) => sum + item.score, 0);
  const full = exam.scores.reduce((sum, item) => sum + item.full, 0);
  const percentage = full > 0 ? Math.round((total / full) * 100) : 0;
  const chips = exam.scores.map((item) => `<span class="score-chip">${escapeHTML(item.subject)} ${item.score}/${item.full}</span>`).join("");
  return `<article class="record-card">
    <div class="record-card-header"><h3>${escapeHTML(exam.name)}</h3><time class="record-date" datetime="${exam.date}">${escapeHTML(formatShortDate(exam.date))}</time></div>
    <div class="score-total">${total}<small> / ${full} 分 · ${percentage}%</small></div>
    <div class="score-breakdown">${chips}</div>
    ${deletable ? `<div class="record-actions"><button class="text-button delete-record" type="button" data-delete-exam="${escapeHTML(exam.id)}">删除这条成绩</button></div>` : ""}
  </article>`;
}

function renderExams() {
  const preview = $("exam-preview");
  if (!preview) return;
  const exams = sortedExams();
  const empty = $("exam-empty");
  if (empty) empty.hidden = exams.length > 0;
  // 成绩页显示全部，首页不显示成绩列表（首页已无成绩模块）
  preview.innerHTML = exams.map((exam) => examCard(exam, PAGE === "scores")).join("");
}

function addScoreRow(subject = "数学") {
  const row = document.createElement("div");
  row.className = "score-row";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "科目");
  SUBJECTS.forEach((item) => select.add(new Option(item, item)));
  select.value = subject;

  const score = document.createElement("input");
  score.type = "number";
  score.min = "0";
  score.max = "1000";
  score.step = "0.5";
  score.placeholder = "得分";
  score.setAttribute("aria-label", "得分");
  score.required = true;

  const full = document.createElement("input");
  full.type = "number";
  full.min = "1";
  full.max = "1000";
  full.step = "0.5";
  full.value = "100";
  full.placeholder = "满分";
  full.setAttribute("aria-label", "满分");
  full.required = true;

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "icon-button remove-score";
  remove.setAttribute("aria-label", "移除此科目");
  remove.textContent = "×";
  remove.addEventListener("click", () => {
    if ($("score-rows").children.length > 1) row.remove();
    else showToast("至少保留一个科目。 ");
  });
  row.append(select, score, full, remove);
  $("score-rows").append(row);
  return row;
}

function journalCard(entry, deletable = false) {
  const title = entry.title || `${formatShortDate(entry.date)}的一页`;
  return `<article class="journal-card">
    <span class="journal-weather">${escapeHTML(entry.mood)} · <time datetime="${entry.date}">${escapeHTML(entry.date)}</time></span>
    <h3>${escapeHTML(title)}</h3>
    <p>${escapeHTML(entry.content)}</p>
    ${deletable ? `<div class="record-actions"><button class="text-button delete-record" type="button" data-delete-journal="${escapeHTML(entry.id)}">删除这页日记</button></div>` : ""}
  </article>`;
}

function renderJournals() {
  const preview = $("journal-preview");
  if (!preview) return;
  const journals = sortedJournals();
  const empty = $("journal-empty");
  if (empty) empty.hidden = journals.length > 0;
  preview.innerHTML = journals.map((entry) => journalCard(entry, PAGE === "journal")).join("");
}

function renderDataStats() {
  const stats = $("data-stats");
  if (!stats) return;
  stats.innerHTML = `<div><strong>${state.focusSessions.length}</strong><span>专注记录</span></div><div><strong>${state.exams.length}</strong><span>考试记录</span></div><div><strong>${state.journals.length}</strong><span>备考日记</span></div>`;
}

function renderAll() {
  renderDate();
  renderSubjects();
  renderTimer();
  renderFocusStats();
  renderHeatmap();
  renderExams();
  renderJournals();
  renderDataStats();
}

function exportData() {
  const payload = { ...state, exportedAt: new Date().toISOString(), app: "reticentia" };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `reticentia-${toLocalISODate()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("备份已导出，请妥善保存 JSON 文件。 ");
}

async function importData(event) {
  const input = event.currentTarget;
  const file = input.files?.[0];
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error("备份文件超过 5MB，无法导入。 ");
    const raw = JSON.parse(await file.text());
    if (!raw || raw.version !== DATA_VERSION || !Array.isArray(raw.focusSessions) || !Array.isArray(raw.exams) || !Array.isArray(raw.journals)) {
      throw new Error("这不是受支持的备份文件。 ");
    }
    if (!window.confirm("导入会替换当前浏览器中的全部专注、成绩和日记数据，且无法撤销。确定继续吗？")) return;
    state = normalizeState(raw);
    if (!saveState()) throw new Error("浏览器无法保存导入的数据。 ");
    renderAll();
    closeDialog($("data-dialog"));
    showToast("备份已导入，页面数据已更新。 ");
  } catch (error) {
    showToast(error instanceof SyntaxError ? "导入失败：JSON 文件格式不正确。" : error.message || "导入失败，请检查备份文件。 ");
  } finally {
    input.value = "";
  }
}

function bindDialogs() {
  document.querySelectorAll(".dialog-close").forEach((button) => {
    button.addEventListener("click", () => closeDialog(button.closest("dialog")));
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      if (outside) closeDialog(dialog);
    });
  });
}

function bindEvents() {
  const timerToggle = $("timer-toggle");
  if (timerToggle) timerToggle.addEventListener("click", toggleTimer);
  const timerFinish = $("timer-finish");
  if (timerFinish) timerFinish.addEventListener("click", finishTimer);
  const timerReset = $("timer-reset");
  if (timerReset) timerReset.addEventListener("click", resetTimer);

  const manualFocus = $("manual-focus");
  if (manualFocus) {
    manualFocus.addEventListener("click", () => {
      $("manual-form").reset();
      $("manual-date").value = toLocalISODate();
      $("manual-date").max = toLocalISODate();
      $("manual-subject").value = state.timer.subject;
      $("manual-error").textContent = "";
      openDialog("manual-dialog");
    });
  }

  const manualForm = $("manual-form");
  if (manualForm) {
    manualForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const date = $("manual-date").value;
      const minutes = Number($("manual-minutes").value);
      if (!isISODate(date) || date > toLocalISODate()) {
        $("manual-error").textContent = "请选择有效且不晚于今天的日期。";
        return;
      }
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) {
        $("manual-error").textContent = "补记时长需为 1 至 600 分钟的整数。";
        return;
      }
      state.focusSessions.push({
        id: makeId(), subject: $("manual-subject").value, seconds: minutes * 60, date,
        note: $("manual-note").value.trim(), source: "manual", createdAt: new Date().toISOString()
      });
      saveState();
      renderAll();
      closeDialog($("manual-dialog"));
      showToast(`已补记 ${minutes} 分钟专注。`);
    });
  }

  const addExam = $("add-exam");
  if (addExam) {
    addExam.addEventListener("click", () => {
      $("exam-form").reset();
      $("exam-date").value = toLocalISODate();
      $("exam-date").max = toLocalISODate();
      $("score-rows").replaceChildren();
      addScoreRow();
      $("exam-error").textContent = "";
      openDialog("exam-dialog");
    });
  }
  const addScoreRowBtn = $("add-score-row");
  if (addScoreRowBtn) addScoreRowBtn.addEventListener("click", () => addScoreRow());

  const examForm = $("exam-form");
  if (examForm) {
    examForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = $("exam-name").value.trim();
      const date = $("exam-date").value;
      const scores = [];
      document.querySelectorAll(".score-row").forEach((row) => {
        const [select, scoreInput, fullInput] = row.querySelectorAll("select, input");
        if (scoreInput.value === "") return;
        scores.push({ subject: select.value, score: Number(scoreInput.value), full: Number(fullInput.value) });
      });
      if (!name || !isISODate(date) || date > toLocalISODate()) {
        $("exam-error").textContent = "请填写考试名称和有效的考试日期。";
        return;
      }
      if (!scores.length) {
        $("exam-error").textContent = "请至少填写一科成绩。";
        return;
      }
      if (scores.some((item) => !Number.isFinite(item.score) || !Number.isFinite(item.full) || item.score < 0 || item.full <= 0 || item.score > item.full)) {
        $("exam-error").textContent = "得分需在 0 到单科满分之间，请检查输入。";
        return;
      }
      state.exams.push({ id: makeId(), name, date, scores, createdAt: new Date().toISOString() });
      saveState();
      renderAll();
      closeDialog($("exam-dialog"));
      showToast("考试成绩已保存。 ");
    });
  }

  const examPreview = $("exam-preview");
  if (examPreview) {
    examPreview.addEventListener("click", (event) => {
      const button = event.target.closest("[data-delete-exam]");
      if (!button || !window.confirm("确定删除这条考试成绩吗？此操作无法撤销。")) return;
      state.exams = state.exams.filter((item) => item.id !== button.dataset.deleteExam);
      saveState();
      renderAll();
      showToast("成绩记录已删除。 ");
    });
  }

  const addJournal = $("add-journal");
  if (addJournal) {
    addJournal.addEventListener("click", () => {
      $("journal-form").reset();
      $("journal-date").value = toLocalISODate();
      $("journal-date").max = toLocalISODate();
      $("journal-error").textContent = "";
      openDialog("journal-dialog");
    });
  }

  const journalForm = $("journal-form");
  if (journalForm) {
    journalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const date = $("journal-date").value;
      const content = $("journal-content").value.trim();
      if (!isISODate(date) || date > toLocalISODate()) {
        $("journal-error").textContent = "请选择有效且不晚于今天的日期。";
        return;
      }
      if (!content) {
        $("journal-error").textContent = "正文还没有写内容。";
        return;
      }
      state.journals.push({
        id: makeId(), date, title: $("journal-title-input").value.trim(),
        mood: $("journal-mood").value, content, createdAt: new Date().toISOString()
      });
      saveState();
      renderAll();
      closeDialog($("journal-dialog"));
      showToast("今天这一页已收好。 ");
    });
  }

  const journalPreview = $("journal-preview");
  if (journalPreview) {
    journalPreview.addEventListener("click", (event) => {
      const button = event.target.closest("[data-delete-journal]");
      if (!button || !window.confirm("确定删除这页日记吗？此操作无法撤销。")) return;
      state.journals = state.journals.filter((item) => item.id !== button.dataset.deleteJournal);
      saveState();
      renderAll();
      showToast("日记已删除。 ");
    });
  }

  const openData = $("open-data");
  if (openData) openData.addEventListener("click", () => { renderDataStats(); openDialog("data-dialog"); });
  const exportDataBtn = $("export-data");
  if (exportDataBtn) exportDataBtn.addEventListener("click", exportData);
  const importDataInput = $("import-data");
  if (importDataInput) importDataInput.addEventListener("change", importData);

  window.addEventListener("pagehide", () => {
    if (state.timer.startedAt) state.timer.elapsed = currentTimerElapsed();
    if (state.timer.startedAt) state.timer.startedAt = Date.now();
    saveState();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = loadState();
    renderAll();
  });
}

bindDialogs();
bindEvents();
renderAll();
if (PAGE === "focus") setInterval(renderTimer, 1000);
