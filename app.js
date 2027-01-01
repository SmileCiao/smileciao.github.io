"use strict";

const STORAGE_KEY = "qingkong-journal-v1";
const DATA_VERSION = 1;
const SUBJECTS = ["数学", "语文", "英语", "物理", "化学", "生物", "政治", "历史", "地理", "技术", "日语", "综合", "其他"];
const EXAM_DAY = new Date(2028, 5, 7);
const JOURNEY_START = new Date(2027, 0, 2);
const $ = (id) => document.getElementById(id);
const PAGE = document.body.dataset.page || "home";

/* ===== 专题（Track）定义 =====
   高考是主专题，含倒计时/专注/成绩/日记/错题本/计划/复盘/看板；
   编程、精神分析、金融学为平行专题，各含计划/待办、笔记、目标复盘。 */
const TRACKS = {
  gaokao: { key: "gaokao", label: "高考", en: "GAOKAO", isMain: true },
  coding: { key: "coding", label: "编程", en: "CODING", isMain: false },
  psychoanalysis: { key: "psychoanalysis", label: "精神分析", en: "PSYCHOANALYSIS", isMain: false },
  finance: { key: "finance", label: "金融学", en: "FINANCE", isMain: false }
};
const TRACK_ORDER = ["gaokao", "coding", "psychoanalysis", "finance"];
const CURRENT_TRACK = TRACKS[document.body.dataset.track] || TRACKS.gaokao;

let toastTimer = null;
let state = loadState();

function createEmptyState() {
  return {
    version: DATA_VERSION,
    focusSessions: [],
    exams: [],
    journals: [],
    mistakes: [],
    plans: [],
    notes: [],
    goals: [],
    timer: { subject: "数学", elapsed: 0, startedAt: null }
  };
}

/* 非高考专题的学科清单 */
const TRACK_SUBJECTS = {
  coding: ["前端", "后端", "算法", "数据库", "工具链", "项目", "其他"],
  psychoanalysis: ["弗洛伊德", "拉康", "荣格", "客体关系", "自体心理学", "精神病理", "其他"],
  finance: ["宏观", "微观", "公司金融", "投资学", "会计", "计量", "其他"]
};

/* 通用字段名（按专题存取） */
function trackKey(track) {
  return `${STORAGE_KEY}__track__${track.key}`;
}

function emptyTrackState() {
  return {
    version: DATA_VERSION,
    focusSessions: [],
    exams: [],
    journals: [],
    plans: [],   // 学习计划/待办
    notes: [],   // 笔记/记录
    goals: [],   // 目标与复盘
    mistakes: [], // 错题本（高考也复用）
    timer: { subject: "数学", elapsed: 0, startedAt: null },
    createdAt: new Date().toISOString()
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

  clean.mistakes = normalizeMistakes(raw.mistakes);
  clean.plans = normalizePlans(raw.plans);
  clean.notes = normalizeNotes(raw.notes);
  clean.goals = normalizeGoals(raw.goals);
  return clean;
}

function normalizeMistakes(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && isISODate(item.date)).map((item) => {
    const legacyStatus = ["未掌握", "已重做", "已掌握"].includes(item.status) ? item.status : "未掌握";
    // 间隔重复：迁移旧数据（无 review 按旧 status 迁移），并据此派生展示状态
    const review = window.SRS ? SRS.normalizeReview(item.review, legacyStatus) : null;
    return {
      id: String(item.id || makeId()),
      subject: String(item.subject || "其他").slice(0, 20),
      date: item.date,
      question: String(item.question || "").slice(0, 500),
      reason: String(item.reason || "").slice(0, 1000),
      answer: String(item.answer || "").slice(0, 2000),
      status: review ? SRS.deriveStatus(review) : legacyStatus,
      review,
      createdAt: String(item.createdAt || "")
    };
  });
}

function normalizePlans(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && isISODate(item.date)).map((item) => ({
    id: String(item.id || makeId()),
    date: item.date,
    content: String(item.content || "").slice(0, 300),
    done: Boolean(item.done),
    createdAt: String(item.createdAt || "")
  }));
}

function normalizeNotes(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && isISODate(item.date) && String(item.content || "").trim()).map((item) => ({
    id: String(item.id || makeId()),
    date: item.date,
    title: String(item.title || "").slice(0, 50),
    content: String(item.content).slice(0, 5000),
    createdAt: String(item.createdAt || "")
  }));
}

function normalizeGoals(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && String(item.title || "").trim()).map((item) => ({
    id: String(item.id || makeId()),
    title: String(item.title).slice(0, 100),
    deadline: isISODate(item.deadline) ? item.deadline : "",
    review: String(item.review || "").slice(0, 2000),
    done: Boolean(item.done),
    createdAt: String(item.createdAt || "")
  }));
}

function loadState() {
  try {
    const key = CURRENT_TRACK.isMain ? STORAGE_KEY : trackKey(CURRENT_TRACK);
    const saved = localStorage.getItem(key);
    if (!saved) return CURRENT_TRACK.isMain ? createEmptyState() : emptyTrackState();
    if (CURRENT_TRACK.isMain) return normalizeState(JSON.parse(saved));
    return normalizeTrackState(JSON.parse(saved));
  } catch (error) {
    console.warn("无法读取本地数据：", error);
    return CURRENT_TRACK.isMain ? createEmptyState() : emptyTrackState();
  }
}

/* 非高考专题：只规范化 plans/notes/goals/mistakes 四类字段 */
function normalizeTrackState(raw) {
  const clean = emptyTrackState();
  if (!raw || typeof raw !== "object") return clean;
  clean.plans = normalizePlans(raw.plans);
  clean.notes = normalizeNotes(raw.notes);
  clean.goals = normalizeGoals(raw.goals);
  clean.mistakes = normalizeMistakes(raw.mistakes);
  return clean;
}

function saveState() {
  try {
    const key = CURRENT_TRACK.isMain ? STORAGE_KEY : trackKey(CURRENT_TRACK);
    localStorage.setItem(key, JSON.stringify(state));
    // 云同步：登录后异步推送云端（未登录或非云端域名时为 no-op）
    if (window.JCloud) JCloud.push(CURRENT_TRACK.key, state);
    return true;
  } catch (error) {
    console.warn("无法保存本地数据：", error);
    showToast("保存失败：浏览器存储不可用或空间不足，请先导出备份。 ");
    return false;
  }
}

/* 当前专题的通用字段访问器：主专题直接用 state，子专题也统一走 state（已按 key 加载） */
function getPlans() { return state.plans || []; }
function getNotes() { return state.notes || []; }
function getGoals() { return state.goals || []; }
function getMistakes() { return state.mistakes || []; }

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
  if (CURRENT_TRACK.isMain) {
    stats.innerHTML = `<div><strong>${state.focusSessions.length}</strong><span>专注记录</span></div><div><strong>${state.exams.length}</strong><span>考试记录</span></div><div><strong>${state.journals.length}</strong><span>备考日记</span></div><div><strong>${getMistakes().length}</strong><span>错题</span></div><div><strong>${getPlans().length}</strong><span>待办</span></div><div><strong>${getNotes().length}</strong><span>笔记</span></div>`;
  } else {
    stats.innerHTML = `<div><strong>${getPlans().length}</strong><span>待办</span></div><div><strong>${getNotes().length}</strong><span>笔记</span></div><div><strong>${getGoals().length}</strong><span>目标</span></div>`;
  }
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
  renderPlans();
  renderNotes();
  renderGoals();
  renderMistakes();
  renderReviewQueue();
  renderTrackHeader();
  renderDashboard();
}

function exportData() {
  const payload = { ...state, exportedAt: new Date().toISOString(), app: "reticentia", track: CURRENT_TRACK.key };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `reticentia-${CURRENT_TRACK.key}-${toLocalISODate()}.json`;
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
    if (!raw || raw.version !== DATA_VERSION) {
      throw new Error("这不是受支持的备份文件。 ");
    }
    if (!window.confirm("导入会替换当前专题的全部数据，且无法撤销。确定继续吗？")) return;
    state = CURRENT_TRACK.isMain ? normalizeState(raw) : normalizeTrackState(raw);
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

  /* ===== 学习计划/待办 ===== */
  const planForm = $("plan-form");
  if (planForm) {
    planForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const content = $("plan-input").value.trim();
      const date = $("plan-date").value || toLocalISODate();
      if (!content) { $("plan-error").textContent = "待办内容不能为空。"; return; }
      if (!isISODate(date)) { $("plan-error").textContent = "请选择有效日期。"; return; }
      state.plans.push({ id: makeId(), date, content, done: false, createdAt: new Date().toISOString() });
      saveState();
      renderPlans();
      $("plan-input").value = "";
      $("plan-error").textContent = "";
      showToast("已加入待办。 ");
    });
  }
  const planList = $("plan-list");
  if (planList) {
    planList.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-toggle-plan]");
      if (toggle) {
        const plan = state.plans.find((item) => item.id === toggle.dataset.togglePlan);
        if (plan) { plan.done = !plan.done; saveState(); renderPlans(); }
        return;
      }
      const del = event.target.closest("[data-delete-plan]");
      if (del) {
        state.plans = state.plans.filter((item) => item.id !== del.dataset.deletePlan);
        saveState(); renderPlans(); showToast("待办已删除。 ");
      }
    });
  }

  /* ===== 笔记/记录 ===== */
  const noteForm = $("note-form");
  if (noteForm) {
    noteForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const title = $("note-title").value.trim();
      const content = $("note-content").value.trim();
      if (!content) { $("note-error").textContent = "笔记内容不能为空。"; return; }
      state.notes.push({ id: makeId(), date: toLocalISODate(), title, content, createdAt: new Date().toISOString() });
      saveState();
      renderNotes();
      $("note-title").value = ""; $("note-content").value = "";
      $("note-error").textContent = "";
      showToast("笔记已保存。 ");
    });
  }
  const noteList = $("note-list");
  if (noteList) {
    noteList.addEventListener("click", (event) => {
      const del = event.target.closest("[data-delete-note]");
      if (del) {
        state.notes = state.notes.filter((item) => item.id !== del.dataset.deleteNote);
        saveState(); renderNotes(); showToast("笔记已删除。 ");
      }
    });
  }

  /* ===== 目标与复盘 ===== */
  const goalForm = $("goal-form");
  if (goalForm) {
    goalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const title = $("goal-title").value.trim();
      if (!title) { $("goal-error").textContent = "目标不能为空。"; return; }
      state.goals.push({
        id: makeId(), title, deadline: $("goal-deadline").value,
        review: $("goal-review").value.trim(), done: false, createdAt: new Date().toISOString()
      });
      saveState();
      renderGoals();
      $("goal-title").value = ""; $("goal-deadline").value = ""; $("goal-review").value = "";
      $("goal-error").textContent = "";
      showToast("目标已记录。 ");
    });
  }
  const goalList = $("goal-list");
  if (goalList) {
    goalList.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-toggle-goal]");
      if (toggle) {
        const goal = state.goals.find((item) => item.id === toggle.dataset.toggleGoal);
        if (goal) { goal.done = !goal.done; saveState(); renderGoals(); }
        return;
      }
      const del = event.target.closest("[data-delete-goal]");
      if (del) {
        state.goals = state.goals.filter((item) => item.id !== del.dataset.deleteGoal);
        saveState(); renderGoals(); showToast("目标已删除。 ");
      }
    });
  }

  /* ===== 错题本 ===== */
  const mistakeForm = $("mistake-form");
  if (mistakeForm) {
    mistakeForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const subject = $("mistake-subject").value;
      const date = $("mistake-date").value || toLocalISODate();
      const question = $("mistake-question").value.trim();
      if (!question) { $("mistake-error").textContent = "请填写题目内容。"; return; }
      if (!isISODate(date)) { $("mistake-error").textContent = "请选择有效日期。"; return; }
      state.mistakes.push({
        id: makeId(), subject, date, question,
        reason: $("mistake-reason").value.trim(), answer: $("mistake-answer").value.trim(),
        status: "未掌握",
        review: window.SRS ? SRS.createInitialReview() : null,
        createdAt: new Date().toISOString()
      });
      saveState();
      renderMistakes();
      renderReviewQueue();
      $("mistake-question").value = ""; $("mistake-reason").value = ""; $("mistake-answer").value = "";
      $("mistake-error").textContent = "";
      showToast("错题已记录。 ");
    });
  }
  const mistakeList = $("mistake-list");
  if (mistakeList) {
    mistakeList.addEventListener("click", (event) => {
      const del = event.target.closest("[data-delete-mistake]");
      if (del) {
        state.mistakes = state.mistakes.filter((item) => item.id !== del.dataset.deleteMistake);
        saveState(); renderMistakes(); renderReviewQueue(); showToast("错题已删除。 ");
      }
    });
  }

  /* 今日复习：显示正解 + 四档评分 */
  const reviewQueue = $("review-queue");
  if (reviewQueue) {
    reviewQueue.addEventListener("click", (event) => {
      const reveal = event.target.closest("[data-reveal-answer]");
      if (reveal) {
        const card = reveal.closest(".review-card");
        if (card) {
          const ans = card.querySelector(".review-answer");
          const acts = card.querySelector(".review-actions");
          if (ans) ans.hidden = false;
          if (acts) acts.hidden = false;
          reveal.remove();
        }
        return;
      }
      const grade = event.target.closest("[data-grade]");
      if (grade) {
        const mistake = state.mistakes.find((m) => m.id === grade.dataset.grade);
        if (mistake && window.SRS) {
          mistake.review = SRS.updateReview(mistake.review, grade.dataset.quality);
          mistake.status = SRS.deriveStatus(mistake.review);
          saveState(); renderMistakes(); renderReviewQueue();
          showToast("已记录本次复习。 ");
        }
      }
    });
  }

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

/* ===== 渲染：学习计划/待办 ===== */
function renderPlans() {
  const list = $("plan-list");
  if (!list) return;
  const plans = [...getPlans()].sort((a, b) => (a.done - b.done) || b.date.localeCompare(a.date));
  const open = plans.filter((item) => !item.done);
  const done = plans.filter((item) => item.done);
  const openCount = $("plan-open-count");
  if (openCount) openCount.textContent = String(open.length);
  const empty = $("plan-empty");
  if (empty) empty.hidden = plans.length > 0;
  list.innerHTML = [...open, ...done].map((item) => `
    <li class="plan-item ${item.done ? "done" : ""}">
      <button class="plan-check" type="button" data-toggle-plan="${escapeHTML(item.id)}" aria-pressed="${item.done}" aria-label="${item.done ? "标记为未完成" : "标记为完成"}"></button>
      <div class="plan-body">
        <p class="plan-text">${escapeHTML(item.content)}</p>
        <time class="plan-date">${escapeHTML(formatShortDate(item.date))}</time>
      </div>
      <button class="icon-button plan-del" type="button" data-delete-plan="${escapeHTML(item.id)}" aria-label="删除">×</button>
    </li>`).join("");
}

/* ===== 渲染：笔记/记录 ===== */
function renderNotes() {
  const list = $("note-list");
  if (!list) return;
  const notes = [...getNotes()].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const empty = $("note-empty");
  if (empty) empty.hidden = notes.length > 0;
  list.innerHTML = notes.map((item) => `
    <article class="note-card">
      <div class="note-header"><h3>${escapeHTML(item.title || "无标题")}</h3><time>${escapeHTML(item.date)}</time></div>
      <p class="note-content">${escapeHTML(item.content)}</p>
      <div class="record-actions"><button class="text-button delete-record" type="button" data-delete-note="${escapeHTML(item.id)}">删除</button></div>
    </article>`).join("");
}

/* ===== 渲染：目标与复盘 ===== */
function renderGoals() {
  const list = $("goal-list");
  if (!list) return;
  const goals = [...getGoals()].sort((a, b) => (a.done - b.done) || b.createdAt.localeCompare(a.createdAt));
  const empty = $("goal-empty");
  if (empty) empty.hidden = goals.length > 0;
  list.innerHTML = goals.map((item) => `
    <li class="goal-item ${item.done ? "done" : ""}">
      <button class="plan-check" type="button" data-toggle-goal="${escapeHTML(item.id)}" aria-pressed="${item.done}" aria-label="${item.done ? "标记为未完成" : "标记为已完成"}"></button>
      <div class="goal-body">
        <p class="goal-title">${escapeHTML(item.title)}</p>
        ${item.deadline ? `<span class="goal-deadline">截止 ${escapeHTML(item.deadline)}</span>` : ""}
        ${item.review ? `<p class="goal-review">${escapeHTML(item.review)}</p>` : ""}
      </div>
      <button class="icon-button plan-del" type="button" data-delete-goal="${escapeHTML(item.id)}" aria-label="删除">×</button>
    </li>`).join("");
}

/* ===== 渲染：错题本 ===== */
function renderMistakes() {
  const list = $("mistake-list");
  if (!list) return;
  const mistakes = [...getMistakes()].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const empty = $("mistake-empty");
  if (empty) empty.hidden = mistakes.length > 0;
  list.innerHTML = mistakes.map((item) => {
    const due = window.SRS && item.review ? SRS.dueLabel(item.review) : "";
    return `
    <article class="mistake-card" data-status="${escapeHTML(item.status)}">
      <div class="mistake-header">
        <span class="mistake-subject">${escapeHTML(item.subject)}</span>
        <time>${escapeHTML(item.date)}</time>
        <span class="mistake-status">${escapeHTML(item.status)}</span>
        ${due ? `<span class="mistake-due">${escapeHTML(due)}</span>` : ""}
      </div>
      <p class="mistake-question">${escapeHTML(item.question)}</p>
      ${item.reason ? `<p class="mistake-reason"><strong>错因</strong>${escapeHTML(item.reason)}</p>` : ""}
      ${item.answer ? `<p class="mistake-answer"><strong>正解</strong>${escapeHTML(item.answer)}</p>` : ""}
      <div class="record-actions"><button class="text-button delete-record" type="button" data-delete-mistake="${escapeHTML(item.id)}">删除</button></div>
    </article>`;
  }).join("");
}

/* ===== 渲染：今日复习（间隔重复队列） ===== */
function renderReviewQueue() {
  const container = $("review-queue");
  if (!container) return;
  const due = window.SRS ? SRS.getDue(getMistakes()) : [];
  const countEl = $("review-count");
  if (countEl) countEl.textContent = String(due.length);
  const empty = $("review-empty");
  if (empty) empty.hidden = due.length > 0;
  container.innerHTML = due.slice(0, 6).map((item) => {
    const over = window.SRS ? SRS.dueLabel(item.review) : "";
    return `
    <article class="review-card">
      <div class="review-head">
        <span class="mistake-subject">${escapeHTML(item.subject)}</span>
        <span class="review-overdue">${escapeHTML(over)}</span>
      </div>
      <p class="review-question">${escapeHTML(item.question)}</p>
      ${item.reason ? `<p class="review-reason">错因：${escapeHTML(item.reason)}</p>` : ""}
      <div class="review-answer" hidden>${item.answer ? escapeHTML(item.answer) : "（未填写正解）"}</div>
      <div class="review-controls">
        <button class="button button-quiet review-reveal" type="button" data-reveal-answer="${escapeHTML(item.id)}">显示正解</button>
      </div>
      <div class="review-actions" hidden>
        <button class="review-grade grade-again" type="button" data-grade="${escapeHTML(item.id)}" data-quality="again">重来</button>
        <button class="review-grade grade-hard" type="button" data-grade="${escapeHTML(item.id)}" data-quality="hard">困难</button>
        <button class="review-grade grade-good" type="button" data-grade="${escapeHTML(item.id)}" data-quality="good">良好</button>
        <button class="review-grade grade-easy" type="button" data-grade="${escapeHTML(item.id)}" data-quality="easy">简单</button>
      </div>
    </article>`;
  }).join("") || "";
}

/* ===== 渲染：专题头部（非高考专题显示专题名） ===== */
function renderTrackHeader() {
  if (CURRENT_TRACK.isMain) return;
  const brand = $("track-brand");
  if (brand) brand.textContent = CURRENT_TRACK.label;
  const sub = $("track-sub");
  if (sub) sub.textContent = `${CURRENT_TRACK.en} · FIELD NOTES`;
}

/* ===== 渲染：统计看板（高考专属） ===== */
function renderDashboard() {
  const dash = $("dashboard");
  if (!dash) return;
  // 专注总时长
  const totalSeconds = state.focusSessions.reduce((sum, item) => sum + item.seconds, 0);
  const focusDays = new Set(state.focusSessions.map((item) => item.date)).size;
  const focusHours = (totalSeconds / 3600).toFixed(1);
  // 成绩趋势（最近 8 次考试的总分率）
  const exams = sortedExams().slice(0, 8).reverse();
  const examTrend = exams.map((exam) => {
    const full = exam.scores.reduce((s, i) => s + i.full, 0);
    const total = exam.scores.reduce((s, i) => s + i.score, 0);
    return { name: exam.name, pct: full > 0 ? Math.round((total / full) * 100) : 0 };
  });
  const maxPct = Math.max(100, ...examTrend.map((e) => e.pct));

  const setStat = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  setStat("dash-focus-hours", focusHours);
  setStat("dash-focus-days", String(focusDays));
  setStat("dash-exam-count", String(state.exams.length));
  setStat("dash-journal-count", String(state.journals.length));
  setStat("dash-mistake-count", String(getMistakes().length));
  setStat("dash-mistake-mastered", String(getMistakes().filter((m) => m.status === "已掌握").length));

  // 成绩趋势柱状图
  const trendWrap = $("dash-exam-trend");
  if (trendWrap) {
    if (examTrend.length === 0) {
      trendWrap.innerHTML = '<p class="dash-empty">还没有成绩记录，先记录第一次考试。</p>';
    } else {
      trendWrap.innerHTML = examTrend.map((e) => `
        <div class="trend-col" title="${escapeHTML(e.name)} · ${e.pct}%">
          <div class="trend-bar-wrap"><div class="trend-bar" style="height:${Math.max(4, (e.pct / maxPct) * 100)}%"></div></div>
          <span class="trend-pct">${e.pct}</span>
          <span class="trend-name">${escapeHTML(e.name.slice(0, 4))}</span>
        </div>`).join("");
    }
  }
}

renderAll();
if (PAGE === "focus") setInterval(renderTimer, 1000);

/* ===== 云同步：登录后拉取/上传当前专题数据 ===== */
if (window.JCloud) {
  const applyRemote = (raw) => {
    if (!raw || typeof raw !== "object") return;
    state = CURRENT_TRACK.isMain ? normalizeState(raw) : normalizeTrackState(raw);
    const key = CURRENT_TRACK.isMain ? STORAGE_KEY : trackKey(CURRENT_TRACK);
    try { localStorage.setItem(key, JSON.stringify(state)); } catch (error) { /* 忽略 */ }
    renderAll();
  };
  // 云端数据回调（登录成功后由 cloud.js 触发）
  window.__jcloudOnRemote = applyRemote;
  // 本地数据上传回调（云端为空时的首次迁移）
  window.__jcloudOnLocal = (track) => {
    if (track === CURRENT_TRACK.key) JCloud.push(track, state);
  };
  JCloud.bootstrap(CURRENT_TRACK.key, state, applyRemote);
}
