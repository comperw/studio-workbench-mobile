/* WorkSpace · 手机端前端逻辑（原生 JS，无依赖） */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const VIEW_META = {
    today: { title: '今日', desc: () => `${todayShortLabel()} · 先做最重要的那一件` },
    diary: { title: '随心', desc: '写两句今天的心情，收进自己的小日记本' },
    calendar: { title: '日历', desc: '按天填写行程，今天要做的事都放在这里' },
    projects: { title: '项目', desc: '盯住每个项目的下一步' },
    drafts: { title: '草稿箱', desc: '按项目归档 · 可随时转入文案灵感' },
    copy: { title: '文案灵感', desc: '按项目归档 · 可与草稿箱互转' },
    analytics: { title: '数据分析', desc: '记录各平台已发布内容的表现，和文案灵感对得上' },
    time: { title: '工时', desc: '专注计时与本周工时记录' },
    breathe: { title: '喘口气', desc: '给自己一分钟 · 什么都不用完成' },
    goals: { title: '目标', desc: '年度定方向，季度拆阶段，月度排重点，周目标落到下一步' },
    quotes: { title: '客户报价', desc: '把报价和状态放在一个地方' },
    assets: { title: '素材库', desc: '上传本地图片、视频和文件，或记下常用素材的位置' },
    archive: { title: '归档', desc: '做完或暂停的项目都收在这里' },
    zhixia: { title: '知夏', desc: '只在这一个入口：能读工作台数据的 AI 助手' },
    settings: { title: '设置', desc: '本地数据、AI 接口与多电脑同步' }
  };

  const PLATFORMS = ['抖音', '小红书', '视频号', 'B站', '快手', '公众号', '其他'];
  const PLATFORM_COLORS = { '抖音': '#111827', '小红书': '#E11D48', '视频号': '#16A34A', 'B站': '#0EA5E9', '快手': '#EA580C', '公众号': '#059669', '其他': '#64748B' };
  const ACCOUNT_UNSET = '__unset__';
  const APP_BUILT = '1.10.5';
  const GOAL_LEVELS = [
    { key: 'year', label: '年度目标', short: '年度', desc: '年度目标', color: '#0284C7' },
    { key: 'quarter', label: '季度目标', short: '季度', desc: '季度目标', color: '#7C3AED' },
    { key: 'month', label: '月度目标', short: '月度', desc: '月度目标', color: '#0D9488' },
    { key: 'week', label: '周目标', short: '本周', desc: '周目标', color: '#D97706' }
  ];
  const GOAL_LEVEL_MAP = { year: GOAL_LEVELS[0], quarter: GOAL_LEVELS[1], month: GOAL_LEVELS[2], week: GOAL_LEVELS[3] };

  const S = {
    ws: null,
    config: null,
    view: 'today',
    selectedProjectId: null,
    selectedDocId: null,
    selectedDraftId: null,
    calendarDate: null,
    calendarMonth: null,
    diaryDate: null,
    diaryMonth: null,
    diaryMoodDraft: null,
    focusDraftTitle: false,
    analyticsFilter: 'all',
    analyticsAccountFilter: 'all',
    assetFilter: 'all',
    copyFilter: 'all',
    draftProjectFilter: 'all',
    docProjectFilter: 'all',
    homeGoalLevel: 'week',
    goalLevel: 'week',
    goalPeriods: { year: '', quarter: '', month: '', week: '' },
    todoAddOpen: false,
    openBranches: new Set(),
    issuesExpanded: false,
    issueEditId: null,
    chatBusy: false,
    chatDraft: '',
    polishBusy: false,
    focusDocTitle: false,
    saveTimer: null,
    saveDirty: false,
    saveInFlight: false,
    sync: null,
    lastAppliedAt: 0,
    syncBusy: false,
    pendingRemoteApply: false,
    mobileSheet: null,
    mobileDraftDetail: false,
    mobileCopyDetail: false,
    mobileProjectDetail: false,
    breatheReturn: 'today',
    breathe: { active: false, durationMin: 3, elapsed: 0, running: false, done: false, lastTs: 0, raf: 0, popped: new Set(), sound: 'rain', soundOn: true, volume: 60, audioPending: false, actionIdx: 0, _paintKey: '' }
  };

  /* ===================== 基础工具 ===================== */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function ic(name, cls = '') {
    return `<svg class="ic ${cls}"><use href="#i-${name}"/></svg>`;
  }
  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }
  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function two(n) { return String(n).padStart(2, '0'); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function nowIso() { return new Date().toISOString(); }
  function todayISO(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
  function parseDate(v) {
    if (!v) return null;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(v + 'T00:00:00');
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  function sameDay(a, b) {
    if (!a || !b) return false;
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function dayDiff(target, base = new Date()) {
    const a = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    const b = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    return Math.round((a - b) / 86400000);
  }
  function weekdayName(d) { return '周' + '日一二三四五六'[d.getDay()]; }
  function fullDateLabel(d = new Date()) { return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${weekdayName(d)}`; }
  function todayShortLabel(d = new Date()) { return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${weekdayName(d)}`; }
  function greeting() { const h = new Date().getHours(); return h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'; }
  function fmtClock(sec) { sec = Math.max(0, Math.floor(sec)); return `${pad2(Math.floor(sec / 3600))}:${pad2(Math.floor((sec % 3600) / 60))}:${pad2(sec % 60)}`; }
  function fmtHM(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h > 0) return `${h}h ${pad2(m)}m`;
    if (m > 0) return `${m}m`;
    return `${sec}s`;
  }
  function fmtHours(sec) {
    const h = sec / 3600;
    if (h <= 0) return '0h';
    return (Math.round(h * 10) / 10).toFixed(1).replace(/\.0$/, '') + 'h';
  }
  function fmtDocTime(v) {
    const d = parseDate(v); if (!d) return '';
    const now = new Date();
    const base = `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())}`;
    return d.getFullYear() === now.getFullYear() ? base : `${d.getFullYear()} 年 ${base}`;
  }
  function fmtSessionTime(v) {
    const d = parseDate(v); if (!d) return '';
    const now = new Date();
    const diff = dayDiff(d, now);
    const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
    if (diff === 0) return `今天 ${hm}`;
    if (diff === -1) return `昨天 ${hm}`;
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${hm}`;
  }
  function fmtAmount(n) {
    const num = Number(n) || 0;
    return '¥' + num.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  }
  function dueInfo(dueAt) {
    const d = parseDate(dueAt);
    if (!d) return { text: '未设截止', cls: '' };
    const diff = dayDiff(d, new Date());
    if (diff === 0) return { text: '今天', cls: 'today' };
    if (diff === 1) return { text: '明天', cls: '' };
    if (diff === -1) return { text: '昨天', cls: 'overdue' };
    if (diff < -1) return { text: `已过期 ${d.getMonth() + 1}/${d.getDate()}`, cls: 'overdue' };
    if (diff <= 6) return { text: `${diff} 天后`, cls: '' };
    return { text: `${d.getMonth() + 1} 月 ${d.getDate()} 日`, cls: '' };
  }
  function excerpt(text, len = 56) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    return clean.length > len ? clean.slice(0, len) + '…' : (clean || '还没有正文');
  }
  function fmtUpdate(v) {
    const d = parseDate(v); if (!d) return '';
    const now = new Date();
    const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
    if (sameDay(d, now)) return `今天 ${hm}`;
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${hm}`;
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  }

  function ensureWorkspace(ws) {
    if (!ws || typeof ws !== 'object') ws = {};
    ws.schema = 1;
    ws.meta = Object.assign({ workspaceName: '一人工作室', createdAt: nowIso(), updatedAt: nowIso() }, ws.meta || {});
    ws.ui = Object.assign({ focusTaskId: null }, ws.ui || {});
    ws.tasks = Array.isArray(ws.tasks) ? ws.tasks.filter((t) => t && typeof t === 'object').map((t) => Object.assign({ priority: false, parentId: '', sourceIssueId: '' }, t)) : [];
    ws.tasks.forEach((t) => {
      t.parentId = String(t.parentId || '').trim();
      t.sourceIssueId = String(t.sourceIssueId || '').trim();
      t.projectId = String(t.projectId || '');
      t.dueAt = String(t.dueAt || '');
      t.done = !!t.done;
      if (!t.done) t.completedAt = '';
    });
    (function normalizeTaskTree() {
      const byId = new Map(ws.tasks.filter((t) => t.id).map((t) => [t.id, t]));
      ws.tasks.forEach((t) => {
        if (!t.parentId) return;
        const parent = byId.get(t.parentId);
        if (!parent || parent === t || parent.parentId) { t.parentId = ''; return; }
        t.projectId = parent.projectId || '';
        t.dueAt = parent.dueAt || '';
        t.priority = false;
      });
      const kidsByParent = new Map();
      ws.tasks.forEach((t) => { if (!t.parentId) return; if (!kidsByParent.has(t.parentId)) kidsByParent.set(t.parentId, []); kidsByParent.get(t.parentId).push(t); });
      kidsByParent.forEach((kids, pid) => {
        const parent = byId.get(pid); if (!parent) return;
        const allDone = kids.length > 0 && kids.every((k) => k.done);
        if (allDone && !parent.done) { parent.done = true; parent.completedAt = parent.completedAt || nowIso(); }
        else if (!allDone && parent.done) { parent.done = false; parent.completedAt = ''; }
      });
    })();
    ws.projects = Array.isArray(ws.projects) ? ws.projects.map((p) => Object.assign({ priority: false }, p)) : [];
    ws.goals = Array.isArray(ws.goals) ? ws.goals.map(normalizeGoal).filter(Boolean) : [];
    ws.issues = Array.isArray(ws.issues) ? ws.issues.filter((q) => q && typeof q === 'object' && String(q.title || '').trim()).map((q) => {
      const done = !!q.done;
      const date = String(q.date || '').slice(0, 10) || todayISO();
      return Object.assign({ blocker: '', nextStep: '', convertedTaskId: '' }, q, {
        id: q.id || uid('iss'),
        title: String(q.title || '').trim(),
        blocker: String(q.blocker || '').trim(),
        nextStep: String(q.nextStep || '').trim(),
        done,
        date,
        convertedTaskId: String(q.convertedTaskId || '').trim(),
        createdAt: q.createdAt || nowIso(),
        updatedAt: q.updatedAt || q.createdAt || nowIso(),
        completedAt: done ? (q.completedAt || q.updatedAt || q.createdAt || nowIso()) : ''
      });
    }) : [];
    ws.docs = Array.isArray(ws.docs) ? ws.docs.map((d) => Object.assign({ history: [], photos: [], projectId: '' }, d)) : [];
    ws.docs.forEach((d) => { if (!Array.isArray(d.photos)) d.photos = []; if (!d.projectId) d.projectId = ''; });
    ws.drafts = Array.isArray(ws.drafts) ? ws.drafts.map((d) => Object.assign({ photos: [], projectId: '' }, d)) : [];
    ws.drafts.forEach((d) => { if (!Array.isArray(d.photos)) d.photos = []; if (!d.projectId) d.projectId = ''; });
    ws.diaries = Array.isArray(ws.diaries) ? ws.diaries.filter((d) => d && typeof d === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(d.date || ''))).map((d) => Object.assign({ title: '', content: '', mood: 'happy', photos: [] }, d)) : [];
    ws.diaries.forEach((d) => { if (!Array.isArray(d.photos)) d.photos = []; if (!['happy', 'calm', 'tired', 'joy'].includes(d.mood)) d.mood = 'happy'; d.title = String(d.title || ''); d.content = String(d.content || ''); });
    ws.analytics = Array.isArray(ws.analytics) ? ws.analytics.map((r) => Object.assign({ photos: [] }, r)) : [];
    ws.analytics.forEach((r) => { if (!Array.isArray(r.photos)) r.photos = []; });
    ws.schedules = Array.isArray(ws.schedules) ? ws.schedules : [];
    ws.time = Object.assign({ running: null, sessions: [] }, ws.time || {});
    ws.time.sessions = Array.isArray(ws.time.sessions) ? ws.time.sessions : [];
    ws.quotes = Array.isArray(ws.quotes) ? ws.quotes : [];
    ws.assets = Array.isArray(ws.assets) ? ws.assets : [];
    ws.ai = Object.assign({ messages: [] }, ws.ai || {});
    ws.ai.messages = Array.isArray(ws.ai.messages) ? ws.ai.messages : [];
    return ws;
  }

  async function api(path, opts = {}) {
    const init = Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts);
    let res;
    try {
      res = await fetch(path, init);
    } catch (e) {
      const err = new Error('连不上本地服务，请重新打开工作台');
      err.code = 'local_offline';
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (_) { /* ignore */ }
    if (!res.ok) {
      const err = new Error((data && data.message) || `请求失败（${res.status}）`);
      err.code = data && data.error;
      throw err;
    }
    return data;
  }

  /* ===================== 数据查询 ===================== */
  function findProject(id) { return S.ws.projects.find((p) => p.id === id) || null; }
  function findDoc(id) { return S.ws.docs.find((d) => d.id === id) || null; }
  function findDraft(id) { return S.ws.drafts.find((d) => d.id === id) || null; }
  function findDiary(id) { return (S.ws.diaries || []).find((d) => d.id === id) || null; }
  function findAnalytics(id) { return S.ws.analytics.find((r) => r.id === id) || null; }
  function activeProjects() {
    return S.ws.projects.filter((p) => !p.archived && p.status !== 'done')
      .sort((a, b) => Number(!!b.priority) - Number(!!a.priority) || (a.status === 'paused' ? 1 : 0) - (b.status === 'paused' ? 1 : 0) || (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0));
  }
  function findTask(id) { return S.ws.tasks.find((t) => t.id === id) || null; }
  function childTasksOf(parentId) {
    return S.ws.tasks.filter((t) => t.parentId === parentId)
      .sort((a, b) => (parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0));
  }
  function branchStats(parent) {
    const kids = childTasksOf(parent.id);
    const done = kids.filter((k) => k.done).length;
    return { kids, total: kids.length, done, pct: kids.length ? Math.round(done / kids.length * 100) : 0, allDone: kids.length > 0 && done === kids.length };
  }
  function sortedOpenTasks() {
    return S.ws.tasks.filter((t) => !t.done && !t.parentId).sort((a, b) => {
      const pr = Number(!!b.priority) - Number(!!a.priority);
      if (pr !== 0) return pr;
      const da = parseDate(a.dueAt); const db = parseDate(b.dueAt);
      const ta = da ? da.getTime() : Infinity, tb = db ? db.getTime() : Infinity;
      if (ta !== tb) return ta - tb;
      return (parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0);
    });
  }
  function schedulesOn(date) {
    return (S.ws.schedules || []).filter((s) => s && s.date === date)
      .sort((a, b) => String(a.time || '99:99').localeCompare(String(b.time || '99:99')) || (parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0));
  }
  function doneTodayTasks() {
    const now = new Date();
    return S.ws.tasks.filter((t) => !t.parentId && t.done && sameDay(parseDate(t.completedAt), now))
      .sort((a, b) => (parseDate(b.completedAt) || 0) - (parseDate(a.completedAt) || 0));
  }
  function getFocusTask() {
    const id = S.ws.ui.focusTaskId;
    if (id) {
      const t = S.ws.tasks.find((x) => x.id === id && !x.done && !x.parentId);
      if (t) return t;
    }
    return sortedOpenTasks()[0] || null;
  }
  function sortedDocs() {
    return [...S.ws.docs].sort((a, b) => (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0));
  }
  function sortedDrafts() {
    return [...S.ws.drafts].sort((a, b) => (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0));
  }
  /* 草稿 / 文案的项目归档与互转 */
  const RECORD_COLORS = ['#0EA5E9', '#EC4899', '#F59E0B', '#8B5CF6', '#10B981', '#F97316', '#6366F1', '#64748B'];
  function recordProjectId(rec) {
    const id = rec && rec.projectId ? String(rec.projectId) : '';
    return id && findProject(id) ? id : '';
  }
  function recordProjectKey(rec) { return recordProjectId(rec) || '__unassigned__'; }
  function recordProjectName(rec) {
    const id = recordProjectId(rec);
    const p = id ? findProject(id) : null;
    return p ? (p.name || '未命名项目') : '未分项目';
  }
  function projectDotColor(projectId) {
    if (!projectId) return '#CBD5E1';
    const i = S.ws.projects.findIndex((p) => p.id === projectId);
    return RECORD_COLORS[(i >= 0 ? i : 0) % RECORD_COLORS.length];
  }
  function projectChipHtml(rec) {
    const pid = recordProjectId(rec);
    return `<span class="proj-chip"><i class="pdot" style="background:${projectDotColor(pid)}"></i>${esc(recordProjectName(rec))}</span>`;
  }
  function fmtListUpdate(iso) {
    const d = parseDate(iso);
    if (!d) return '';
    return `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
  }
  function normalizeRecordFilter(filter, records) {
    if (!filter || filter === 'all') return 'all';
    return records.some((r) => recordProjectKey(r) === filter) ? filter : 'all';
  }
  function projectFilterBarHtml(kind, records, activeFilter) {
    if (!records.length) return '';
    const counts = {};
    records.forEach((r) => { const k = recordProjectKey(r); counts[k] = (counts[k] || 0) + 1; });
    const action = kind === 'draft' ? 'draft-project-filter' : 'doc-project-filter';
    const chips = [`<button class="pb-chip${activeFilter === 'all' ? ' on' : ''}" data-action="${action}" data-project="all">${ic('folder')}全部项目<em>${records.length}</em></button>`];
    S.ws.projects.forEach((p) => {
      const n = counts[p.id] || 0;
      if (!n) return;
      chips.push(`<button class="pb-chip${activeFilter === p.id ? ' on' : ''}" data-action="${action}" data-project="${esc(p.id)}"><i class="pdot" style="background:${projectDotColor(p.id)}"></i>${esc(p.name || '未命名项目')}<em>${n}</em></button>`);
    });
    const un = counts.__unassigned__ || 0;
    if (un) chips.push(`<button class="pb-chip${activeFilter === '__unassigned__' ? ' on' : ''}" data-action="${action}" data-project="__unassigned__"><i class="pdot" style="background:#CBD5E1"></i>未分项目<em>${un}</em></button>`);
    const note = kind === 'draft'
      ? '草稿箱 ⇄ 文案灵感 · 项目和照片一起带过去'
      : '文案灵感 ⇄ 草稿箱 · 没写完可以随时退回';
    return `<section class="wb-card project-bar"><span class="pb-label">${ic('folder')}项目</span>${chips.join('')}<span class="pb-note">${note}</span></section>`;
  }
  function projectSelectHtml(rec, selectId, changeKey) {
    const current = recordProjectId(rec);
    const opts = ['<option value="">未分项目</option>'].concat(S.ws.projects.map((p) => `<option value="${esc(p.id)}"${current === p.id ? ' selected' : ''}>${esc(p.name || '未命名项目')}${p.archived ? '（已归档）' : ''}</option>`)).join('');
    return `<span class="proj-field">${ic('folder')}<select id="${selectId}" data-change="${changeKey}" aria-label="所属项目">${opts}</select></span>`;
  }
  function draftWordCount(text) {
    return String(text || '').replace(/\s/g, '').length;
  }
  function numVal(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function fmtMetric(n) {
    n = numVal(n);
    const abs = Math.abs(n);
    if (abs >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
    if (abs >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return n.toLocaleString('zh-CN');
  }
  function fmtRate(n) {
    n = Math.max(0, numVal(n));
    return (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, '') + '%';
  }
  function interactionRate(r) {
    const views = numVal(r.views);
    if (views <= 0) return 0;
    return (numVal(r.likes) + numVal(r.comments) + numVal(r.saves) + numVal(r.shares)) / views * 100;
  }
  function sortedAnalytics() {
    return [...S.ws.analytics].sort((a, b) => (parseDate(b.publishDate) || 0) - (parseDate(a.publishDate) || 0) || (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0));
  }
  function platformTagHtml(platform) {
    const name = platform || '其他';
    const color = PLATFORM_COLORS[name] || '#64748B';
    return `<span class="platform-tag"><i style="background:${color}"></i>${esc(name)}</span>`;
  }
  function recPlatform(r) { return (r && r.platform) || '其他'; }
  function recAccount(r) { return String((r && r.account) || '').trim(); }
  function recAccountKey(r) { return recAccount(r) || ACCOUNT_UNSET; }
  function accountLabel(key) { return key === ACCOUNT_UNSET ? '未填账号' : key; }
  function accountFilterValue(platform, key) { return encodeURIComponent(platform) + '::' + encodeURIComponent(key); }
  function recAccountValue(r) { return accountFilterValue(recPlatform(r), recAccountKey(r)); }
  function accountValues(records) {
    const seen = new Set();
    return records.filter((r) => { const v = recAccountValue(r); if (seen.has(v)) return false; seen.add(v); return true; });
  }
  function elapsedSeconds(running) {
    if (!running || !running.startedAt) return 0;
    const start = parseDate(running.startedAt);
    if (!start) return 0;
    return Math.max(0, Math.floor((Date.now() - start.getTime()) / 1000));
  }
  function investedSeconds(taskId, projectId) {
    return S.ws.time.sessions.reduce((sum, s) => {
      if ((taskId && s.taskId === taskId) || (projectId && s.projectId === projectId)) sum += Number(s.seconds) || 0;
      return sum;
    }, 0);
  }
  function daysWaiting(since) {
    const d = parseDate(since);
    if (!d) return null;
    return Math.max(0, dayDiff(new Date(), d));
  }
  function weekInfo() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dow = (start.getDay() + 6) % 7; // 周一=0
    start.setDate(start.getDate() - dow);
    const labels = ['一', '二', '三', '四', '五', '六', '日'];
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      days.push({ key: todayISO(d), date: d, seconds: 0, label: labels[i], isToday: sameDay(d, now) });
    }
    S.ws.time.sessions.forEach((s) => {
      const d = parseDate(s.startedAt); if (!d) return;
      const item = days.find((x) => x.key === todayISO(d));
      if (item) item.seconds += Number(s.seconds) || 0;
    });
    const total = days.reduce((a, b) => a + b.seconds, 0);
    return { start, days, total };
  }
  function weekBarsHtml(info, big = false) {
    const max = Math.max(...info.days.map((d) => d.seconds), 1);
    const maxPx = big ? 42 : 28;
    return info.days.map((d) => {
      const h = d.seconds > 0 ? 4 + Math.round(maxPx * d.seconds / max) : 4;
      const peak = d.seconds > 0 && d.seconds === max;
      return `<div class="wcol"><div class="wbar ${peak ? 'peak' : ''}" style="height:${h}px"></div><span class="wlabel ${d.isToday ? 'today' : ''}">${d.label}</span></div>`;
    }).join('');
  }

  /* ===================== 目标：周期、进度与统计 ===================== */
  const GOAL_LEVEL_ORDER = { week: 0, month: 1, quarter: 2, year: 3 };

  function goalPeriodKey(level, date = new Date()) {
    const d = (date instanceof Date) ? date : (parseDate(date) || new Date());
    const y = d.getFullYear(), m = d.getMonth() + 1;
    if (level === 'year') return String(y);
    if (level === 'quarter') return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
    if (level === 'month') return `${y}-${pad2(m)}`;
    const s = new Date(y, d.getMonth(), d.getDate());
    s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
    return todayISO(s);
  }

  function goalPeriodInfo(level, key) {
    const now = new Date();
    const curKey = goalPeriodKey(level, now);
    const safeKey = key || curKey;
    const isCurrent = safeKey === curKey;
    let start, end, label, heading, shortLabel;
    if (level === 'year') {
      const y = Number(safeKey) || now.getFullYear();
      start = new Date(y, 0, 1); end = new Date(y, 11, 31);
      label = `${y} 年`; heading = `${y} 年度目标`; shortLabel = `${y} 年`;
    } else if (level === 'quarter') {
      const mt = /^(\d{4})-Q([1-4])$/.exec(safeKey) || /^(\d{4})-Q([1-4])$/.exec(curKey);
      const y = Number(mt[1]), q = Number(mt[2]);
      start = new Date(y, (q - 1) * 3, 1); end = new Date(y, q * 3, 0);
      label = `${y} 年 Q${q} · ${(q - 1) * 3 + 1}–${q * 3} 月`; heading = `${y} Q${q} 季度目标`; shortLabel = `${y} Q${q}`;
    } else if (level === 'month') {
      const mt = /^(\d{4})-(\d{2})$/.exec(safeKey) || /^(\d{4})-(\d{2})$/.exec(curKey);
      const y = Number(mt[1]), m = Number(mt[2]);
      start = new Date(y, m - 1, 1); end = new Date(y, m, 0);
      label = `${y} 年 ${m} 月`; heading = `${y} 年 ${m} 月目标`; shortLabel = `${y} 年 ${m} 月`;
    } else {
      start = parseDate(safeKey) || parseDate(curKey) || now;
      start = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      end = new Date(start); end.setDate(start.getDate() + 6);
      const rl = `${start.getMonth() + 1}.${start.getDate()}–${end.getMonth() + 1}.${end.getDate()}`;
      label = `${start.getFullYear()} 年 ${start.getMonth() + 1} 月 ${start.getDate()} 日那周`;
      const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const curStart = parseDate(curKey) || today0;
      const weekDiff = Math.round((start - new Date(curStart.getFullYear(), curStart.getMonth(), curStart.getDate())) / 604800000);
      const rel = isCurrent ? '本周' : weekDiff === -1 ? '上周' : weekDiff === 1 ? '下周' : weekDiff < 0 ? `${Math.abs(weekDiff)} 周前` : `${weekDiff} 周后`;
      heading = `${rel} · ${rl}`; shortLabel = `${rel} · ${rl}`;
    }
    return { key: safeKey, level, isCurrent, start, end, startISO: todayISO(start), endISO: todayISO(end), label, heading, shortLabel };
  }

  function goalPeriodOptions(level, selectedKey) {
    const now = new Date();
    const keys = [];
    const add = (k) => { if (k && !keys.includes(k)) keys.push(k); };
    if (level === 'year') {
      for (let i = -2; i <= 2; i++) add(String(now.getFullYear() + i));
    } else if (level === 'quarter') {
      const base = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
      for (let i = -3; i <= 3; i++) {
        const d = new Date(base.getFullYear(), base.getMonth() + i * 3, 1);
        add(`${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`);
      }
    } else if (level === 'month') {
      for (let i = -6; i <= 6; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
        add(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
      }
    } else {
      const base = parseDate(goalPeriodKey('week', now)) || now;
      for (let i = -6; i <= 6; i++) {
        const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i * 7);
        add(goalPeriodKey('week', d));
      }
    }
    add(selectedKey);
    add(goalPeriodKey(level, now));
    return keys.sort((a, b) => goalPeriodInfo(level, a).start - goalPeriodInfo(level, b).start)
      .map((k) => ({ key: k, info: goalPeriodInfo(level, k) }));
  }

  function shiftGoalPeriod(level, key, delta) {
    const info = goalPeriodInfo(level, key);
    if (level === 'year') return String(info.start.getFullYear() + delta);
    if (level === 'quarter') {
      const d = new Date(info.start.getFullYear(), info.start.getMonth() + delta * 3, 1);
      return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
    }
    if (level === 'month') {
      const d = new Date(info.start.getFullYear(), info.start.getMonth() + delta, 1);
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    }
    const d = new Date(info.start); d.setDate(d.getDate() + delta * 7);
    return todayISO(d);
  }

  function currentGoalPeriod(level) { return goalPeriodKey(level, new Date()); }
  function viewGoalPeriod(level) { return (S.goalPeriods && S.goalPeriods[level]) || currentGoalPeriod(level); }

  function normalizeGoal(g) {
    if (!g || typeof g !== 'object') return null;
    const level = GOAL_LEVEL_MAP[g.level] ? g.level : 'month';
    const krs = (Array.isArray(g.keyResults) ? g.keyResults : []).filter((k) => k && typeof k === 'object').map((k) => {
      const target = Math.max(1, Math.round(Number(k.target) || 1));
      const current = Math.min(target, Math.max(0, Math.round(Number(k.current) || 0)));
      return { id: k.id || uid('kr'), title: String(k.title || '').trim(), target, current, createdAt: k.createdAt || nowIso(), updatedAt: k.updatedAt || nowIso() };
    }).filter((k) => k.title);
    const goal = Object.assign({ id: uid('gl'), level, period: '', title: '', note: '', projectId: '', progress: 0, status: 'active', keyResults: [], createdAt: nowIso(), updatedAt: nowIso(), completedAt: '' }, g);
    goal.id = String(goal.id || uid('gl'));
    goal.level = level;
    goal.keyResults = krs;
    goal.period = String(g.period || goalPeriodKey(level, parseDate(g.completedAt) || new Date()));
    goal.title = String(goal.title || '').trim();
    goal.note = String(goal.note || '').trim();
    goal.projectId = String(goal.projectId || '');
    if (!goal.createdAt) goal.createdAt = nowIso();
    if (!goal.updatedAt) goal.updatedAt = nowIso();
    return goal;
  }

  function findGoal(id) { return S.ws.goals.find((g) => g.id === id) || null; }
  function goalKrDone(k) { return Number(k.current) >= Math.max(1, Number(k.target) || 1); }
  function goalKrDoneCount(g) { return g.keyResults.filter(goalKrDone).length; }
  function goalProgressValue(g) {
    if (g.keyResults && g.keyResults.length) {
      let total = 0, cur = 0;
      g.keyResults.forEach((k) => {
        const t = Math.max(1, Number(k.target) || 1);
        total += t; cur += Math.min(t, Math.max(0, Number(k.current) || 0));
      });
      return total ? Math.round(cur / total * 100) : 0;
    }
    return clamp(Math.round(Number(g.progress) || 0), 0, 100);
  }
  function recalcGoal(g) {
    g.keyResults = Array.isArray(g.keyResults) ? g.keyResults : [];
    g.progress = goalProgressValue(g);
    const done = g.keyResults.length ? g.keyResults.every(goalKrDone) : g.progress >= 100;
    if (done) { g.status = 'done'; if (!g.completedAt) g.completedAt = nowIso(); }
    else { g.status = 'active'; g.completedAt = ''; }
    g.updatedAt = nowIso();
    return g;
  }
  function goalsFor(level, period) { return S.ws.goals.filter((g) => g.level === level && g.period === period); }
  function sortedGoals(list) {
    return [...list].sort((a, b) => {
      const d = (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0);
      if (d) return d;
      const ea = goalPeriodInfo(a.level, a.period).end - goalPeriodInfo(b.level, b.period).end;
      if (ea) return ea;
      return (parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0);
    });
  }
  function goalSummary(level, period) {
    const items = goalsFor(level, period);
    const done = items.filter((g) => g.status === 'done').length;
    const avg = items.length ? Math.round(items.reduce((s, g) => s + goalProgressValue(g), 0) / items.length) : 0;
    let krDone = 0, krTotal = 0;
    items.forEach((g) => g.keyResults.forEach((k) => { krTotal++; if (goalKrDone(k)) krDone++; }));
    return { items, count: items.length, done, active: items.length - done, avg, krDone, krTotal };
  }
  function goalNextStep(g) {
    const pending = g.keyResults.find((k) => !goalKrDone(k));
    if (pending) return pending.title;
    if (g.keyResults.length) return '关键结果已全部完成';
    if (g.note) return g.note;
    return '点编辑补充关键结果';
  }
  function goalDueInfo(g) {
    const end = goalPeriodInfo(g.level, g.period).end;
    const diff = dayDiff(end, new Date());
    if (diff < 0) return { text: `已截止`, long: `已截止 ${todayISO(end)} · 逾期 ${-diff} 天`, diff, overdue: true };
    if (diff === 0) return { text: '今天截止', long: `今天截止 · ${todayISO(end)}`, diff, overdue: false };
    return { text: `${diff} 天后`, long: `截止 ${todayISO(end)} · 还剩 ${diff} 天`, diff, overdue: false };
  }
  function goalOverlapsCurrentWeek(g) {
    const info = goalPeriodInfo(g.level, g.period);
    const wk = goalPeriodInfo('week', goalPeriodKey('week', new Date()));
    return info.start.getTime() <= wk.end.getTime() && info.end.getTime() >= wk.start.getTime();
  }
  function weekFocusItems(limit = 4) {
    const out = [];
    const active = S.ws.goals.filter((g) => g.status !== 'done' && goalOverlapsCurrentWeek(g));
    active.sort((a, b) => (GOAL_LEVEL_ORDER[a.level] - GOAL_LEVEL_ORDER[b.level]) || (goalPeriodInfo(a.level, a.period).end - goalPeriodInfo(b.level, b.period).end) || ((parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0)));
    active.forEach((g) => {
      (g.keyResults || []).forEach((k) => { if (!goalKrDone(k) && out.length < limit) out.push({ goal: g, kr: k }); });
    });
    return out;
  }
  function activeGoalsByDeadline() {
    return S.ws.goals.filter((g) => g.status !== 'done')
      .sort((a, b) => goalPeriodInfo(a.level, a.period).end - goalPeriodInfo(b.level, b.period).end || (GOAL_LEVEL_ORDER[a.level] - GOAL_LEVEL_ORDER[b.level]));
  }
  function refreshGoalViews() {
    if (S.view === 'goals') renderGoals();
    else if (S.view === 'today') renderToday();
    else renderView();
  }

  /* ===================== 保存与同步状态 ===================== */
  function fmtSyncTime(v) {
    const d = parseDate(v); if (!d) return '';
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diff < 20) return '刚刚';
    if (diff < 60) return `${diff} 秒前`;
    if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
    if (sameDay(d, new Date())) return `今天 ${two(d.getHours())}:${two(d.getMinutes())}`;
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${two(d.getHours())}:${two(d.getMinutes())}`;
  }
  function syncStateMeta(sync) {
    const s = sync || {};
    if (!s.configured) return (s.hasToken || s.repo) ? { label: '已停用', cls: 'off', dot: '' } : { label: '未配置', cls: 'off', dot: '' };
    switch (s.state) {
      case 'synced': return { label: '已同步', cls: '', dot: 'green' };
      case 'syncing': return { label: '同步中', cls: 'info', dot: 'blue' };
      case 'pending': return { label: '待推送', cls: 'warn', dot: 'amber' };
      case 'offline': return { label: '离线', cls: 'warn', dot: 'amber' };
      case 'error': return { label: '同步出错', cls: 'err', dot: 'red' };
      default: return { label: '已同步', cls: '', dot: 'green' };
    }
  }
  function renderSyncBadge() {
    const dot = $('#syncDot'), title = $('#syncTitle'), sub = $('#syncSub');
    if (!dot) return;
    const sync = S.sync || (S.config && S.config.sync) || null;
    if (!sync) {
      dot.className = 'dot green'; title.textContent = '本地已保存'; sub.textContent = '仅本机 · 待配置同步';
      return;
    }
    if (!sync.configured) {
      const hasAny = sync.hasToken || sync.repo;
      dot.className = 'dot' + (hasAny ? '' : ' green');
      title.textContent = hasAny ? '同步已停用' : '本地已保存';
      sub.textContent = hasAny ? '仅本机 · 可在设置里启用' : '仅本机 · 待配置同步';
      return;
    }
    const meta = syncStateMeta(sync);
    dot.className = 'dot ' + meta.dot;
    title.textContent = meta.label === '已同步' ? '已同步' : meta.label === '同步中' ? '正在同步…' : meta.label;
    const repoShort = sync.repo ? sync.repo.split('/').pop() : '';
    const timeTxt = sync.state === 'synced' ? fmtSyncTime(sync.lastSyncAt) : '';
    sub.textContent = [repoShort, S.pendingRemoteApply ? '有新更新待刷新' : timeTxt].filter(Boolean).join(' · ') || sync.message || 'GitHub 同步';
  }
  function setSync(state) {
    const dot = $('#syncDot'), title = $('#syncTitle'), sub = $('#syncSub');
    if (!dot) return;
    if (state === 'saving') { dot.className = 'dot amber'; title.textContent = '正在保存…'; sub.textContent = '写入本机 JSON'; }
    else if (state === 'error') { dot.className = 'dot amber'; title.textContent = '保存失败'; sub.textContent = '检查本地服务是否在运行'; }
    else { renderSyncBadge(); }
  }
  function isEditing() {
    const a = document.activeElement;
    if (!a || !a.matches) return false;
    if (a.closest('.modal')) return true;
    return a.matches('input, textarea, select') || a.isContentEditable;
  }
  async function refreshSyncStatus() {
    try {
      const st = await api('/api/sync/status');
      S.sync = st;
      if (S.config) S.config.sync = st;
      if (typeof st.appliedAt === 'number' && st.appliedAt > 0) {
        if (!S.lastAppliedAt) S.lastAppliedAt = st.appliedAt;
        else if (st.appliedAt !== S.lastAppliedAt) {
          S.pendingRemoteApply = true;
          tryApplyRemote();
        }
      }
      renderSyncBadge();
      updateSyncSettingsStatus();
      return st;
    } catch (_) { return null; }
  }
  async function tryApplyRemote() {
    if (!S.pendingRemoteApply) return;
    if (S.saveDirty || S.saveInFlight || isEditing()) return;
    const target = (S.sync && S.sync.appliedAt) || 0;
    if (!target) { S.pendingRemoteApply = false; return; }
    S.pendingRemoteApply = false;
    try {
      const ws = await api('/api/workspace');
      if (S.saveDirty || S.saveInFlight) { S.pendingRemoteApply = true; return; }
      S.ws = ensureWorkspace(ws);
      S.lastAppliedAt = target;
      if (S.selectedProjectId && !S.ws.projects.some((p) => p.id === S.selectedProjectId)) S.selectedProjectId = null;
      if (S.selectedDocId && !S.ws.docs.some((d) => d.id === S.selectedDocId)) S.selectedDocId = null;
      if (S.selectedDraftId && !S.ws.drafts.some((d) => d.id === S.selectedDraftId)) S.selectedDraftId = null;
      renderChrome();
      renderView();
      toast('已同步其他电脑的更新', 'ok');
    } catch (_) {
      S.pendingRemoteApply = true;
    }
  }
  function scheduleSave(immediate = false) {
    S.saveDirty = true;
    setSync('saving');
    $$('.save-state').forEach((el) => { el.textContent = '保存中…'; el.classList.remove('saved'); });
    $$('.diary-saved-text').forEach((el) => { el.textContent = '正在保存…'; });
    clearTimeout(S.saveTimer);
    if (immediate) { S.saveTimer = null; flushSave(); return; }
    S.saveTimer = setTimeout(() => { S.saveTimer = null; flushSave(); }, 450);
  }
  async function flushSave() {
    if (S.saveInFlight) { S.saveDirty = true; return; }
    if (!S.saveDirty) return;
    S.saveDirty = false;
    S.saveInFlight = true;
    try {
      await api('/api/workspace', { method: 'PUT', body: JSON.stringify(S.ws) });
      S.saveInFlight = false;
      setSync('saved');
      $$('.save-state').forEach((el) => { el.textContent = '已保存'; el.classList.add('saved'); });
      { const _dt = new Date(); const _hm = diaryD2(_dt.getHours()) + ':' + diaryD2(_dt.getMinutes()); $$('.diary-saved-text').forEach((el) => { el.textContent = '已自动保存 ' + _hm; const _pill = el.closest('.diary-saved-pill'); if (_pill) _pill.classList.remove('empty'); }); }
      refreshSyncStatus();
      if (S.saveDirty && !S.saveTimer) S.saveTimer = setTimeout(() => { S.saveTimer = null; flushSave(); }, 200);
    } catch (e) {
      S.saveInFlight = false;
      S.saveDirty = false;
      setSync('error');
      $$('.diary-saved-text').forEach((el) => { el.textContent = '保存失败，稍后再试'; });
      toast(e.message || '保存失败', 'err');
    }
  }

  /* ===================== Toast / Modal ===================== */
  function toast(msg, kind = '', ms = 2600) {
    const root = $('#toastRoot');
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .2s'; setTimeout(() => el.remove(), 220); }, ms);
  }
  function openModal(html, opts = {}) {
    const root = $('#modalRoot');
    root.innerHTML = `<div class="modal-mask"><div class="modal ${opts.wide ? 'wide' : ''} ${opts.cls || ''}">${html}</div></div>`;
    const modal = root.querySelector('.modal');
    if (opts.onMount) opts.onMount(modal);
    return modal;
  }
  function closeModal() { $('#modalRoot').innerHTML = ''; }
  function confirmDialog(opts) {
    openModal(`
      <div class="modal-head"><h3>${esc(opts.title || '确认')}</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <div style="font-size:13px;color:var(--text2);line-height:1.7">${opts.message || ''}</div>
      <div class="modal-actions">
        <button class="btn-outline" data-close-modal>取消</button>
        <button class="btn-primary" id="confirmOk" ${opts.danger === false ? '' : 'style="background:var(--danger);box-shadow:none"'}>${esc(opts.okText || '确定')}</button>
      </div>`, {
      onMount(modal) {
        modal.querySelector('#confirmOk').addEventListener('click', () => { closeModal(); opts.onOk && opts.onOk(); });
      }
    });
  }
  function showAiKeyModal() {
    openModal(`
      <div class="modal-head"><h3>先配置 AI 接口</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <div style="font-size:13px;color:var(--text2);line-height:1.75">「AI 美化」和「知夏」需要 DeepSeek API Key。<br>Key 只保存在这台电脑的 <code>data/config.json</code>，不会写进工作台数据。</div>
      <div class="modal-actions">
        <button class="btn-outline" data-close-modal>以后再说</button>
        <button class="btn-primary" id="goAiSettings">去设置填写</button>
      </div>`, {
      onMount(modal) {
        modal.querySelector('#goAiSettings').addEventListener('click', () => { closeModal(); go('settings'); setTimeout(() => $('#setApiKey') && $('#setApiKey').focus(), 60); });
      }
    });
  }

  /* ===================== 计时器 ===================== */
  function startTimer() {
    if (S.ws.time.running) return;
    const focus = getFocusTask();
    const proj = focus && focus.projectId ? findProject(focus.projectId) : null;
    const title = focus ? (proj ? `${proj.name} · ${focus.title}` : focus.title) : '自由专注';
    S.ws.time.running = {
      taskId: focus ? focus.id : null,
      projectId: proj ? proj.id : null,
      title,
      startedAt: nowIso()
    };
    scheduleSave();
    refreshTimerUI();
    renderView();
    toast('开始计时，专注做这一件');
  }
  function stopTimer() {
    const r = S.ws.time.running;
    if (!r) return;
    const sec = Math.max(1, elapsedSeconds(r));
    S.ws.time.sessions.unshift({
      id: uid('s'), taskId: r.taskId || null, projectId: r.projectId || null, title: r.title,
      startedAt: r.startedAt, endedAt: nowIso(), seconds: sec
    });
    S.ws.time.running = null;
    scheduleSave();
    refreshTimerUI();
    renderView();
    toast(`已记录 ${fmtHM(sec)}`, 'ok');
  }
  function refreshTimerUI() {
    if (!S.ws) return;
    const r = S.ws.time.running;
    const sec = r ? elapsedSeconds(r) : 0;
    const pill = $('#timerPill'), top = $('#topTimer'), big = $('#bigTimer');
    if (pill) pill.classList.toggle('idle', !r);
    if (top) top.textContent = fmtClock(sec);
    if (big) big.textContent = fmtClock(sec);
  }

  /* ===================== 页面外壳 ===================== */
  function mobileTabFor(view) {
    if (view === 'drafts' || view === 'copy' || view === 'analytics') return 'content';
    if (['goals', 'time', 'breathe', 'quotes', 'assets', 'archive', 'zhixia', 'settings'].includes(view)) return 'more';
    return view;
  }
  function closeMobileSheet() {
    const root = $('#mobileSheetRoot');
    if (root) root.innerHTML = '';
    S.mobileSheet = null;
  }
  function mobileSyncInfo() {
    const dot = $('#syncDot'), title = $('#syncTitle'), sub = $('#syncSub');
    return {
      dotCls: dot ? dot.className : 'dot',
      title: title ? title.textContent : '本地已保存',
      sub: sub ? sub.textContent : ''
    };
  }
  function openMobileSheet(kind) {
    if (!S.ws) return;
    const root = $('#mobileSheetRoot');
    if (!root) return;
    if (S.mobileSheet === kind) { closeMobileSheet(); return; }
    S.mobileSheet = kind;
    let body = '';
    if (kind === 'content') {
      const cards = [
        ['drafts', 'draft', '草稿箱', `${S.ws.drafts.length} 篇草稿`, '还没定稿的想法和片段'],
        ['copy', 'file', '文案灵感', `${S.ws.docs.length} 篇文案`, '写文案、存灵感，可关联发布数据'],
        ['analytics', 'chart', '数据分析', `${S.ws.analytics.length} 条发布`, '按平台和账号记录发布表现']
      ];
      body = `<div class="sheet-head"><h3>内容</h3><span class="sheet-sub">草稿、文案和发布数据</span><button class="sheet-close" data-mobile-sheet-close aria-label="关闭">${ic('x')}</button></div>
        <div class="sheet-hub-list">${cards.map(([view, icon, title, count, desc]) => `<button class="sheet-hub-card" data-nav="${view}">
          <span class="sheet-hub-ico">${ic(icon)}</span>
          <span class="sheet-hub-main"><b>${title}</b><em>${desc}</em></span>
          <span class="sheet-hub-count">${count}${ic('chevron-right')}</span>
        </button>`).join('')}</div>`;
    } else if (kind === 'more') {
      const sync = mobileSyncInfo();
      const items = [
        ['goals', 'target', '目标', '年度 / 季度 / 月度 / 周目标'],
        ['time', 'clock', '工时', '专注与本周记录'],
        ['breathe', 'wind', '喘口气', '一分钟微休息'],
        ['quotes', 'wallet', '客户报价', '报价与跟进状态'],
        ['assets', 'folder', '素材库', window.WB_STANDALONE ? '素材路径与网址' : '本地上传与预览'],
        ['archive', 'archive', '归档', '已归档项目'],
        ['zhixia', 'sparkles', '知夏', '工作台 AI 助手'],
        ['settings', 'settings', '设置', window.WB_STANDALONE ? '数据与 GitHub 同步' : '数据、AI 与同步']
      ].filter(([view]) => !(window.WB_STANDALONE && view === 'zhixia'));
      body = `<div class="sheet-head"><h3>更多</h3><span class="sheet-sub">工作室的其他入口</span><button class="sheet-close" data-mobile-sheet-close aria-label="关闭">${ic('x')}</button></div>
        <div class="sheet-more-grid">${items.map(([view, icon, title, desc]) => `<button class="sheet-more-item" data-nav="${view}">
          <span class="sheet-more-ico">${ic(icon, view === 'zhixia' ? 'ai-ic' : '')}</span>
          <span class="sheet-more-main"><b>${title}</b><em>${desc}</em></span>
        </button>`).join('')}</div>
        <button class="sheet-sync" data-nav="settings">
          <i class="${sync.dotCls}"></i>
          <span><b>${esc(sync.title)}</b><em>${esc(sync.sub)}</em></span>
          ${ic('chevron-right')}
        </button>`;
    } else {
      closeMobileSheet();
      return;
    }
    root.innerHTML = `<div class="mobile-sheet-mask"><div class="mobile-sheet" role="dialog" aria-modal="true" aria-label="${kind === 'content' ? '内容' : '更多'}">
      <div class="sheet-grab"></div>${body}
    </div></div>`;
  }
  function renderChrome() {
    const meta = VIEW_META[S.view] || VIEW_META.today;
    $('#tbTitle').textContent = meta.title;
    $('#tbDesc').textContent = typeof meta.desc === 'function' ? meta.desc() : meta.desc;
    $$('.nav-item[data-nav]').forEach((b) => b.classList.toggle('active', b.dataset.nav === S.view));
    const activeTab = mobileTabFor(S.view);
    $$('.tab[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === activeTab));
    const name = window.WB_STANDALONE ? 'WorkSpace' : (S.ws.meta.workspaceName || '一人工作室');
    $('#brandName').textContent = name;
    if ($('#mobileBrandName')) $('#mobileBrandName').textContent = name;
    document.title = `${name} · ${meta.title}`;
    document.body.classList.toggle('view-diary', S.view === 'diary');
    document.body.classList.toggle('view-breathe', S.view === 'breathe');
    refreshTimerUI();
  }
  function renderView() {
    if (!S.ws) return;
    const viewEl = $('#view');
    if (viewEl) viewEl.classList.remove('mobile-detail-view');
    if (S.view === 'diary') return renderDiary();
    if (S.view === 'breathe') return renderBreathe();
    if (S.view === 'today') return renderToday();
    if (S.view === 'calendar') return renderCalendar();
    if (S.view === 'goals') return renderGoals();
    if (S.view === 'projects') return renderProjects();
    if (S.view === 'drafts') return renderDrafts();
    if (S.view === 'copy') return renderCopy();
    if (S.view === 'analytics') return renderAnalytics();
    if (S.view === 'time') return renderTime();
    if (S.view === 'quotes') return renderQuotes();
    if (S.view === 'assets') return renderAssets();
    if (S.view === 'archive') return renderArchive();
    if (S.view === 'zhixia') return renderChat();
    if (S.view === 'settings') return renderSettings();
    renderToday();
  }
  function go(view, opts = {}) {
    if (opts.projectId !== undefined) S.selectedProjectId = opts.projectId;
    if (opts.docId !== undefined) S.selectedDocId = opts.docId;
    if (opts.draftId !== undefined) S.selectedDraftId = opts.draftId;
    if (opts.filter !== undefined) S.copyFilter = opts.filter;
    const nextView = VIEW_META[view] ? view : 'today';
    if (S.view === 'breathe' && nextView !== 'breathe') breatheLeave();
    if (nextView === 'breathe' && S.view !== 'breathe') S.breatheReturn = S.view || 'today';
    S.view = nextView;
    if (S.view === 'calendar') {
      const picked = typeof opts.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date : todayISO();
      S.calendarDate = picked;
      S.calendarMonth = picked.slice(0, 7);
    }
    if (S.view === 'diary') {
      const picked = typeof opts.date === 'string' && diaryIsDate(opts.date) ? opts.date : todayISO();
      S.diaryDate = picked;
      S.diaryMonth = picked.slice(0, 7);
      if (S.diaryMoodDraft && S.diaryMoodDraft.date !== picked) S.diaryMoodDraft = null;
    }
    if (S.view === 'drafts') S.mobileDraftDetail = opts.draftId !== undefined;
    if (S.view === 'copy') S.mobileCopyDetail = opts.docId !== undefined;
    if (S.view === 'projects') S.mobileProjectDetail = opts.projectId !== undefined;
    try { history.replaceState(null, '', '#/' + S.view); } catch (_) { /* ignore */ }
    closeMobileSheet();
    closeModal();
    renderView();
    const content = $('#content'); if (content) content.scrollTop = 0;
  }

  /* ===================== 日历 ===================== */
  function shiftCalendarMonth(delta) {
    const base = S.calendarMonth || todayISO().slice(0, 7);
    const [y, m] = base.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const ym = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    S.calendarMonth = ym;
    if (!S.calendarDate || !S.calendarDate.startsWith(ym)) {
      S.calendarDate = todayISO().startsWith(ym) ? todayISO() : `${ym}-01`;
    }
    renderCalendar();
  }
  function renderCalendar() {
    renderChrome();
    const today = todayISO();
    if (!S.calendarDate) S.calendarDate = today;
    if (!S.calendarMonth) S.calendarMonth = S.calendarDate.slice(0, 7);
    const [y, m] = S.calendarMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startDow = (first.getDay() + 6) % 7; // 周一作为每行开头
    const start = new Date(y, m - 1, 1 - startDow);
    const counts = new Map();
    (S.ws.schedules || []).forEach((s) => { if (s && s.date) counts.set(s.date, (counts.get(s.date) || 0) + 1); });
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const iso = todayISO(d);
      cells.push({ iso, day: d.getDate(), inMonth: d.getMonth() === m - 1, isToday: iso === today, selected: iso === S.calendarDate, count: counts.get(iso) || 0 });
    }
    const dowHeads = ['一', '二', '三', '四', '五', '六', '日'].map((w) => `<span class="cal-dow">${w}</span>`).join('');
    const cellsHtml = cells.map((c) => `<button class="cal-cell${c.inMonth ? '' : ' out'}${c.isToday ? ' today' : ''}${c.selected ? ' selected' : ''}" data-action="calendar-pick" data-date="${c.iso}" title="${c.count ? c.count + ' 项行程' : '填写这一天行程'}">
        <span class="cal-day">${c.day}</span>
        <span class="cal-cell-foot">${c.count ? `<span class="cal-dots">${'<i></i>'.repeat(Math.min(c.count, 3))}</span>` : ''}${c.isToday ? '<span class="cal-today-tag">今天</span>' : ''}</span>
      </button>`).join('');

    const selected = S.calendarDate;
    const selDate = parseDate(selected) || new Date();
    const isTodaySelected = selected === today;
    const list = schedulesOn(selected);
    const pendingN = list.filter((s) => !s.done).length;
    const scheduleRows = list.map((s) => `<div class="sch-row${s.done ? ' done' : ''}">
        <button class="todo-check" data-action="schedule-toggle" data-id="${esc(s.id)}" title="${s.done ? '标为未完成' : '完成'}">${ic('check')}</button>
        <span class="sch-time${s.time ? '' : ' allday'}">${esc(s.time || '全天')}</span>
        <span class="sch-title">${esc(s.title)}</span>
        <button class="sch-edit" data-action="edit-schedule" data-id="${esc(s.id)}" title="编辑行程">${ic('edit')}</button>
        <button class="sch-del" data-action="del-schedule" data-id="${esc(s.id)}" title="删除行程">${ic('x')}</button>
      </div>`).join('');

    $('#view').innerHTML = `<div class="page-head">
        <div><h2>日历</h2><p>按日期填写行程；今天要做什么，先记在这里</p></div>
      </div>
      <div class="calendar-layout">
        <div class="wb-card calendar-card">
          <div class="cal-head">
            <div><h3 id="calMonthTitle">${y} 年 ${m} 月</h3><span class="muted">点日期查看或填写当天行程</span></div>
            <div class="cal-nav">
              <button class="icon-btn-boxed" data-action="calendar-prev" title="上个月">${ic('chevron-left')}</button>
              <button class="btn-outline sm" data-action="calendar-today">回到今天</button>
              <button class="icon-btn-boxed" data-action="calendar-next" title="下个月">${ic('chevron-right')}</button>
            </div>
          </div>
          <div class="cal-grid">${dowHeads}${cellsHtml}</div>
        </div>
        <div class="wb-card schedule-card">
          <div class="sch-head">
            <div><h3>${isTodaySelected ? '今日行程' : '行程安排'}</h3><p id="calSelectedLabel">${esc(fullDateLabel(selDate))}${isTodaySelected ? ' · 今天' : ''}</p></div>
            ${list.length ? `<span class="sch-count">${pendingN} 项待完成 / 共 ${list.length} 项</span>` : ''}
          </div>
          <div class="sch-list">${scheduleRows || `<div class="empty sch-empty">${ic('calendar')}<b>这一天还没有行程</b><span>在下面写一条，时间可以不填</span></div>`}</div>
          <div class="sch-add">
            <input class="inp sm sch-time-inp" id="scheduleTime" type="time" aria-label="行程时间" title="时间（可不填）">
            <input class="inp sm sch-title-inp" id="scheduleTitle" placeholder="写一条行程，例如：14:00 剪第一版…" autocomplete="off">
            <button class="btn-primary sm" data-action="add-schedule">${ic('plus')}添加</button>
          </div>
          <div class="sch-hint">不填时间会显示为「全天」；有时间的行程按时间从早到晚排列</div>
        </div>
      </div>`;
  }
  function addSchedule() {
    const date = S.calendarDate || todayISO();
    const titleEl = $('#scheduleTitle');
    const timeEl = $('#scheduleTime');
    if (!titleEl) return;
    const title = titleEl.value.trim();
    if (!title) { toast('先写行程内容', 'err'); titleEl.focus(); return; }
    const time = timeEl && timeEl.value ? timeEl.value.slice(0, 5) : '';
    const now = nowIso();
    S.ws.schedules.push({ id: uid('sc'), date, time, title, done: false, createdAt: now, updatedAt: now });
    scheduleSave(true);
    renderCalendar();
    toast('行程已添加', 'ok');
    requestAnimationFrame(() => { const t = $('#scheduleTitle'); if (t) t.focus(); });
  }
  function toggleSchedule(id) {
    const s = (S.ws.schedules || []).find((x) => x.id === id); if (!s) return;
    s.done = !s.done;
    s.updatedAt = nowIso();
    scheduleSave();
    if (S.view === 'calendar') renderCalendar(); else renderView();
  }
  function deleteSchedule(id) {
    const s = (S.ws.schedules || []).find((x) => x.id === id); if (!s) return;
    confirmDialog({
      title: '删除行程', message: `确定删除「${esc(s.title)}」这条行程吗？`, okText: '删除',
      onOk() {
        S.ws.schedules = S.ws.schedules.filter((x) => x.id !== id);
        scheduleSave();
        renderCalendar();
        toast('行程已删除');
      }
    });
  }
  function openScheduleEditModal(id) {
    const s = (S.ws.schedules || []).find((x) => x.id === id); if (!s) return;
    openModal(`
      <div class="modal-head"><h3>编辑行程</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <form id="scheduleEditForm" class="set-stack">
        <div class="field"><label>行程内容</label><input class="inp" id="schEditTitle" value="${esc(s.title)}" placeholder="要做什么？" autocomplete="off"></div>
        <div class="form-grid">
          <div class="field"><label>日期</label><input class="inp" id="schEditDate" type="date" value="${esc(s.date)}"></div>
          <div class="field"><label>时间（可不填）</label><input class="inp" id="schEditTime" type="time" value="${esc(s.time || '')}"></div>
        </div>
        <label class="check-line"><input type="checkbox" id="schEditDone" ${s.done ? 'checked' : ''}><span>标记为已完成</span></label>
        <div class="modal-actions">
          <button type="button" class="btn-outline" data-close-modal>取消</button>
          <button type="submit" class="btn-primary">保存修改</button>
        </div>
      </form>`, {
      onMount(modal) {
        const titleEl = modal.querySelector('#schEditTitle');
        if (titleEl) { titleEl.focus(); titleEl.select(); }
        modal.querySelector('#scheduleEditForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = titleEl.value.trim();
          if (!title) { toast('行程内容不能为空', 'err'); titleEl.focus(); return; }
          const date = modal.querySelector('#schEditDate').value || s.date;
          s.title = title;
          s.date = date;
          s.time = modal.querySelector('#schEditTime').value || '';
          s.done = modal.querySelector('#schEditDone').checked;
          s.updatedAt = nowIso();
          S.calendarDate = date;
          S.calendarMonth = date.slice(0, 7);
          scheduleSave();
          closeModal();
          renderCalendar();
          toast('行程已修改', 'ok');
        });
      }
    });
  }

  /* ===================== 今日：我的目标条 ===================== */
  function homeGoalsHtml() {
    const level = GOAL_LEVEL_MAP[S.homeGoalLevel] ? S.homeGoalLevel : 'week';
    const meta = GOAL_LEVEL_MAP[level];
    const period = currentGoalPeriod(level);
    const info = goalPeriodInfo(level, period);
    const items = sortedGoals(goalsFor(level, period));
    const shown = items.slice(0, 3);
    const tabs = GOAL_LEVELS.map((l) => {
      const n = goalsFor(l.key, currentGoalPeriod(l.key)).length;
      return `<button class="home-goal-tab${l.key === level ? ' active' : ''}" data-action="home-goal-level" data-level="${l.key}">${l.short}<b>${n}</b></button>`;
    }).join('');
    const cards = shown.map((g, idx) => {
      const pct = goalProgressValue(g);
      const done = g.status === 'done';
      const kn = g.keyResults.length;
      const krMeta = kn ? `${goalKrDoneCount(g)}/${kn} 关键结果` : '手动进度';
      return `<button class="home-goal-card${idx === 0 && !done ? ' focus' : ''}${done ? ' done' : ''}" data-action="edit-goal" data-id="${esc(g.id)}" title="编辑目标：${esc(g.title)}">
        <div class="hgc-top">
          <span class="hgc-title"><i class="hgc-ico">${ic(done ? 'check' : 'flag')}</i><span>${esc(g.title)}</span></span>
          <span class="hgc-pct">${pct}%</span>
        </div>
        <div class="hgc-bar"><i style="width:${pct}%"></i></div>
        <div class="hgc-meta"><span class="hgc-kr">${krMeta}</span><span class="hgc-dot">·</span><span class="hgc-next">下一步：${esc(goalNextStep(g))}</span></div>
      </button>`;
    }).join('');
    const empty = `<div class="home-goals-empty">
        <span>${info.isCurrent ? '这一期' : ''}还没有${meta.label}${level === 'week' ? '' : '，先写下一个方向'}</span>
        <button class="btn-outline sm" data-action="new-goal" data-level="${level}">${ic('plus')}新建${meta.label}</button>
      </div>`;
    return `<section class="wb-card home-goals">
      <div class="home-goals-head">
        <div class="hg-title-wrap"><h3>我的目标</h3><div class="home-goal-tabs">${tabs}</div></div>
        <div class="hg-right"><span class="hg-period">${ic('calendar')}${esc(info.shortLabel)}</span><button class="link-btn" data-action="nav-goals" data-level="${level}">全部目标${ic('arrow')}</button></div>
      </div>
      ${shown.length ? `<div class="home-goal-grid">${cards}</div>${items.length > 3 ? `<button class="home-goals-more" data-action="nav-goals" data-level="${level}">还有 ${items.length - 3} 个${esc(meta.label)}，查看全部${ic('arrow')}</button>` : ''}` : empty}
    </section>`;
  }

  /* ===================== 今日 ===================== */
  /* ===================== 今日疑难 ===================== */
  function issueDayLabel(q) {
    const d = parseDate(q && q.date); if (!d) return '';
    const now = new Date();
    const diff = dayDiff(d, now);
    if (diff === 0) return '';
    if (diff === -1) return '昨天';
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  }
  function todayIssuesModel() {
    const all = Array.isArray(S.ws.issues) ? S.ws.issues : [];
    const today = todayISO();
    const oldOpen = all.filter((q) => !q.done && String(q.date || '') < today)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0));
    const todayOpen = all.filter((q) => !q.done && String(q.date || '') >= today)
      .sort((a, b) => (parseDate(b.createdAt) || 0) - (parseDate(a.createdAt) || 0));
    const doneToday = all.filter((q) => q.done && sameDay(parseDate(q.completedAt), new Date()))
      .sort((a, b) => (parseDate(b.completedAt) || 0) - (parseDate(a.completedAt) || 0));
    const list = [...oldOpen, ...todayOpen, ...doneToday];
    const hiddenCount = Math.max(0, list.length - 4);
    const shown = S.issuesExpanded ? list : list.slice(0, 4);
    const openCount = all.filter((q) => !q.done).length;
    return { list, shown, hiddenCount, openCount };
  }
  function todayIssuesHtml() {
    const model = todayIssuesModel();
    const rows = model.shown.map((q) => {
      if (S.issueEditId === q.id) {
        return `<div class="qi-row qi-editing" data-issue="${esc(q.id)}">
          <div class="qi-editbox">
            <div class="qi-edit-line"><span class="qi-edit-lbl">疑难</span><input class="qi-edit-inp" id="qiEditTitle" data-issue="${esc(q.id)}" value="${esc(q.title)}" placeholder="一句话写下卡点" autocomplete="off"></div>
            <div class="qi-edit-line"><span class="qi-edit-lbl">卡在哪</span><input class="qi-edit-inp" id="qiEditBlocker" data-issue="${esc(q.id)}" value="${esc(q.blocker || '')}" placeholder="具体卡在什么地方（可留空）" autocomplete="off"></div>
            <div class="qi-edit-line"><span class="qi-edit-lbl">下一步</span><input class="qi-edit-inp" id="qiEditNext" data-issue="${esc(q.id)}" value="${esc(q.nextStep || '')}" placeholder="接下来先试什么（可留空）" autocomplete="off"></div>
            <div class="qi-edit-foot"><span class="tip">后两项可留空，之后再补</span><button class="btn-outline sm" data-action="cancel-issue-edit">取消</button><button class="btn-primary sm" data-action="save-issue-edit" data-id="${esc(q.id)}">保存</button></div>
          </div>
        </div>`;
      }
      const dayLabel = q.done ? '' : issueDayLabel(q);
      const status = q.done ? 'done' : 'open';
      const statusLabel = q.done ? '已解决' : '待解决';
      let detailHtml = '';
      if (q.done) {
        if (q.convertedTaskId && findTask(q.convertedTaskId)) {
          detailHtml = `<div class="qi-detail"><span class="qi-k">已转成待办</span> ${esc(q.title)}</div>`;
        } else if (q.nextStep) {
          detailHtml = `<div class="qi-detail"><span class="qi-k">结论</span> ${esc(q.nextStep)}</div>`;
        } else if (q.blocker) {
          detailHtml = `<div class="qi-detail"><span class="qi-k">卡在哪</span> ${esc(q.blocker)}</div>`;
        }
      } else {
        const parts = [];
        if (q.blocker) parts.push(`<span class="qi-part"><span class="qi-k">卡在</span> ${esc(q.blocker)}</span>`);
        if (q.nextStep) parts.push(`<span class="qi-part"><span class="qi-k">下一步</span> ${esc(q.nextStep)}</span>`);
        detailHtml = parts.length
          ? `<div class="qi-detail">${parts.join('<span class="qi-dot">·</span>')}</div>`
          : `<div class="qi-detail qi-detail-empty">还没补「卡在哪 / 下一步」</div>`;
      }
      const convertedAlive = !!(q.convertedTaskId && findTask(q.convertedTaskId));
      const showConvert = !q.done && !convertedAlive;
      return `<div class="qi-row ${q.done ? 'done' : ''}" data-issue="${esc(q.id)}">
        <button class="qi-check" data-action="toggle-issue" data-id="${esc(q.id)}" title="${q.done ? '重新打开' : '标为已解决'}">${ic('check')}</button>
        <div class="qi-main">
          <div class="qi-title-row">
            <span class="qi-title" title="${esc(q.title)}">${esc(q.title)}</span>
            ${dayLabel ? `<span class="qi-day">${esc(dayLabel)}</span>` : ''}
            <span class="qi-status ${status}">${statusLabel}</span>
          </div>
          ${detailHtml}
        </div>
        <div class="qi-actions">
          ${showConvert ? `<button class="qi-convert" data-action="convert-issue" data-id="${esc(q.id)}" title="把标题带进今日待办">转待办</button>` : ''}
          <button class="qi-edit" data-action="edit-issue" data-id="${esc(q.id)}" title="编辑疑难">${ic('edit')}</button>
          <button class="qi-del" data-action="del-issue" data-id="${esc(q.id)}" title="删除">${ic('x')}</button>
        </div>
      </div>`;
    }).join('');
    const emptyHtml = model.list.length ? '' : `<div class="qi-empty">
        <span class="qi-empty-ic">${ic('flag')}</span>
        <b>今天还没有卡点</b>
        <span>卡住时先记一条，别让它在脑子里一直转</span>
      </div>`;
    const moreHtml = model.list.length > 4
      ? `<button class="qi-more ${S.issuesExpanded ? 'is-open' : ''}" data-action="toggle-issues-expand">${S.issuesExpanded ? '收起' : `展开其余 ${model.hiddenCount} 条`}${ic('chevron-right')}</button>`
      : '';
    return `<section class="wb-card qi-card today-issues-card" id="todayIssuesCard">
      <div class="card-head">
        <div class="qi-head-left"><h3>今日疑难</h3><span class="qi-count">${model.openCount ? `${model.openCount} 条待解决` : '0 条'}</span></div>
        <button class="link-btn" data-action="focus-issue-input" title="记一条今日疑难">${ic('plus')}记一条</button>
      </div>
      <div class="qi-desc">今天卡住的地方先记这里，解决一条勾一条</div>
      <div class="qi-addbar">
        <span class="plus">${ic('plus')}</span>
        <input class="qi-quick-input" id="qiQuickInput" placeholder="记下卡在哪，回车添加…" autocomplete="off">
        <kbd>Enter</kbd>
      </div>
      ${rows ? `<div class="qi-list">${rows}</div>` : ''}
      ${emptyHtml}
      ${moreHtml}
    </section>`;
  }

  function renderToday() {
    renderChrome();
    const ws = S.ws;
    const open = sortedOpenTasks();
    const doneToday = doneTodayTasks();
    const focus = getFocusTask();
    const fp = focus && focus.projectId ? findProject(focus.projectId) : null;
    const running = ws.time.running;
    const runningSec = running ? elapsedSeconds(running) : 0;
    const totalToday = open.length + doneToday.length;
    const pct = totalToday ? Math.round(doneToday.length / totalToday * 100) : 0;

    let heroTitle, heroMeta, heroActions;
    if (focus) {
      const ft = focus.title;
      heroTitle = /^(完成|把|给|写|改|剪|做|跟进|回复|整理)/.test(ft) ? `${greeting()}，先${ft}` : `${greeting()}，先做「${ft}」`;
      const parts = [];
      const di = dueInfo(focus.dueAt);
      if (focus.dueAt) parts.push(`截止 ${esc(di.text)}`);
      if (fp) parts.push(`项目 ${esc(fp.name)}`);
      const inv = investedSeconds(focus.id, fp ? fp.id : null);
      if (inv > 0) parts.push(`已投入 ${fmtHours(inv)}`);
      if (running) parts.push(`正在计时 ${fmtHM(runningSec)}`);
      if (!parts.length) parts.push('还没设置截止时间');
      heroMeta = parts.map((item) => `<span>${item}</span>`).join('<span class="sep">·</span>');
      heroActions = `
        <button class="btn-primary" data-action="toggle-timer">${ic(running ? 'pause' : 'play', 'ic-solid')}${running ? '暂停计时' : '开始专注'}</button>
        ${fp ? `<button class="btn-outline" data-action="open-project" data-id="${esc(fp.id)}">打开项目</button>` : `<button class="btn-outline" data-action="new-project">新建项目</button>`}
        <button class="link-btn" data-action="open-copy-new">写文案${ic('arrow')}</button>`;
    } else {
      heroTitle = `${greeting()}，今天先写下一件最重要的事`;
      heroMeta = window.WB_STANDALONE
        ? `<span>数据自动同步到 GitHub 私有仓库</span><span class="sep">·</span><span>右上角云图标查看同步状态</span>`
        : `<span>工作台数据只保存在本机</span><span class="sep">·</span><span>「设置」里可以导出备份</span>`;
      heroActions = `
        <button class="btn-primary" data-action="toggle-add-task">${ic('plus')}添加待办</button>
        <button class="btn-outline" data-action="new-project">新建项目</button>
        <button class="link-btn" data-action="open-copy-new">写文案${ic('arrow')}</button>`;
    }

    const listTasks = [...open, ...doneToday];
    const todoRows = listTasks.map((t) => {
      const p = t.projectId ? findProject(t.projectId) : null;
      const di = dueInfo(t.dueAt);
      const meta = [];
      if (p) meta.push(esc(p.name));
      if (t.dueAt) meta.push(`<em class="${di.cls === 'overdue' ? 'overdue' : ''}">${esc(di.text)}</em>`);
      const srcTag = t.sourceIssueId ? `<span class="todo-source-tag">来自今日疑难</span>` : '';
      const metaLine = (!t.done || meta.length || srcTag) ? `<div class="todo-meta-line">
          ${!t.done ? `<button class="todo-priority${t.priority ? ' active' : ''}" data-action="toggle-task-priority" data-id="${esc(t.id)}" title="${t.priority ? '取消优先' : '设为优先并置顶'}">${ic('flag')}<span>优先</span></button>` : ''}
          ${meta.length ? `<span class="todo-meta">${meta.join(' · ')}</span>` : ''}
          ${srcTag}
        </div>` : '';
      const rowCls = `todo-row ${t.done ? 'done' : ''} ${focus && t.id === focus.id ? 'focus' : ''}${t.priority && !t.done ? ' is-priority' : ''}`;
      const stats = branchStats(t);
      const openBranch = S.openBranches.has(t.id);
      if (!stats.total && !openBranch) {
        return `<div class="${rowCls} has-subadd">
          <button class="todo-check" data-action="toggle-task" data-id="${esc(t.id)}" title="${t.done ? '标为未完成' : '完成'}">${ic('check')}</button>
          <div class="todo-main">
            <button class="todo-titlebtn" data-action="focus-task" data-id="${esc(t.id)}" title="设为当前要务">${esc(t.title)}</button>
            ${metaLine}
          </div>
          <button class="todo-branch-add" data-action="focus-add-subtask" data-id="${esc(t.id)}" title="拆成子任务">${ic('plus')}</button>
          <button class="todo-edit" data-action="edit-task" data-id="${esc(t.id)}" title="编辑待办内容、项目、日期">${ic('edit')}</button>
          <button class="todo-del" data-action="del-task" data-id="${esc(t.id)}" title="删除">${ic('x')}</button>
        </div>`;
      }
      const kidRows = stats.kids.map((k) => `<div class="branch-kid ${k.done ? 'done' : ''}">
          <button class="todo-check" data-action="toggle-task" data-id="${esc(k.id)}" title="${k.done ? '标为未完成' : '完成'}">${ic('check')}</button>
          <span class="branch-kid-title">${esc(k.title)}</span>
          <button class="branch-kid-edit" data-action="edit-task" data-id="${esc(k.id)}" title="编辑子任务">${ic('edit')}</button>
          <button class="branch-kid-del" data-action="del-task" data-id="${esc(k.id)}" title="删除子任务">${ic('x')}</button>
        </div>`).join('');
      return `<div class="branch-block ${openBranch ? 'is-open' : ''}">
        <div class="${rowCls} branch-parent">
          <button class="todo-check" data-action="toggle-task" data-id="${esc(t.id)}" title="${t.done ? '取消整条分支' : '完成整条分支'}">${ic('check')}</button>
          <button class="branch-toggle" data-action="toggle-branch" data-id="${esc(t.id)}" title="${openBranch ? '收起子任务' : '展开子任务'}">${ic('chevron-right')}</button>
          <div class="todo-main">
            <button class="todo-titlebtn" data-action="focus-task" data-id="${esc(t.id)}" title="设为当前要务">${esc(t.title)}</button>
            ${metaLine}
          </div>
          <span class="branch-progress ${stats.allDone ? 'done' : ''}" title="已完成 ${stats.done}/${stats.total} 个子任务"${stats.total ? '' : ' style="display:none"'}><span class="bp-bar"><i style="width:${stats.pct}%"></i></span>${stats.done}/${stats.total}</span>
          <button class="branch-add" data-action="focus-add-subtask" data-id="${esc(t.id)}" title="添加子任务">${ic('plus')}</button>
          <button class="todo-edit" data-action="edit-task" data-id="${esc(t.id)}" title="编辑待办内容、项目、日期">${ic('edit')}</button>
          <button class="todo-del" data-action="del-task" data-id="${esc(t.id)}" title="删除待办（会连同子任务）">${ic('x')}</button>
        </div>
        ${openBranch ? `<div class="branch-children">
          ${kidRows}
          <div class="branch-addrow">
            <span class="plus">${ic('plus')}</span>
            <input class="branch-add-input" id="addChildInput-${esc(t.id)}" data-parent="${esc(t.id)}" placeholder="添加子任务，回车保存" autocomplete="off">
            <kbd class="enter">Enter</kbd>
          </div>
        </div>` : ''}
      </div>`;
    }).join('');

    const today = todayISO();
    const todaySchedules = schedulesOn(today);
    const nextSchedId = (todaySchedules.find((s) => !s.done) || {}).id;
    const todaySchedRows = todaySchedules.map((s) => `<button class="today-sched-row${s.done ? ' done' : ''}${s.id === nextSchedId ? ' next' : ''}" data-action="schedule-toggle" data-id="${esc(s.id)}" title="${s.done ? '标为未完成' : '标为完成'}">
        <span class="today-sched-time">${esc(s.time || '全天')}</span>
        <span class="today-sched-rail"><i></i></span>
        <span class="today-sched-title">${esc(s.title)}</span>
        ${s.done ? `<span class="today-sched-check">${ic('check')}</span>` : (s.id === nextSchedId ? `<span class="today-sched-tag">下一项</span>` : '')}
      </button>`).join('');
    const todayScheduleCard = `<section class="wb-card today-schedule mobile-only">
        <div class="card-head">
          <div class="card-title-group"><h3>今日行程</h3><span class="today-sched-count">${todaySchedules.length ? todaySchedules.length + ' 项' : ''}</span></div>
          <button class="link-btn" data-action="go-calendar-today">日历${ic('chevron-right')}</button>
        </div>
        ${todaySchedRows ? `<div class="today-sched-list">${todaySchedRows}</div>` : `<div class="today-sched-empty"><span>今天还没有行程</span><button class="link-btn" data-action="go-calendar-today">去日历添加${ic('chevron-right')}</button></div>`}
      </section>`;

    const addBar = `<div class="todo-addbar todo-addbar-always">
        <input class="inp sm" id="addTaskTitle" placeholder="要做什么？回车添加" autocomplete="off">
        <select class="sel sm" id="addTaskProject"><option value="">无项目</option>${activeProjects().map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select>
        <input class="inp sm" id="addTaskDue" type="date" value="${todayISO()}">
        <button class="btn-primary sm" data-action="add-task">添加</button>
      </div>`;

    const todoEmpty = listTasks.length === 0
      ? `<div class="empty">${ic('today')}<b>今天还没有待办</b><span>写下最重要的一件，其他卡片会跟着它转</span><button class="btn-outline sm" data-action="toggle-add-task">${ic('plus')}添加待办</button></div>`
      : '';

    const projList = activeProjects().slice(0, 3);
    const projRows = projList.map((p) => {
      const next = [p.stage, p.nextStep].filter(Boolean).join(' · ') || '还没写下一步';
      const prog = clamp(Number(p.progress) || 0, 0, 100);
      return `<button class="proj-row" data-action="open-project" data-id="${esc(p.id)}">
        <div class="proj-top"><span class="proj-name">${p.priority ? `<span class="prio-ico" title="优先项目">${ic('flag')}</span>` : ''}${esc(p.name)}</span><span class="proj-next">${esc(next)}</span><span class="proj-pct">${prog}%</span></div>
        <div class="proj-bar"><i style="width:${prog}%"></i></div>
      </button>`;
    }).join('');

    const recentDocs = sortedDocs().slice(0, 3);
    const docRows = recentDocs.map((d) => `<button class="doc-row" data-action="open-doc" data-id="${esc(d.id)}">
        <span class="doc-icon ${d.kind === '灵感' ? 'violet' : ''}">${ic(d.kind === '灵感' ? 'sparkles' : 'file')}</span>
        <div class="doc-main">
          <div class="doc-title">${esc(d.title || '未命名')}</div>
          <div class="doc-excerpt">${esc(excerpt(d.content, 46))}</div>
        </div>
        <span class="doc-time">${esc(fmtDocTime(d.updatedAt))}</span>
      </button>`).join('');

    const waiting = activeProjects().filter((p) => p.waitingFor && p.waitingFor.trim()).slice(0, 3);
    const waitRows = waiting.map((p) => {
      const n = daysWaiting(p.waitingSince);
      return `<div class="wait-row">
        <div class="wait-main"><span class="wait-name">${esc(p.name)}</span><span class="wait-desc">· ${esc(p.waitingFor)}</span></div>
        <span class="wait-days">${n == null ? '—' : n + ' 天'}</span>
      </div>`;
    }).join('');

    const wk = weekInfo();
    const timerTopic = running ? running.title : (focus ? focus.title : '给今天最重要的一件事计时');

    $('#view').innerHTML = `
      <section class="wb-card hero">
        <div>
          <div class="hero-date">${fullDateLabel()}</div>
          <h1>${esc(heroTitle)}</h1>
          <div class="hero-meta">${heroMeta}</div>
        </div>
        <div class="hero-actions">${heroActions}</div>
      </section>

      ${homeGoalsHtml()}

      <section class="row row1">
        <div class="wb-card todo-card today-todo-card">
          <div class="card-head">
            <h3>今日待办</h3>
          </div>
          <div class="todo-sub">
            <span>已完成 ${doneToday.length} / ${totalToday} · 今天还剩 ${open.length} 件</span>
            <div class="mini-progress"><i style="width:${pct}%"></i></div>
          </div>
          ${todoEmpty}
          ${todoRows ? `<div class="todo-list">${todoRows}</div>` : ''}
          ${addBar}
          <div class="zhixia-room" id="zhixiaRoom" aria-hidden="true"></div>
        </div>

        ${todayScheduleCard}

        <div class="right-col">
          <div class="wb-card timer-card today-timer-card">
            <div class="card-head">
              <h3>专注计时</h3>
              <span class="run-state"><i class="dot ${running ? 'green' : ''}"></i>${running ? '进行中' : '空闲'}</span>
            </div>
            <div class="timer-topic">${esc(timerTopic)}</div>
            <div class="timer-digits" id="bigTimer">${fmtClock(runningSec)}</div>
            <div class="timer-btns">
              ${running
                ? `<button class="btn-primary sm" data-action="stop-timer">${ic('pause', 'ic-solid')}暂停</button>
                   <button class="icon-btn-boxed" data-action="go-time" title="查看工时">${ic('clock')}</button>
                   <button class="btn-outline sm" data-action="stop-timer">结束并记录</button>`
                : `<button class="btn-primary sm" data-action="start-timer">${ic('play', 'ic-solid')}开始专注</button>
                   <button class="btn-outline sm" data-action="go-time">工时记录</button>`}
            </div>
          </div>

          <div class="wb-card project-card today-project-card">
            <div class="card-head">
              <h3>项目进度</h3>
              <button class="link-btn" data-action="nav-projects">全部${ic('arrow')}</button>
            </div>
            ${projRows ? `<div class="proj-list">${projRows}</div>` : `<div class="empty" style="min-height:96px"><b>还没有进行中的项目</b><button class="btn-outline sm" data-action="new-project">${ic('plus')}新建项目</button></div>`}
          </div>

          ${todayIssuesHtml()}
        </div>
      </section>

      <section class="row row2">
        <div class="wb-card copy-card">
          <div class="card-head">
            <h3>文案与灵感</h3>
            <button class="link-btn" data-action="nav-copy">打开文案${ic('arrow')}</button>
          </div>
          <div class="quick-row">
            <input class="quick-input" id="quickInput" placeholder="记一句灵感，或贴一段文案…（回车保存）" autocomplete="off">
            <button class="ai-btn" data-action="quick-polish">${ic('sparkles')}AI 美化</button>
          </div>
          ${docRows ? `<div class="doc-rows">${docRows}</div>` : `<div class="empty" style="min-height:150px"><b>还没有文案或灵感</b><span>在上面写一句，回车或点 AI 美化</span></div>`}
        </div>

        <div class="right-col">
          <div class="wb-card wait-card">
            <div class="card-head">
              <h3>等待外部</h3>
              <span class="muted" style="font-size:12px">${waiting.length ? waiting.length + ' 个' : ''}</span>
            </div>
            ${waitRows ? `<div class="wait-list">${waitRows}</div>` : `<div class="empty" style="min-height:108px"><span>没有在等外部的事</span></div>`}
          </div>

          <div class="wb-card week-card">
            <div class="week-head">
              <h3>本周专注</h3>
              <span class="week-total">${fmtHours(wk.total)}</span>
            </div>
            <div class="week-chart">${weekBarsHtml(wk, false)}</div>
          </div>
        </div>
      </section>`;
    refreshTimerUI();
    if (window.ZhixiaRoom) window.ZhixiaRoom.mount(document.getElementById('zhixiaRoom'));
  }

  /* ===================== 目标 ===================== */
  function goalDueShort(g) {
    const end = goalPeriodInfo(g.level, g.period).end;
    const diff = dayDiff(end, new Date());
    if (diff < 0) return '已截止';
    if (diff === 0) return '今天';
    if (diff <= 6) return weekdayName(end);
    return `${diff} 天后`;
  }
  function goalKrRowsHtml(g) {
    return g.keyResults.map((k) => {
      const done = goalKrDone(k);
      const target = Math.max(1, Number(k.target) || 1);
      const cur = Math.min(target, Math.max(0, Number(k.current) || 0));
      return `<div class="goal-kr${done ? ' done' : ''}">
        <button class="goal-kr-check" data-action="goal-kr-toggle" data-goal="${esc(g.id)}" data-kr="${esc(k.id)}" title="${done ? '标为未完成' : '标为完成'}">${ic('check')}</button>
        <span class="goal-kr-title">${esc(k.title)}</span>
        ${target > 1
          ? `<span class="kr-stepper"><button data-action="goal-kr-dec" data-goal="${esc(g.id)}" data-kr="${esc(k.id)}" title="减 1">−</button><b>${cur}/${target}</b><button data-action="goal-kr-inc" data-goal="${esc(g.id)}" data-kr="${esc(k.id)}" title="加 1">+</button></span>`
          : `<span class="kr-ratio${done ? ' done' : ''}">${cur}/${target}</span>`}
      </div>`;
    }).join('');
  }
  function goalCardHtml(g, idx) {
    const pct = goalProgressValue(g);
    const done = g.status === 'done';
    const lvl = GOAL_LEVEL_MAP[g.level] || GOAL_LEVEL_MAP.month;
    const due = goalDueInfo(g);
    const proj = g.projectId ? findProject(g.projectId) : null;
    const kn = g.keyResults.length;
    const allKrDone = kn > 0 && goalKrDoneCount(g) === kn;
    return `<article class="wb-card goal-card${idx === 0 && !done ? ' focus' : ''}${done ? ' done' : ''}" data-goal-card="${esc(g.id)}">
      <div class="goal-card-head">
        <div class="goal-card-main">
          <div class="goal-badges">${idx === 0 && !done ? '<span class="goal-badge star">当前重点</span>' : ''}<span class="goal-badge status${done ? ' done' : ''}">${done ? '已完成' : '进行中'}</span><span class="goal-badge lvl lvl-${g.level}">${lvl.label}</span></div>
          <h3 class="goal-card-title">${esc(g.title)}</h3>
          ${g.note ? `<p class="goal-card-note">${esc(g.note)}</p>` : ''}
        </div>
        <div class="goal-card-right">
          <div class="goal-card-right-top"><span class="goal-pct">${pct}%</span><button class="goal-edit-btn" data-action="edit-goal" data-id="${esc(g.id)}" title="编辑目标">${ic('edit')}</button></div>
          <div class="goal-kr-meta">${kn ? `${goalKrDoneCount(g)}/${kn} 关键结果` : '手动进度'}</div>
        </div>
      </div>
      <div class="goal-progress-row">
        <div class="goal-bar"><i style="width:${pct}%"></i></div>
        <div class="goal-progress-meta"><span class="${due.overdue ? 'overdue' : ''}">${esc(due.long)}</span><span class="goal-meta-dot">·</span>${proj ? `<button class="goal-proj-link" data-action="open-project" data-id="${esc(proj.id)}">${ic('folder')}${esc(proj.name)}</button>` : '<span>未关联项目</span>'}</div>
      </div>
      ${kn ? `<div class="goal-kr-list">${goalKrRowsHtml(g)}</div>` : `<div class="goal-manual-row"><span class="goal-manual-label">拖动调整进度</span><input type="range" min="0" max="100" step="5" value="${pct}" data-goal-range="${esc(g.id)}" aria-label="目标进度"><span class="goal-manual-tip">添加关键结果后会自动计算进度</span></div>`}
      <div class="goal-card-foot">
        <span class="goal-next-step">${ic('flag')}下一步：${esc(allKrDone ? '已完成，可以复盘总结' : goalNextStep(g))}</span>
        <button class="btn-sm-ghost goal-del-btn" data-action="del-goal" data-id="${esc(g.id)}">${ic('trash')}删除</button>
      </div>
    </article>`;
  }
  function quickGoalHtml() {
    const defLevel = GOAL_LEVEL_MAP[S.goalLevel] ? S.goalLevel : 'week';
    const opts = GOAL_LEVELS.map((l) => {
      const per = l.key === defLevel ? viewGoalPeriod(l.key) : currentGoalPeriod(l.key);
      return `<option value="${l.key}"${l.key === defLevel ? ' selected' : ''}>${l.label} · ${esc(goalPeriodInfo(l.key, per).shortLabel)}</option>`;
    }).join('');
    const projs = [...S.ws.projects].filter((p) => !p.archived)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'zh'))
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name || '未命名项目')}</option>`).join('');
    return `<div class="goal-quick">
      <input class="inp" id="quickGoalTitle" placeholder="想达成什么？例如：本周发布 3 条作品" autocomplete="off">
      <div class="goal-quick-row">
        <select class="sel" id="quickGoalLevel" aria-label="目标层级">${opts}</select>
        <select class="sel" id="quickGoalProject" aria-label="关联项目"><option value="">不关联项目</option>${projs}</select>
      </div>
      <button class="btn-primary goal-quick-btn" data-action="quick-add-goal">${ic('plus')}添加目标</button>
      <div class="goal-quick-hint" id="goalQuickHint">${ic('flag')}目标分年度 / 季度 / 月度 / 周 · 按关键结果自动算进度</div>
    </div>`;
  }
  function renderGoals() {
    renderChrome();
    const level = GOAL_LEVEL_MAP[S.goalLevel] ? S.goalLevel : 'week';
    S.goalLevel = level;
    const period = viewGoalPeriod(level);
    const info = goalPeriodInfo(level, period);
    const summary = goalSummary(level, period);
    const levelMeta = GOAL_LEVEL_MAP[level];
    const tabs = GOAL_LEVELS.map((l) => {
      const per = l.key === level ? period : currentGoalPeriod(l.key);
      const sum = goalSummary(l.key, per);
      const pi = goalPeriodInfo(l.key, per);
      return `<button class="goal-tab${l.key === level ? ' active' : ''}" data-action="goal-level" data-level="${l.key}">
        <div class="goal-tab-top"><b>${l.label}</b><span class="goal-tab-count">${sum.count} 个</span></div>
        <div class="goal-tab-sub">${sum.count ? `${sum.active} 个进行中 · 平均 ${sum.avg}%` : '还没有目标'}</div>
        <div class="goal-tab-period">${ic('calendar')}${esc(pi.label)}</div>
      </button>`;
    }).join('');
    const goals = sortedGoals(summary.items);
    const cards = goals.map((g, i) => goalCardHtml(g, i)).join('');
    const empty = `<div class="wb-card goal-empty">${ic('target')}<b>这一期还没有${levelMeta.label}</b><span>先定一个方向，再拆成两三条能勾掉的关键结果</span><button class="btn-primary sm" data-action="new-goal" data-level="${level}">${ic('plus')}新建${levelMeta.label}</button></div>`;
    const dueList = activeGoalsByDeadline();
    const nearest = dueList.length ? dueList[0] : null;
    let nearestHtml = '暂无进行中的目标';
    if (nearest) {
      const di = goalDueInfo(nearest);
      nearestHtml = `最近截止 ${goalPeriodInfo(nearest.level, nearest.period).endISO} · ${di.overdue ? `已逾期 ${-di.diff} 天` : `还剩 ${di.diff} 天`}`;
    }
    const wf = weekFocusItems(4);
    const wkRows = wf.map(({ goal: g, kr }) => {
      const lvl = GOAL_LEVEL_MAP[g.level] || GOAL_LEVEL_MAP.month;
      const end = goalPeriodInfo(g.level, g.period).end;
      const overdue = dayDiff(end, new Date()) < 0;
      return `<div class="gw-row">
        <button class="goal-kr-check" data-action="goal-kr-toggle" data-goal="${esc(g.id)}" data-kr="${esc(kr.id)}" title="标为完成（自动算进目标进度）">${ic('check')}</button>
        <div class="gw-main"><button class="gw-title" data-action="edit-goal" data-id="${esc(g.id)}">${esc(kr.title)}</button><span class="gw-sub">${lvl.label} · ${esc(g.title)}</span></div>
        <span class="gw-due${overdue ? ' overdue' : ''}">${esc(goalDueShort(g))}</span>
      </div>`;
    }).join('');
    const dueGoals = dueList.slice(0, 4);
    const drRows = dueGoals.map((g) => {
      const pi = goalPeriodInfo(g.level, g.period);
      const lvl = GOAL_LEVEL_MAP[g.level] || GOAL_LEVEL_MAP.month;
      const diff = dayDiff(pi.end, new Date());
      const big = diff < 0 ? `${-diff} 天` : diff === 0 ? '今天' : `${diff} 天`;
      const small = diff < 0 ? '已逾期' : diff === 0 ? '截止' : '还剩';
      return `<button class="gd-row" data-action="edit-goal" data-id="${esc(g.id)}">
        <i class="gd-dot" style="background:${lvl.color}"></i>
        <div class="gd-main"><b>${esc(g.title)}</b><span>${lvl.label} · ${pi.end.getMonth() + 1} 月 ${pi.end.getDate()} 日</span></div>
        <div class="gd-days${diff < 0 ? ' overdue' : ''}"><b>${big}</b><span>${small}</span></div>
      </button>`;
    }).join('');
    $('#view').innerHTML = `<div class="page-head">
        <div><h2>目标</h2><p>年度定方向，季度拆阶段，月度排重点，周目标落到下一步。</p></div>
        <div class="actions"><button class="btn-primary" data-action="new-goal" data-level="${level}">${ic('plus')}新建目标</button></div>
      </div>
      <div class="wb-card goal-tabs">${tabs}</div>
      <div class="goal-period-row">
        <div class="goal-period-nav">
          <button class="icon-btn-boxed" data-action="goal-period-prev" title="上一期">${ic('chevron-left')}</button>
          <div class="goal-period-label"><b>${esc(info.heading)}</b><span>${summary.krTotal ? `关键结果 ${summary.krDone}/${summary.krTotal} · ` : ''}平均完成 ${summary.avg}%</span></div>
          <button class="icon-btn-boxed" data-action="goal-period-next" title="下一期">${ic('chevron-right')}</button>
          ${info.isCurrent ? '' : `<button class="btn-sm-ghost goal-back-current" data-action="goal-period-today">回到本期</button>`}
        </div>
        <div class="goal-period-meta">${nearestHtml}</div>
      </div>
      <div class="goals-layout">
        <div class="goal-list">${cards || empty}</div>
        <aside class="goal-side">
          <section class="wb-card goal-side-card goal-week-card">
            <div class="goal-side-head"><h3>本周要推进</h3><span class="muted">${wf.length ? wf.length + ' 项' : ''}</span></div>
            ${wkRows ? `<div class="gw-list">${wkRows}</div>` : `<div class="goal-side-empty">本周还没有可推进的关键结果${S.ws.goals.some((g) => goalOverlapsCurrentWeek(g) && g.status !== 'done') ? '，点目标旁的编辑加一条' : ''}。</div>`}
            <div class="gw-foot"><span>勾选后自动算进对应目标进度</span><button class="link-btn" data-action="nav-goals" data-level="week">管理周目标${ic('arrow')}</button></div>
          </section>
          <section class="wb-card goal-side-card">
            <div class="goal-side-head"><h3>新建目标</h3><span class="muted">先定周期，再慢慢拆</span></div>
            ${quickGoalHtml()}
          </section>
          <section class="wb-card goal-side-card">
            <div class="goal-side-head"><h3>截止提醒</h3><span class="muted">按最近截止排序</span></div>
            ${drRows ? `<div class="gd-list">${drRows}</div>` : `<div class="goal-side-empty">所有目标都完成了，暂时没有截止提醒。</div>`}
          </section>
        </aside>
      </div>`;
  }

  function goalFormPeriodOptions(level, selected) {
    return goalPeriodOptions(level, selected).map((o) => `<option value="${esc(o.key)}"${o.key === selected ? ' selected' : ''}>${esc(o.info.label)}${o.info.isCurrent ? '（本期）' : ''}</option>`).join('');
  }
  function openGoalModal(goalId, opts = {}) {
    const existing = goalId ? findGoal(goalId) : null;
    const initLevel = existing ? existing.level : (GOAL_LEVEL_MAP[opts.level] ? opts.level : (GOAL_LEVEL_MAP[S.goalLevel] ? S.goalLevel : 'week'));
    const initPeriod = existing ? existing.period : (opts.period || (initLevel === S.goalLevel ? viewGoalPeriod(initLevel) : currentGoalPeriod(initLevel)));
    let krs = existing ? existing.keyResults.map((k) => Object.assign({}, k)) : [];
    const projOpts = [...S.ws.projects].sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || String(a.name || '').localeCompare(String(b.name || ''), 'zh'))
      .map((p) => `<option value="${esc(p.id)}"${existing && existing.projectId === p.id ? ' selected' : ''}>${esc(p.name || '未命名项目')}${p.archived ? '（已归档）' : ''}</option>`).join('');
    const initProgress = existing && !existing.keyResults.length ? goalProgressValue(existing) : 0;
    openModal(`
      <div class="modal-head"><h3>${existing ? '编辑目标' : '新建目标'}</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <form id="goalForm" class="set-stack goal-form">
        <div class="field"><label>目标内容</label><input class="inp" id="goalTitle" value="${esc(existing ? existing.title : '')}" placeholder="想达成什么？例如：抖音技术展示号跑通并稳定获客" autocomplete="off"></div>
        <div class="form-grid">
          <div class="field"><label>目标层级</label><select class="sel" id="goalLevel">${GOAL_LEVELS.map((l) => `<option value="${l.key}"${l.key === initLevel ? ' selected' : ''}>${l.label}</option>`).join('')}</select></div>
          <div class="field"><label>所属周期</label><select class="sel" id="goalPeriod">${goalFormPeriodOptions(initLevel, initPeriod)}</select></div>
        </div>
        <div class="form-grid">
          <div class="field"><label>关联项目（可不选）</label><select class="sel" id="goalProject"><option value="">不关联项目</option>${projOpts}</select></div>
          <div class="field" id="goalProgressField"${krs.length ? ' style="display:none"' : ''}><label>当前进度 <b id="goalProgressShow">${initProgress}%</b></label><input type="range" id="goalProgress" min="0" max="100" step="5" value="${initProgress}"></div>
        </div>
        <div class="field"><label>备注 / 衡量标准（可不填）</label><textarea class="textarea" id="goalNote" rows="2" placeholder="为什么定这个目标，或者做到什么程度算完成">${esc(existing ? existing.note : '')}</textarea></div>
        <div class="field goal-kr-edit-field">
          <div class="goal-kr-edit-head"><label>关键结果 <span id="goalKrCount">${krs.length}</span></label><button type="button" class="btn-sm-ghost" id="addGoalKr">${ic('plus')}添加关键结果</button></div>
          <div id="goalKrRows" class="goal-kr-edit-rows"></div>
          <div id="goalKrEmpty" class="goal-kr-edit-empty"${krs.length ? ' style="display:none"' : ''}>不拆关键结果时，可以直接拖动上面的进度；拆了关键结果后，进度和完成状态会按右侧「当前 / 目标」自动计算（目标填 1 就是完成 / 未完成）。</div>
        </div>
        <div class="modal-actions"><button type="button" class="btn-outline" data-close-modal>取消</button><button type="submit" class="btn-primary">${existing ? '保存修改' : '创建目标'}</button></div>
      </form>`, {
      wide: true, cls: 'goal-modal',
      onMount(modal) {
        const levelEl = modal.querySelector('#goalLevel');
        const periodEl = modal.querySelector('#goalPeriod');
        const progressEl = modal.querySelector('#goalProgress');
        const progressShow = modal.querySelector('#goalProgressShow');
        const progressField = modal.querySelector('#goalProgressField');
        const krRows = modal.querySelector('#goalKrRows');
        const krEmpty = modal.querySelector('#goalKrEmpty');
        const krCount = modal.querySelector('#goalKrCount');
        const renderKrs = () => {
          krRows.innerHTML = krs.map((k, i) => `<div class="goal-kr-edit-row" data-index="${i}">
            <input class="inp kr-title-inp" data-kr-field="title" value="${esc(k.title || '')}" placeholder="关键结果，例如：发布 3 条技术展示作品" autocomplete="off">
            <div class="kr-num" title="当前值 / 目标值"><input class="inp" type="number" min="0" step="1" data-kr-field="current" value="${Number(k.current) || 0}" aria-label="当前值"><span>/</span><input class="inp" type="number" min="1" step="1" data-kr-field="target" value="${Math.max(1, Number(k.target) || 1)}" aria-label="目标值"></div>
            <button type="button" class="goal-kr-remove" data-kr-remove="${i}" title="删除这条关键结果">${ic('x')}</button>
          </div>`).join('');
          krCount.textContent = String(krs.length);
          const has = krs.length > 0;
          progressField.style.display = has ? 'none' : '';
          krEmpty.style.display = has ? 'none' : '';
        };
        renderKrs();
        krRows.addEventListener('input', (e) => {
          const row = e.target.closest('.goal-kr-edit-row'); if (!row) return;
          const i = Number(row.dataset.index);
          const field = e.target.dataset.krField;
          if (!krs[i] || !field) return;
          if (field === 'title') krs[i].title = e.target.value;
          else krs[i][field] = Math.max(field === 'target' ? 1 : 0, Math.round(Number(e.target.value) || (field === 'target' ? 1 : 0)));
        });
        krRows.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-kr-remove]'); if (!btn) return;
          const i = Number(btn.dataset.krRemove);
          if (!Number.isFinite(i)) return;
          krs.splice(i, 1);
          renderKrs();
        });
        modal.querySelector('#addGoalKr').addEventListener('click', () => {
          krs.push({ id: uid('kr'), title: '', target: 1, current: 0, createdAt: nowIso(), updatedAt: nowIso() });
          renderKrs();
          const inputs = krRows.querySelectorAll('.kr-title-inp');
          if (inputs.length) inputs[inputs.length - 1].focus();
        });
        levelEl.addEventListener('change', () => {
          const lv = levelEl.value;
          const per = lv === S.goalLevel ? viewGoalPeriod(lv) : currentGoalPeriod(lv);
          periodEl.innerHTML = goalFormPeriodOptions(lv, per);
        });
        progressEl.addEventListener('input', () => { progressShow.textContent = clamp(Number(progressEl.value) || 0, 0, 100) + '%'; });
        modal.querySelector('#goalTitle').focus();
        modal.querySelector('#goalForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = modal.querySelector('#goalTitle').value.trim();
          if (!title) { toast('先写目标内容', 'err'); modal.querySelector('#goalTitle').focus(); return; }
          const cleanKrs = krs.map((k) => {
            const target = Math.max(1, Math.round(Number(k.target) || 1));
            const current = Math.min(target, Math.max(0, Math.round(Number(k.current) || 0)));
            return { id: k.id || uid('kr'), title: String(k.title || '').trim(), target, current, createdAt: k.createdAt || nowIso(), updatedAt: nowIso() };
          }).filter((k) => k.title);
          const t = nowIso();
          const g = existing || { id: uid('gl'), createdAt: t, updatedAt: t, completedAt: '' };
          g.title = title;
          g.level = levelEl.value;
          g.period = periodEl.value;
          g.projectId = modal.querySelector('#goalProject').value || '';
          g.note = modal.querySelector('#goalNote').value.trim();
          g.keyResults = cleanKrs;
          if (!cleanKrs.length) g.progress = clamp(Math.round(Number(progressEl.value) || 0), 0, 100);
          recalcGoal(g);
          if (!existing) S.ws.goals.unshift(g);
          S.goalLevel = g.level;
          S.goalPeriods[g.level] = g.period;
          scheduleSave();
          closeModal();
          refreshGoalViews();
          toast(existing ? '目标已更新' : '目标已创建', 'ok');
        });
      }
    });
  }
  function quickAddGoal() {
    const input = $('#quickGoalTitle'); if (!input) return;
    const title = input.value.trim();
    if (!title) { toast('先写想达成什么', 'err'); input.focus(); return; }
    const levelEl = $('#quickGoalLevel');
    const level = levelEl && GOAL_LEVEL_MAP[levelEl.value] ? levelEl.value : 'week';
    const period = level === S.goalLevel ? viewGoalPeriod(level) : currentGoalPeriod(level);
    const projectId = ($('#quickGoalProject') || {}).value || '';
    const t = nowIso();
    const g = recalcGoal({ id: uid('gl'), level, period, title, note: '', projectId, progress: 0, status: 'active', keyResults: [], createdAt: t, updatedAt: t, completedAt: '' });
    S.ws.goals.unshift(g);
    S.goalLevel = level;
    S.goalPeriods[level] = period;
    scheduleSave();
    if (S.view === 'goals') renderGoals(); else renderView();
    toast(`已添加${GOAL_LEVEL_MAP[level].label}，点编辑可以继续拆关键结果`, 'ok', 3200);
  }
  function toggleGoalKr(goalId, krId) {
    const g = findGoal(goalId); if (!g) return;
    const k = g.keyResults.find((x) => x.id === krId); if (!k) return;
    const target = Math.max(1, Number(k.target) || 1);
    k.current = goalKrDone(k) ? 0 : target;
    k.updatedAt = nowIso();
    recalcGoal(g);
    scheduleSave();
    refreshGoalViews();
  }
  function stepGoalKr(goalId, krId, delta) {
    const g = findGoal(goalId); if (!g) return;
    const k = g.keyResults.find((x) => x.id === krId); if (!k) return;
    const target = Math.max(1, Number(k.target) || 1);
    k.current = clamp((Number(k.current) || 0) + delta, 0, target);
    k.updatedAt = nowIso();
    recalcGoal(g);
    scheduleSave();
    refreshGoalViews();
  }
  function deleteGoal(id) {
    const g = findGoal(id); if (!g) return;
    confirmDialog({
      title: '删除目标', message: `确定删除「${esc(g.title)}」吗？目标下面的关键结果也会一起删除。`, okText: '删除',
      onOk() {
        S.ws.goals = S.ws.goals.filter((x) => x.id !== id);
        scheduleSave();
        refreshGoalViews();
        toast('目标已删除');
      }
    });
  }
  function shiftGoalView(delta) {
    const level = S.goalLevel;
    S.goalPeriods[level] = shiftGoalPeriod(level, viewGoalPeriod(level), delta);
    renderGoals();
    const content = $('#content'); if (content) content.scrollTop = 0;
  }

  /* ===================== 今日：任务操作 ===================== */
  function syncParentCompletion(parent) {
    if (!parent || parent.parentId) return;
    const stats = branchStats(parent);
    if (!stats.total) return;
    if (stats.allDone && !parent.done) {
      parent.done = true; parent.completedAt = nowIso(); parent.updatedAt = nowIso();
    } else if (!stats.allDone && parent.done) {
      parent.done = false; parent.completedAt = ''; parent.updatedAt = nowIso();
    }
  }
  function normalizeFocusTask() {
    const id = S.ws.ui.focusTaskId;
    if (!id) return;
    const f = S.ws.tasks.find((x) => x.id === id);
    if (!f || f.done || f.parentId) {
      const next = sortedOpenTasks()[0];
      S.ws.ui.focusTaskId = next ? next.id : null;
    }
  }
  function toggleTask(id) {
    const t = findTask(id); if (!t) return;
    const now = nowIso();
    if (!t.parentId) {
      const kids = childTasksOf(t.id);
      const nextDone = !t.done;
      t.done = nextDone; t.completedAt = nextDone ? now : ''; t.updatedAt = now;
      kids.forEach((k) => { k.done = nextDone; k.completedAt = nextDone ? now : ''; k.updatedAt = now; });
    } else {
      t.done = !t.done; t.completedAt = t.done ? now : ''; t.updatedAt = now;
      const parent = findTask(t.parentId);
      if (parent) syncParentCompletion(parent);
    }
    normalizeFocusTask();
    scheduleSave();
    renderView();
  }
  function addSubtask(parentId, rawTitle) {
    const parent = findTask(parentId);
    if (!parent || parent.parentId) return false;
    const title = String(rawTitle || '').trim();
    if (!title) return false;
    const now = nowIso();
    const t = {
      id: uid('t'), title, projectId: parent.projectId || '', dueAt: parent.dueAt || '', done: false, priority: false,
      parentId: parent.id, sourceIssueId: '', createdAt: now, completedAt: '', updatedAt: now
    };
    S.ws.tasks.push(t);
    if (parent.done) { parent.done = false; parent.completedAt = ''; parent.updatedAt = now; }
    S.openBranches.add(parent.id);
    scheduleSave();
    renderView();
    setTimeout(() => {
      const inp = document.getElementById('addChildInput-' + parent.id);
      if (inp) { inp.focus(); inp.scrollIntoView({ block: 'nearest' }); }
    }, 20);
    return true;
  }
  function deleteTask(id) {
    const t = findTask(id); if (!t) return;
    const kids = t.parentId ? [] : childTasksOf(t.id);
    const msg = kids.length
      ? `确定删除「${esc(t.title)}」吗？它下面的 ${kids.length} 个子任务也会一起删除。`
      : `确定删除${t.parentId ? '子任务' : '待办'}「${esc(t.title)}」吗？`;
    confirmDialog({
      title: t.parentId ? '删除子任务' : '删除待办', message: msg, okText: '删除',
      onOk() {
        const removeIds = new Set([id, ...kids.map((k) => k.id)]);
        S.ws.tasks = S.ws.tasks.filter((x) => !removeIds.has(x.id));
        if (t.parentId) {
          const parent = findTask(t.parentId);
          if (parent) {
            syncParentCompletion(parent);
            if (!childTasksOf(parent.id).length) S.openBranches.delete(parent.id);
          }
        }
        S.openBranches.delete(id);
        normalizeFocusTask();
        scheduleSave(); renderView(); toast('已删除');
      }
    });
  }
  function addTaskFromToday() {
    const titleEl = $('#addTaskTitle'); if (!titleEl) return;
    const title = titleEl.value.trim();
    if (!title) { toast('先写要做什么', 'err'); titleEl.focus(); return; }
    const projectId = ($('#addTaskProject') || {}).value || '';
    const dueAt = ($('#addTaskDue') || {}).value || '';
    const t = { id: uid('t'), title, projectId, dueAt, done: false, priority: false, parentId: '', sourceIssueId: '', createdAt: nowIso(), completedAt: '', updatedAt: nowIso() };
    S.ws.tasks.unshift(t);
    if (!S.ws.ui.focusTaskId) S.ws.ui.focusTaskId = t.id;
    S.todoAddOpen = false;
    scheduleSave();
    renderToday();
    const nextEl = $('#addTaskTitle'); if (nextEl) nextEl.focus({ preventScroll: true });
    toast('已加入今日待办', 'ok');
  }
  function toggleTaskPriority(id) {
    const t = findTask(id); if (!t || t.parentId) return;
    t.priority = !t.priority;
    t.updatedAt = nowIso();
    scheduleSave();
    renderView();
    toast(t.priority ? '已设为优先，置顶显示' : '已取消优先');
  }
  function focusTask(id) {
    if (!S.ws.tasks.find((t) => t.id === id && !t.done && !t.parentId)) return;
    S.ws.ui.focusTaskId = id;
    scheduleSave();
    renderToday();
  }
  function openTaskEditModal(id) {
    const t = findTask(id); if (!t) return;
    const isSub = !!t.parentId;
    const parent = isSub ? findTask(t.parentId) : null;
    const projSorted = [...S.ws.projects].sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || String(a.name || '').localeCompare(String(b.name || ''), 'zh'));
    const projOpts = `<option value="">无项目</option>` + projSorted.map((p) => `<option value="${esc(p.id)}" ${t.projectId === p.id ? 'selected' : ''}>${esc(p.name || '未命名项目')}${p.archived ? '（已归档）' : ''}</option>`).join('');
    const formBody = isSub
      ? `<div class="field"><label>子任务内容</label><input class="inp" id="editTaskTitle" value="${esc(t.title)}" placeholder="要做的那一步" autocomplete="off"></div>
         <div class="task-sub-hint">${ic('flag')}<span>子任务跟随父项「${esc(parent ? parent.title : '')}」的项目和日期，不单独设优先。</span></div>`
      : `<div class="field"><label>待办内容</label><input class="inp" id="editTaskTitle" value="${esc(t.title)}" placeholder="要做什么？" autocomplete="off"></div>
         <div class="form-grid">
           <div class="field"><label>所属项目</label><select class="sel" id="editTaskProject">${projOpts}</select></div>
           <div class="field"><label>截止日期</label><input class="inp" id="editTaskDue" type="date" value="${esc(t.dueAt || '')}"></div>
         </div>
         <label class="check-line"><input type="checkbox" id="editTaskPriority" ${t.priority ? 'checked' : ''}><span>设为优先（在今日待办里置顶显示）</span></label>`;
    openModal(`
      <div class="modal-head"><h3>${isSub ? '编辑子任务' : '编辑待办'}</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <form id="taskEditForm" class="set-stack">
        ${formBody}
        <div class="modal-actions">
          <button type="button" class="btn-outline" data-close-modal>取消</button>
          <button type="submit" class="btn-primary">保存修改</button>
        </div>
      </form>`, {
      onMount(modal) {
        const input = modal.querySelector('#editTaskTitle');
        setTimeout(() => { if (input) { input.focus(); input.select(); } }, 30);
        modal.querySelector('#taskEditForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = modal.querySelector('#editTaskTitle').value.trim();
          if (!title) { toast(isSub ? '子任务内容不能为空' : '待办内容不能为空', 'err'); modal.querySelector('#editTaskTitle').focus(); return; }
          if (isSub) {
            const changed = t.title !== title;
            if (changed) { t.title = title; t.updatedAt = nowIso(); scheduleSave(); }
            closeModal();
            if (S.view === 'projects') renderProjects(); else if (S.view === 'today') renderToday(); else renderView();
            toast(changed ? '子任务已修改' : '没有改动', changed ? 'ok' : '');
            return;
          }
          const projectId = modal.querySelector('#editTaskProject').value || '';
          const dueAt = modal.querySelector('#editTaskDue').value || '';
          const priority = modal.querySelector('#editTaskPriority').checked;
          const changed = t.title !== title || (t.projectId || '') !== projectId || (t.dueAt || '') !== dueAt || !!t.priority !== priority;
          t.title = title;
          t.projectId = projectId;
          t.dueAt = dueAt;
          t.priority = priority;
          if (changed) {
            const now = nowIso();
            t.updatedAt = now;
            childTasksOf(t.id).forEach((k) => {
              k.projectId = projectId; k.dueAt = dueAt; k.priority = false; k.updatedAt = now;
            });
            scheduleSave();
          }
          closeModal();
          if (S.view === 'projects') renderProjects(); else if (S.view === 'today') renderToday(); else renderView();
          toast(changed ? '待办已修改' : '没有改动', changed ? 'ok' : '');
        });
      }
    });
  }

  /* ===================== 今日疑难操作 ===================== */
  function addIssueQuick() {
    const input = $('#qiQuickInput'); if (!input) return;
    const title = input.value.trim();
    if (!title) { input.focus(); return; }
    const now = nowIso();
    const q = { id: uid('iss'), title, blocker: '', nextStep: '', done: false, date: todayISO(), createdAt: now, updatedAt: now, completedAt: '', convertedTaskId: '' };
    S.ws.issues.unshift(q);
    scheduleSave();
    renderToday();
    setTimeout(() => { const el = $('#qiQuickInput'); if (el) { el.focus(); el.scrollIntoView({ block: 'nearest' }); } }, 20);
  }
  function toggleIssue(id) {
    const q = (S.ws.issues || []).find((x) => x.id === id); if (!q) return;
    q.done = !q.done;
    q.completedAt = q.done ? nowIso() : '';
    q.updatedAt = nowIso();
    if (S.issueEditId === id) S.issueEditId = null;
    scheduleSave();
    renderToday();
  }
  function startIssueEdit(id) {
    if (!(S.ws.issues || []).find((x) => x.id === id)) return;
    S.issueEditId = id;
    renderToday();
    setTimeout(() => { const el = $('#qiEditTitle'); if (el) { el.focus(); el.select(); } }, 20);
  }
  function cancelIssueEdit() {
    if (!S.issueEditId) return;
    S.issueEditId = null;
    renderToday();
  }
  function saveIssueEdit(id) {
    const q = (S.ws.issues || []).find((x) => x.id === id); if (!q) return;
    const titleEl = $('#qiEditTitle'); if (!titleEl) return;
    const title = titleEl.value.trim();
    if (!title) { toast('疑难内容不能为空', 'err'); titleEl.focus(); return; }
    const blocker = (($('#qiEditBlocker') || {}).value || '').trim();
    const nextStep = (($('#qiEditNext') || {}).value || '').trim();
    const changed = q.title !== title || (q.blocker || '') !== blocker || (q.nextStep || '') !== nextStep;
    if (changed) { q.title = title; q.blocker = blocker; q.nextStep = nextStep; q.updatedAt = nowIso(); scheduleSave(); }
    S.issueEditId = null;
    renderToday();
    if (changed) toast('已保存', 'ok');
  }
  function deleteIssue(id) {
    const q = (S.ws.issues || []).find((x) => x.id === id); if (!q) return;
    const linked = !!(q.convertedTaskId && findTask(q.convertedTaskId));
    confirmDialog({
      title: '删除疑难', message: `确定删除「${esc(q.title)}」吗？${linked ? '已经转成的待办会保留。' : ''}`, okText: '删除',
      onOk() {
        S.ws.issues = S.ws.issues.filter((x) => x.id !== id);
        if (S.issueEditId === id) S.issueEditId = null;
        scheduleSave(); renderToday(); toast('已删除');
      }
    });
  }
  function convertIssueToTask(id) {
    const q = (S.ws.issues || []).find((x) => x.id === id); if (!q || q.done) return;
    if (q.convertedTaskId && findTask(q.convertedTaskId)) { toast('这条已经转过待办了'); return; }
    const now = nowIso();
    const task = {
      id: uid('t'), title: q.title, projectId: '', dueAt: todayISO(), done: false, priority: false,
      parentId: '', sourceIssueId: q.id, createdAt: now, completedAt: '', updatedAt: now
    };
    S.ws.tasks.unshift(task);
    if (!S.ws.ui.focusTaskId) S.ws.ui.focusTaskId = task.id;
    q.done = true; q.completedAt = now; q.updatedAt = now; q.convertedTaskId = task.id;
    if (S.issueEditId === id) S.issueEditId = null;
    scheduleSave();
    renderToday();
    toast('已转成今日待办，原疑难标为已解决', 'ok');
  }

  /* ===================== 今日：快捷灵感与 AI 美化 ===================== */
  function quickCapture() {
    const input = $('#quickInput'); if (!input) return;
    const text = input.value.trim();
    if (!text) { toast('先写一句灵感', 'err'); input.focus(); return; }
    const title = text.split('\n')[0].slice(0, 20) || '未命名灵感';
    S.ws.docs.unshift({ id: uid('d'), title, kind: '灵感', content: text, createdAt: nowIso(), updatedAt: nowIso(), history: [] });
    scheduleSave();
    renderToday();
    toast('已存到文案与灵感', 'ok');
  }
  async function quickPolish() {
    const input = $('#quickInput'); if (!input) return;
    const text = input.value.trim();
    if (!text) { toast('先写一句灵感，再让 AI 美化', 'err'); input.focus(); return; }
    if (!S.config || !S.config.hasKey) { showAiKeyModal(); return; }
    const btn = $('[data-action="quick-polish"]');
    if (btn) { btn.disabled = true; btn.textContent = '美化中…'; }
    try {
      const res = await api('/api/ai/polish', { method: 'POST', body: JSON.stringify({ text }) });
      const doc = { id: uid('d'), title: 'AI 美化 · ' + text.split('\n')[0].slice(0, 14), kind: '文案', content: res.text, photos: [], createdAt: nowIso(), updatedAt: nowIso(), history: [text] };
      S.ws.docs.unshift(doc);
      S.selectedDocId = doc.id;
      S.copyFilter = 'all';
      scheduleSave(true);
      toast('已整理成文案', 'ok');
      go('copy', { docId: doc.id, filter: 'all' });
    } catch (e) {
      toast(e.message || 'AI 美化失败', 'err', 4200);
      if (S.view === 'today') renderToday();
    }
  }

  /* ===================== 项目 ===================== */
  function openProjectModal() {
    openModal(`
      <div class="modal-head"><h3>新建项目</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <form id="projectForm">
        <div class="form-grid">
          <div class="field full"><label>项目名</label><input class="inp" name="name" required placeholder="例如：行李箱广告 25s" autocomplete="off"></div>
          <div class="field"><label>阶段</label><input class="inp" name="stage" list="stageList" placeholder="沟通 / 脚本 / 制作 / 修改"><datalist id="stageList"><option value="沟通"><option value="报价"><option value="脚本"><option value="制作"><option value="修改"><option value="交付"></datalist></div>
          <div class="field"><label>截止日期</label><input class="inp" type="date" name="deadline"></div>
          <div class="field full"><label>下一步</label><input class="inp" name="nextStep" placeholder="接下来要推进什么" autocomplete="off"></div>
          <div class="field"><label>进度（0–100）</label><input class="inp" type="number" min="0" max="100" value="0" name="progress"></div>
          <div class="field"><label>状态</label><select class="sel" name="status"><option value="active">进行中</option><option value="paused">暂停</option><option value="done">已交付</option></select></div>
          <div class="field"><label>在等外部什么（可不填）</label><input class="inp" name="waitingFor" placeholder="例如：等客户确认成片" autocomplete="off"></div>
          <div class="field"><label>从哪天开始等</label><input class="inp" type="date" name="waitingSince"></div>
        </div>
        <label class="check-line"><input type="checkbox" name="priority"><span>设为优先（在项目列表置顶显示）</span></label>
        <div class="modal-actions"><button type="button" class="btn-outline" data-close-modal>取消</button><button type="submit" class="btn-primary">创建项目</button></div>
      </form>`, {
      onMount(modal) {
        const form = modal.querySelector('#projectForm');
        form.querySelector('[name="name"]').focus();
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const name = String(fd.get('name') || '').trim();
          if (!name) { toast('先写个项目名', 'err'); return; }
          const t = nowIso();
          const p = {
            id: uid('p'), name, stage: String(fd.get('stage') || '').trim(), nextStep: String(fd.get('nextStep') || '').trim(),
            progress: clamp(Number(fd.get('progress')) || 0, 0, 100), status: String(fd.get('status') || 'active'),
            waitingFor: String(fd.get('waitingFor') || '').trim(), waitingSince: String(fd.get('waitingSince') || ''),
            deadline: String(fd.get('deadline') || ''), archived: false, priority: fd.get('priority') === 'on', createdAt: t, updatedAt: t
          };
          S.ws.projects.unshift(p);
          S.selectedProjectId = p.id;
          S.mobileProjectDetail = true;
          scheduleSave();
          closeModal();
          if (S.view === 'projects') renderProjects(); else renderView();
          toast('项目已创建', 'ok');
        });
      }
    });
  }

  function renderProjects() {
    renderChrome();
    const list = S.ws.projects.filter((p) => !p.archived)
      .sort((a, b) => Number(!!b.priority) - Number(!!a.priority) || (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0));
    let selected = list.find((p) => p.id === S.selectedProjectId);
    if (!selected && list.length) { selected = list[0]; S.selectedProjectId = selected.id; }

    const head = `<div class="page-head">
      <div><h2>项目</h2><p>盯住每个项目的下一步；修改会自动保存</p></div>
      <div class="actions"><button class="btn-primary" data-action="new-project">${ic('plus')}新建项目</button></div>
    </div>`;

    if (!list.length) {
      $('#view').innerHTML = head + `<div class="wb-card" style="min-height:440px"><div class="empty">${ic('list')}<b>还没有项目</b><span>接单或开始新活时，把第一步记下来</span><button class="btn-primary sm" data-action="new-project">${ic('plus')}新建项目</button></div></div>`;
      return;
    }

    const items = list.map((p) => {
      const prog = clamp(Number(p.progress) || 0, 0, 100);
      const sub = [p.stage || '未设阶段', p.waitingFor ? '等：' + p.waitingFor : (p.nextStep || '还没写下一步')].join(' · ');
      return `<div class="proj-item ${p.id === S.selectedProjectId ? 'active' : ''}" data-id="${esc(p.id)}">
        <button class="proj-item-main" data-action="open-project" data-id="${esc(p.id)}">
          <div class="proj-item-top"><span class="proj-item-name">${p.priority ? `<span class="prio-ico" title="优先项目">${ic('flag')}</span>` : ''}${esc(p.name)}</span><span class="proj-item-pct">${prog}%</span></div>
          <div class="proj-item-sub">${esc(sub)}</div>
          <div class="proj-bar"><i style="width:${prog}%"></i></div>
        </button>
        <button class="proj-item-flag${p.priority ? ' active' : ''}" data-action="toggle-project-priority" data-id="${esc(p.id)}" title="${p.priority ? '取消优先' : '设为优先并置顶'}">${ic('flag')}</button>
      </div>`;
    }).join('');

    const p = selected;
    const prog = clamp(Number(p.progress) || 0, 0, 100);
    const tasks = S.ws.tasks.filter((t) => t.projectId === p.id && !t.parentId).sort((a, b) => {
      const doneDiff = Number(a.done) - Number(b.done);
      if (doneDiff) return doneDiff;
      const pr = Number(!!b.priority) - Number(!!a.priority);
      if (pr) return pr;
      const da = parseDate(a.dueAt), db = parseDate(b.dueAt);
      const ta = da ? da.getTime() : Infinity, tb = db ? db.getTime() : Infinity;
      if (ta !== tb) return ta - tb;
      return (parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0);
    });
    const taskRows = tasks.map((t) => {
      const stats = branchStats(t);
      const openBranch = S.openBranches.has(t.id);
      if (!stats.total && !openBranch) {
        return `<div class="pd-task ${t.done ? 'done' : ''}">
          <button class="todo-check" data-action="toggle-task" data-id="${esc(t.id)}">${ic('check')}</button>
          <span>${esc(t.title)}</span>
          <button class="pd-branch-add" data-action="focus-add-subtask" data-id="${esc(t.id)}" title="拆成子任务">${ic('plus')}</button>
          ${!t.done ? `<button class="pd-task-flag${t.priority ? ' active' : ''}" data-action="toggle-task-priority" data-id="${esc(t.id)}" title="${t.priority ? '取消优先' : '设为优先并置顶'}">${ic('flag')}</button>` : ''}
          <span class="muted pd-task-due" style="flex:none;font-size:11.5px">${esc(t.dueAt ? dueInfo(t.dueAt).text : '')}</span>
          <button class="pd-task-edit" data-action="edit-task" data-id="${esc(t.id)}" title="编辑待办">${ic('edit')}</button>
        </div>`;
      }
      const kidRows = stats.kids.map((k) => `<div class="pd-task pd-kid ${k.done ? 'done' : ''}">
          <button class="todo-check" data-action="toggle-task" data-id="${esc(k.id)}" title="${k.done ? '标为未完成' : '完成'}">${ic('check')}</button>
          <span class="pd-task-title">${esc(k.title)}</span>
          <button class="pd-task-edit" data-action="edit-task" data-id="${esc(k.id)}" title="编辑子任务">${ic('edit')}</button>
        </div>`).join('');
      return `<div class="pd-branch ${openBranch ? 'is-open' : ''}">
        <div class="pd-task pd-parent ${t.done ? 'done' : ''}">
          <button class="todo-check" data-action="toggle-task" data-id="${esc(t.id)}" title="${t.done ? '取消整条分支' : '完成整条分支'}">${ic('check')}</button>
          <button class="branch-toggle" data-action="toggle-branch" data-id="${esc(t.id)}" title="${openBranch ? '收起子任务' : '展开子任务'}">${ic('chevron-right')}</button>
          <span class="pd-task-title">${esc(t.title)}</span>
          <span class="pd-branch-progress ${stats.allDone ? 'done' : ''}" title="已完成 ${stats.done}/${stats.total} 个子任务"${stats.total ? '' : ' style="display:none"'}><span class="bp-bar"><i style="width:${stats.pct}%"></i></span>${stats.done}/${stats.total}</span>
          <button class="pd-branch-add" data-action="focus-add-subtask" data-id="${esc(t.id)}" title="添加子任务">${ic('plus')}</button>
          ${!t.done ? `<button class="pd-task-flag${t.priority ? ' active' : ''}" data-action="toggle-task-priority" data-id="${esc(t.id)}" title="${t.priority ? '取消优先' : '设为优先并置顶'}">${ic('flag')}</button>` : ''}
          <span class="muted pd-task-due" style="flex:none;font-size:11.5px">${esc(t.dueAt ? dueInfo(t.dueAt).text : '')}</span>
          <button class="pd-task-edit" data-action="edit-task" data-id="${esc(t.id)}" title="编辑待办">${ic('edit')}</button>
        </div>
        ${openBranch ? `<div class="pd-branch-children">
          ${kidRows}
          <div class="pd-kid-addrow">
            <span class="plus">${ic('plus')}</span>
            <input class="branch-add-input pd-kid-input" id="addChildInput-${esc(t.id)}" data-parent="${esc(t.id)}" placeholder="添加子任务，回车保存" autocomplete="off">
            <kbd class="enter">Enter</kbd>
          </div>
        </div>` : ''}
      </div>`;
    }).join('');

    const detail = `<div class="wb-card project-detail">
      <button class="btn-sm-ghost mobile-back-btn" data-action="mobile-back-projects">${ic('chevron-left')}全部项目</button>
      <div class="pd-head">
        <div><h2 id="pdTitle">${esc(p.name)}</h2><p>创建于 ${esc(fmtUpdate(p.createdAt))} · 修改会自动保存到本机</p></div>
        <div class="pd-head-right">
          <button class="pd-priority${p.priority ? ' active' : ''}" data-action="toggle-project-priority" data-id="${esc(p.id)}" title="${p.priority ? '取消优先' : '设为优先并置顶'}">${ic('flag')}${p.priority ? '优先' : '设为优先'}</button>
          <span class="status-text" id="pdSaved" style="font-size:11.5px;color:var(--muted)">${p.status === 'done' ? '已交付' : p.status === 'paused' ? '暂停中' : '进行中'}</span>
        </div>
      </div>
      <div class="pd-body">
        <div class="field"><label>项目名</label><input class="inp" id="pdName" value="${esc(p.name)}"></div>
        <div class="field"><label>阶段</label><input class="inp" id="pdStage" value="${esc(p.stage || '')}" placeholder="沟通 / 脚本 / 制作 / 修改 / 交付"></div>
        <div class="field full"><label>下一步</label><input class="inp" id="pdNext" value="${esc(p.nextStep || '')}" placeholder="接下来要推进什么"></div>
        <div class="field"><label>进度</label>
          <div class="pd-progress-row"><input type="range" id="pdProgress" min="0" max="100" step="1" value="${prog}"><input class="pd-progress-num" id="pdProgressNum" type="number" min="0" max="100" value="${prog}"></div>
        </div>
        <div class="field"><label>截止日期</label><input class="inp" id="pdDeadline" type="date" value="${esc(p.deadline || '')}"></div>
        <div class="field"><label>状态</label><select class="sel" id="pdStatus"><option value="active" ${p.status === 'active' ? 'selected' : ''}>进行中</option><option value="paused" ${p.status === 'paused' ? 'selected' : ''}>暂停</option><option value="done" ${p.status === 'done' ? 'selected' : ''}>已交付</option></select></div>
        <div class="field"><label>在等外部什么（可不填）</label><input class="inp" id="pdWaitingFor" value="${esc(p.waitingFor || '')}" placeholder="例如：等客户确认成片"></div>
        <div class="field"><label>从哪天开始等</label><input class="inp" id="pdWaitingSince" type="date" value="${esc(p.waitingSince || '')}"></div>
      </div>
      <div class="pd-tasks">
        <h4>这个项目的待办（${tasks.filter((t) => !t.done).length} 件未完成）</h4>
        ${taskRows || '<div class="muted" style="font-size:12px;padding:4px 6px">还没有待办，下面加一件。</div>'}
        <div style="display:flex;gap:6px;margin-top:6px">
          <input class="inp sm" id="pdNewTask" placeholder="加一件待办，回车保存" autocomplete="off" style="flex:1">
        </div>
      </div>
      <div class="pd-foot">
        <button class="btn-outline sm" data-action="archive-project" data-id="${esc(p.id)}">${ic('archive')}归档</button>
        <button class="btn-danger" data-action="delete-project" data-id="${esc(p.id)}">${ic('trash')}删除项目</button>
        <span class="grow"></span>
        <span class="muted" style="font-size:11.5px">所有字段修改后自动保存</span>
      </div>
    </div>`;

    $('#view').innerHTML = head + `<div class="projects-layout${S.mobileProjectDetail ? ' mobile-detail' : ''}">
      <div class="wb-card project-side">${items}</div>
      ${detail}
    </div>`;
    $('#view').classList.toggle('mobile-detail-view', !!S.mobileProjectDetail);
    bindProjectDetail(p);
  }

  function bindProjectDetail(p) {
    const saveField = (key, value) => {
      p[key] = value;
      p.updatedAt = nowIso();
      scheduleSave();
      const saved = $('#pdSaved');
      if (saved) { saved.textContent = '已保存'; setTimeout(() => { if ($('#pdSaved')) $('#pdSaved').textContent = p.status === 'done' ? '已交付' : p.status === 'paused' ? '暂停中' : '进行中'; }, 1400); }
    };
    const bindInput = (id, key, trim = true) => {
      const el = document.getElementById(id); if (!el) return;
      el.addEventListener('change', () => {
        const value = trim ? el.value.trim() : el.value;
        if (key === 'name' && !value) { el.value = p.name; return; }
        saveField(key, value);
        if (key === 'name') {
          const t = $('#pdTitle'); if (t) t.textContent = value;
          const item = $(`.proj-item[data-id="${p.id}"] .proj-item-name`); if (item) item.textContent = value;
        }
        if (key === 'stage' || key === 'nextStep' || key === 'waitingFor') updateProjectSideItem(p);
      });
    };
    bindInput('pdName', 'name');
    bindInput('pdStage', 'stage');
    bindInput('pdNext', 'nextStep');
    bindInput('pdDeadline', 'deadline');
    bindInput('pdWaitingFor', 'waitingFor');
    bindInput('pdWaitingSince', 'waitingSince');
    const status = $('#pdStatus');
    if (status) status.addEventListener('change', () => { saveField('status', status.value); updateProjectSideItem(p); });
    const range = $('#pdProgress'), num = $('#pdProgressNum');
    if (range && num) {
      range.addEventListener('input', () => { num.value = range.value; });
      range.addEventListener('change', () => { const v = clamp(Number(range.value) || 0, 0, 100); num.value = v; saveField('progress', v); updateProjectSideItem(p); });
      num.addEventListener('change', () => { const v = clamp(Number(num.value) || 0, 0, 100); num.value = v; range.value = v; saveField('progress', v); updateProjectSideItem(p); });
    }
    const newTask = $('#pdNewTask');
    if (newTask) {
      newTask.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const title = newTask.value.trim(); if (!title) return;
        const t = { id: uid('t'), title, projectId: p.id, dueAt: todayISO(), done: false, priority: false, parentId: '', sourceIssueId: '', createdAt: nowIso(), completedAt: '', updatedAt: nowIso() };
        S.ws.tasks.unshift(t);
        scheduleSave();
        renderProjects();
      });
    }
  }
  function updateProjectSideItem(p) {
    const item = document.querySelector(`.proj-item[data-id="${p.id}"]`);
    if (!item) return;
    const prog = clamp(Number(p.progress) || 0, 0, 100);
    const pct = item.querySelector('.proj-item-pct'); if (pct) pct.textContent = prog + '%';
    const bar = item.querySelector('.proj-bar i'); if (bar) bar.style.width = prog + '%';
    const sub = item.querySelector('.proj-item-sub');
    if (sub) sub.textContent = [p.stage || '未设阶段', p.waitingFor ? '等：' + p.waitingFor : (p.nextStep || '还没写下一步')].join(' · ');
  }
  function archiveProject(id) {
    const p = findProject(id); if (!p) return;
    p.archived = true; p.updatedAt = nowIso();
    S.selectedProjectId = null;
    S.mobileProjectDetail = false;
    scheduleSave();
    renderView();
    toast('已归档，可在「归档」里恢复', 'ok');
  }
  function deleteProject(id) {
    const p = findProject(id); if (!p) return;
    confirmDialog({
      title: '删除项目', message: `确定删除「${esc(p.name)}」吗？这个项目下的待办、草稿和文案会保留，但不再属于任何项目。`, okText: '删除',
      onOk() {
        S.ws.projects = S.ws.projects.filter((x) => x.id !== id);
        S.ws.tasks.forEach((t) => { if (t.projectId === id) t.projectId = ''; });
        S.ws.docs.forEach((d) => { if (d.projectId === id) d.projectId = ''; });
        S.ws.drafts.forEach((d) => { if (d.projectId === id) d.projectId = ''; });
        S.ws.time.sessions.forEach((s) => { if (s.projectId === id) s.projectId = null; });
        if (S.selectedProjectId === id) S.selectedProjectId = null;
        if (S.docProjectFilter === id) S.docProjectFilter = 'all';
        if (S.draftProjectFilter === id) S.draftProjectFilter = 'all';
        S.mobileProjectDetail = false;
        scheduleSave(); renderView(); toast('已删除项目');
      }
    });
  }
  function restoreProject(id) {
    const p = findProject(id); if (!p) return;
    p.archived = false; p.updatedAt = nowIso();
    scheduleSave(); renderView(); toast('已恢复到项目', 'ok');
  }
  function toggleProjectPriority(id) {
    const p = findProject(id); if (!p) return;
    p.priority = !p.priority;
    p.updatedAt = nowIso();
    scheduleSave();
    renderView();
    toast(p.priority ? '已设为优先，项目置顶显示' : '已取消优先');
  }

  /* ===================== 照片（草稿 / 文案 / 发布记录） ===================== */
  function photosOf(owner) { return owner && Array.isArray(owner.photos) ? owner.photos : []; }
  function photoOwner(kind, id) {
    if (kind === 'draft') return findDraft(id);
    if (kind === 'doc') return findDoc(id);
    if (kind === 'diary') return findDiary(id);
    if (kind === 'analytics') return findAnalytics(id);
    return null;
  }
  function findPhoto(kind, ownerId, photoId) {
    const owner = photoOwner(kind, ownerId);
    return owner ? photosOf(owner).find((p) => p.id === photoId) || null : null;
  }
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read failed'));
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const img = new Image();
        img.onerror = () => reject(new Error('decode failed'));
        img.onload = () => {
          try {
            const iw = img.naturalWidth || img.width || 1;
            const ih = img.naturalHeight || img.height || 1;
            const maxSide = 1280;
            const scale = Math.min(1, maxSide / Math.max(iw, ih));
            const w = Math.max(1, Math.round(iw * scale));
            const h = Math.max(1, Math.round(ih * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            let out = canvas.toDataURL('image/jpeg', 0.82);
            // 小图（例如图标、截图）保留原格式，避免 JPEG 反而变大
            if (dataUrl.length <= out.length && dataUrl.length < 600000) out = dataUrl;
            resolve({ id: uid('ph'), name: file.name || '照片', data: out, width: w, height: h, createdAt: nowIso() });
          } catch (err) { reject(err); }
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }
  function pickPhotos(done) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (!files.length) return;
      const picked = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        if (file.size > 30 * 1024 * 1024) { toast(`「${file.name}」超过 30MB，已跳过`, 'err'); continue; }
        try { picked.push(await compressImageFile(file)); }
        catch (_) { toast(`「${file.name}」读取失败，已跳过`, 'err'); }
      }
      if (picked.length) done(picked);
    });
    input.click();
  }
  function photoPanelHtml(owner, kind) {
    const photos = photosOf(owner);
    if (!photos.length) return '';
    const addAction = kind === 'draft' ? 'add-draft-photos' : 'add-doc-photos';
    const thumbs = photos.map((ph) => `<div class="photo-thumb">
        <button class="photo-open" data-action="view-photo" data-kind="${esc(kind)}" data-owner="${esc(owner.id)}" data-photo="${esc(ph.id)}" title="查看照片"><img src="${ph.data}" alt="${esc(ph.name || '照片')}" loading="lazy"></button>
        <button class="photo-remove" data-action="remove-photo" data-kind="${esc(kind)}" data-owner="${esc(owner.id)}" data-photo="${esc(ph.id)}" title="移除照片">${ic('x')}</button>
      </div>`).join('');
    return `<div class="photo-panel">
      <div class="photo-head"><b>照片（${photos.length}）</b><button class="btn-sm-ghost" data-action="${addAction}" data-id="${esc(owner.id)}">${ic('plus')}添加照片</button></div>
      <div class="photo-list">${thumbs}</div>
    </div>`;
  }
  function openPhotoLightbox(photo) {
    if (!photo || !photo.data) return;
    let el = document.getElementById('photoLightbox');
    if (!el) {
      el = document.createElement('div');
      el.id = 'photoLightbox';
      el.className = 'photo-lightbox';
      el.addEventListener('click', (e) => {
        if (e.target === el || e.target.closest('[data-lightbox-close]')) el.classList.remove('open');
      });
      document.body.appendChild(el);
    }
    el.innerHTML = `<div class="photo-lightbox-inner">
      <div class="photo-lightbox-head"><span>${esc(photo.name || '照片')}</span><button class="btn-sm-ghost" data-lightbox-close title="关闭预览">${ic('x')}关闭</button></div>
      <img src="${photo.data}" alt="${esc(photo.name || '照片')}">
    </div>`;
    el.classList.add('open');
  }
  function appendPhotos(kind, ownerId, photos, opts = {}) {
    const owner = photoOwner(kind, ownerId);
    if (!owner) return;
    owner.photos = photosOf(owner).concat(photos);
    owner.updatedAt = nowIso();
    scheduleSave(true);
    if (kind === 'draft') { if (S.view === 'drafts') renderDrafts(); }
    else if (kind === 'doc') { if (S.view === 'copy') renderCopy(); }
    else if (kind === 'diary') { if (S.view === 'diary') renderDiary(); }
    else if (kind === 'analytics') { if (S.view === 'analytics') renderAnalytics(); }
    if (!(opts && opts.silent)) toast((opts && opts.toastText) || `已导入 ${photos.length} 张照片`, 'ok');
  }
  function requestRemovePhoto(kind, ownerId, photoId) {
    const owner = photoOwner(kind, ownerId);
    if (!owner) return;
    const ph = photosOf(owner).find((p) => p.id === photoId);
    if (!ph) return;
    confirmDialog({
      title: '移除照片', message: `确定移除这张照片「${esc(ph.name || '照片')}」吗？`, okText: '移除',
      onOk() {
        owner.photos = photosOf(owner).filter((p) => p.id !== photoId);
        owner.updatedAt = nowIso();
        scheduleSave(true);
        if (kind === 'draft') renderDrafts();
        else if (kind === 'doc') renderCopy();
        else if (kind === 'diary') renderDiary();
        else if (kind === 'analytics') renderAnalytics();
        toast('已移除照片');
      }
    });
  }

/* ===================== 随心（日记本） ===================== */
  const DIARY_ASSET_BASE = './assets/diary/';
  const DIARY_MOODS = [
    { key: 'happy', label: '开心', bg: '#FFE6BC', edge: '#F6C177', ink: '#B46A22' },
    { key: 'calm', label: '平静', bg: '#DCEFE6', edge: '#A9D8C2', ink: '#3F8066' },
    { key: 'tired', label: '有点累', bg: '#E5E4F4', edge: '#C3C1E6', ink: '#68649D' },
    { key: 'joy', label: '小雀跃', bg: '#FADCE2', edge: '#F1B5C3', ink: '#B95774' }
  ];
  const DIARY_QUOTES = [
    '慢慢来，今天也有在好好生活呀。',
    '不用每一页都精彩，平安顺心就很好。',
    '把心事写下来，心里就松快一点。',
    '你已经做得很好了，剩下的交给时间。',
    '普通的一天，也值得被温柔记住。',
    '别急，花有花期，你也有自己的节奏。'
  ];
  const DIARY_WEEK_CN = ['一', '二', '三', '四', '五', '六', '日'];
  let diaryPasteChain = Promise.resolve();

  function diaryD2(n) { return String(n).padStart(2, '0'); }
  function diaryIsDate(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); }
  function diaryMoodMeta(key) { return DIARY_MOODS.find((m) => m.key === key) || DIARY_MOODS[0]; }
  function diaryMoodSvg(key, size = 18) {
    const ink = diaryMoodMeta(key).ink;
    const base = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.2" stroke-opacity=".85"/>`;
    if (key === 'calm') return base + `<path d="M8.6 11.2h2.1M13.3 11.2h2.1"/><path d="M9.2 15c1.6 1 3.9 1 5.6 0"/></svg>`;
    if (key === 'tired') return base + `<path d="M8.4 11.6c.7-.6 1.5-.6 2.1 0M13.5 11.6c.6-.6 1.5-.6 2.1 0"/><path d="M9.6 15.2c1.5.3 3.3.2 4.8-.3"/></svg>`;
    if (key === 'joy') return base + `<path d="M8.2 10.4l2.2 1.2-2.2 1.2M15.8 10.4 13.6 11.6l2.2 1.2"/><path d="M8.7 14.5c1.8 2.5 4.8 2.5 6.6 0"/></svg>`;
    return base + `<circle cx="9.2" cy="10.7" r="1" fill="${ink}" stroke="none"/><circle cx="14.8" cy="10.7" r="1" fill="${ink}" stroke="none"/><path d="M8.5 14.3c2 2.2 5 2.2 7 0"/></svg>`;
  }
  function diarySelectedDate() { return diaryIsDate(S.diaryDate) ? S.diaryDate : todayISO(); }
  function diaryViewMonth() { return /^\d{4}-\d{2}$/.test(S.diaryMonth || '') ? S.diaryMonth : diarySelectedDate().slice(0, 7); }
  function diaryAddDays(dateStr, delta) {
    const d = parseDate(dateStr) || new Date();
    d.setDate(d.getDate() + delta);
    return todayISO(d);
  }
  function diaryEntries() { return S.ws && Array.isArray(S.ws.diaries) ? S.ws.diaries : []; }
  function diaryHasSubstance(d) {
    if (!d || typeof d !== 'object') return false;
    return !!(String(d.title || '').trim() || String(d.content || '').trim() || (Array.isArray(d.photos) && d.photos.length));
  }
  function findDiary(id) { return diaryEntries().find((d) => d.id === id) || null; }
  function diaryByDate(date) {
    const _ts = (x) => { const t = Date.parse(x && x.updatedAt ? x.updatedAt : ''); return isNaN(t) ? 0 : t; };
    const list = diaryEntries().filter((d) => d && d.date === date).sort((a, b) => _ts(b) - _ts(a));
    return list.find(diaryHasSubstance) || list[0] || null;
  }
  function diaryUniqueEntries() {
    const map = new Map();
    diaryEntries().forEach((d) => {
      if (!diaryHasSubstance(d) || !diaryIsDate(d.date)) return;
      const old = map.get(d.date);
      if (!old || String(d.updatedAt || '') >= String(old.updatedAt || '')) map.set(d.date, d);
    });
    const _ts = (x) => { const t = Date.parse(x && x.updatedAt ? x.updatedAt : ''); return isNaN(t) ? 0 : t; };
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date) || _ts(b) - _ts(a));
  }
  function diaryEntryDateSet() {
    const set = new Set();
    diaryEntries().forEach((d) => { if (diaryHasSubstance(d) && diaryIsDate(d.date)) set.add(d.date); });
    return set;
  }
  function diaryStats() {
    const entries = diaryUniqueEntries();
    const year = new Date().getFullYear();
    const yearCount = entries.filter((d) => Number(String(d.date).slice(0, 4)) === year).length;
    const set = new Set(entries.map((d) => d.date));
    let cursor = todayISO();
    let streak = 0;
    if (!set.has(cursor)) cursor = diaryAddDays(cursor, -1);
    while (set.has(cursor)) { streak += 1; cursor = diaryAddDays(cursor, -1); }
    return { yearCount, streak, total: entries.length };
  }
  function diaryMonthWritten(ym) { return diaryUniqueEntries().filter((d) => String(d.date).slice(0, 7) === ym).length; }
  function diaryWordCount(text) { return Array.from(String(text || '').replace(/\s+/g, '')).length; }
  function diaryTimeHM(iso) {
    const d = parseDate(iso);
    if (!d) return '--:--';
    return `${diaryD2(d.getHours())}:${diaryD2(d.getMinutes())}`;
  }
  function diaryWeekdayCn(dateStr) { const d = parseDate(dateStr) || new Date(); return DIARY_WEEK_CN[(d.getDay() + 6) % 7]; }
  function diaryDateLabel(dateStr) {
    const d = parseDate(dateStr) || new Date();
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${DIARY_WEEK_CN[(d.getDay() + 6) % 7]}`;
  }
  function diaryMonthLabel(ym) {
    const parts = String(ym || '').split('-');
    return `${Number(parts[0]) || new Date().getFullYear()} 年 ${Number(parts[1]) || (new Date().getMonth() + 1)} 月`;
  }
  function diaryHeroCopy(dateStr) {
    const today = todayISO();
    if (dateStr === today) return { line1: '今天也辛苦啦，', line2: '来写两句吧' };
    if (dateStr < today) return { line1: '把这一天，', line2: '也轻轻收好' };
    return { line1: '给这一天，', line2: '先留一页吧' };
  }
  function diaryFlavor(dateStr) {
    const _today = todayISO();
    if (dateStr !== _today) return dateStr < _today ? '回看 · 随心小札' : '写给未来 · 随心小札';
    const h = new Date().getHours();
    const part = h < 6 ? '凌晨' : h < 9 ? '清晨' : h < 12 ? '上午' : h < 14 ? '午后' : h < 18 ? '傍晚' : '夜晚';
    return `${part} · 室内暖灯`;
  }
  function diaryQuoteFor(dateStr) {
    let sum = 0;
    String(dateStr || '').split('').forEach((c) => { sum += c.charCodeAt(0) || 0; });
    return DIARY_QUOTES[sum % DIARY_QUOTES.length];
  }
  function diaryEnsureEntry(date) {
    const picked = diaryIsDate(date) ? date : diarySelectedDate();
    let d = diaryByDate(picked);
    if (d) {
      if (S.diaryMoodDraft && S.diaryMoodDraft.date === picked) {
        if (!diaryHasSubstance(d)) d.mood = S.diaryMoodDraft.mood || 'happy';
        S.diaryMoodDraft = null;
      }
      return d;
    }
    const t = nowIso();
    const mood = S.diaryMoodDraft && S.diaryMoodDraft.date === picked ? (S.diaryMoodDraft.mood || 'happy') : 'happy';
    d = { id: uid('dr'), date: picked, title: '', content: '', mood, photos: [], createdAt: t, updatedAt: t };
    if (!Array.isArray(S.ws.diaries)) S.ws.diaries = [];
    S.ws.diaries.push(d);
    if (S.diaryMoodDraft && S.diaryMoodDraft.date === picked) S.diaryMoodDraft = null;
    return d;
  }
  function diarySelectedMood(entry) {
    const sel = diarySelectedDate();
    if (entry) return entry.mood || 'happy';
    if (S.diaryMoodDraft && S.diaryMoodDraft.date === sel) return S.diaryMoodDraft.mood || 'happy';
    return 'happy';
  }
  function updateDiaryFromInput(field, value) {
    const date = diarySelectedDate();
    const d = diaryEnsureEntry(date);
    d[field] = value;
    d.updatedAt = nowIso();
    scheduleSave();
    const wc = $('#diaryWordCount');
    if (wc) wc.textContent = `${diaryWordCount(d.content)} 字`;
    const pill = $('.diary-saved-pill');
    if (pill) pill.classList.remove('empty');
  }
  function diarySetMood(mood) {
    const key = DIARY_MOODS.some((m) => m.key === mood) ? mood : 'happy';
    const date = diarySelectedDate();
    const existing = diaryByDate(date);
    if (existing) {
      existing.mood = key;
      existing.updatedAt = nowIso();
      scheduleSave();
      renderDiary();
      return;
    }
    S.diaryMoodDraft = { date, mood: key };
    renderDiary();
  }
  function diarySelectDate(date, opts = {}) {
    if (!diaryIsDate(date)) return;
    S.diaryDate = date;
    S.diaryMonth = date.slice(0, 7);
    if (S.diaryMoodDraft && S.diaryMoodDraft.date !== date) S.diaryMoodDraft = null;
    if (opts.closeModal) closeModal();
    if (S.view === 'diary') renderDiary();
    else go('diary', { date });
  }
  function shiftDiaryMonth(delta) {
    const parts = diaryViewMonth().split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1 + delta, 1);
    S.diaryMonth = `${d.getFullYear()}-${diaryD2(d.getMonth() + 1)}`;
    renderDiary();
  }
  function diaryMonthCells(ym, selectedDate) {
    const parts = String(ym).split('-').map(Number);
    const y = parts[0], m = parts[1];
    const first = new Date(y, m - 1, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();
    const total = Math.ceil((offset + daysInMonth) / 7) * 7;
    const dates = diaryEntryDateSet();
    const today = todayISO();
    const cells = [];
    for (let i = 0; i < total; i++) {
      const d = new Date(y, m - 1, 1 - offset + i);
      const ds = todayISO(d);
      cells.push({
        date: ds,
        day: d.getDate(),
        out: d.getMonth() !== m - 1,
        has: dates.has(ds),
        isToday: ds === today,
        selected: ds === selectedDate
      });
    }
    return cells;
  }
  function diaryWeekDays(dateStr) {
    const d = parseDate(dateStr) || new Date();
    const offset = (d.getDay() + 6) % 7;
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
    const dates = diaryEntryDateSet();
    const today = todayISO();
    const list = [];
    for (let i = 0; i < 7; i++) {
      const x = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const ds = todayISO(x);
      list.push({
        date: ds,
        weekday: DIARY_WEEK_CN[i],
        day: x.getDate(),
        out: ds.slice(0, 7) !== dateStr.slice(0, 7),
        has: dates.has(ds),
        isToday: ds === today,
        selected: ds === dateStr
      });
    }
    return list;
  }
  function diaryCalendarHtml(selectedDate) {
    const ym = diaryViewMonth();
    const cells = diaryMonthCells(ym, selectedDate);
    const stats = diaryStats();
    const written = diaryMonthWritten(ym);
    return `<div class="diary-cal-card">
      <div class="diary-cal-head">
        <div><div class="diary-cal-title">${ic('calendar')}随心日历</div><div class="diary-cal-sub">每天写一点，慢慢攒成自己的小册子</div></div>
        <div class="diary-cal-month"><button type="button" data-action="diary-month-prev" title="上个月">${ic('chevron-left')}</button><b>${diaryMonthLabel(ym)}</b><button type="button" data-action="diary-month-next" title="下个月">${ic('chevron-right')}</button></div>
      </div>
      <div class="diary-weekdays">${DIARY_WEEK_CN.map((w) => `<span>${w}</span>`).join('')}</div>
      <div class="diary-days">${cells.map((c) => `<button type="button" class="diary-day ${c.out ? 'out' : ''} ${c.isToday ? 'today' : ''} ${c.selected ? 'selected' : ''} ${c.has ? 'has' : ''}" data-action="diary-select-date" data-date="${c.date}" aria-label="${c.date}">${c.day}</button>`).join('')}</div>
      <div class="diary-cal-foot"><span>${ic('book')}本月写了 <b>${written}</b> 天</span><span>${ic('leaf')}连续记录 <b>${stats.streak}</b> 天</span></div>
    </div>`;
  }
  function diaryWeekHtml(selectedDate) {
    const days = diaryWeekDays(selectedDate);
    const d = parseDate(selectedDate) || new Date();
    return `<div class="diary-week-card">
      <div class="diary-week-head"><span>${ic('calendar')}随心日历</span><b>${d.getFullYear()} 年 ${d.getMonth() + 1} 月</b></div>
      <div class="diary-week">${days.map((x) => `<button type="button" class="diary-week-day ${x.out ? 'out' : ''} ${x.isToday ? 'today' : ''} ${x.selected ? 'selected' : ''} ${x.has ? 'has' : ''}" data-action="diary-select-date" data-date="${x.date}"><span>${x.weekday}</span><b>${x.day}</b></button>`).join('')}</div>
    </div>`;
  }
  function diaryRecentHtml() {
    const all = diaryUniqueEntries();
    const rows = all.slice(0, 6).map((e) => {
      const dd = parseDate(e.date) || new Date();
      const mm = diaryMoodMeta(e.mood);
      const title = String(e.title || '').trim() || '无题的小日记';
      const raw = String(e.content || '').replace(/\s+/g, ' ').trim();
      const excerpt = raw ? (raw.length > 40 ? raw.slice(0, 40) + '…' : raw) : '这一天只留下了照片和心情。';
      const photoCount = Array.isArray(e.photos) ? e.photos.length : 0;
      return `<button type="button" class="diary-entry" data-action="diary-select-date" data-date="${esc(e.date)}">
        <span class="diary-date-tile"><b>${dd.getDate()}</b><span>${dd.getMonth() + 1} 月</span></span>
        <span class="diary-entry-main"><b class="diary-entry-title">${esc(title)}</b><span class="diary-entry-excerpt">${esc(excerpt)}</span><span class="diary-entry-meta"><i class="diary-mood-tag" style="--tag-bg:${mm.bg};--tag-ink:${mm.ink}">${mm.label}</i>周${DIARY_WEEK_CN[(dd.getDay() + 6) % 7]}${photoCount ? ` · ${photoCount} 张照片` : ''}</span></span>
        <span class="diary-entry-arrow">${ic('chevron-right')}</span>
      </button>`;
    }).join('');
    const empty = `<div class="diary-empty-recent">${ic('paw', 'paw-ic')}<b>还没有写过随心</b><span>写下第一篇，小熊在这儿等你～</span></div>`;
    return `<div class="diary-recent-card">
      <div class="diary-recent-head"><div><h3>${ic('book')}最近写过的</h3><em>每一个普通的日子，都值得被记住</em></div><button type="button" class="diary-all-link" data-action="diary-all">全部 ${all.length} 篇${ic('chevron-right')}</button></div>
      <div class="diary-recent-list">${rows || empty}</div>
    </div>`;
  }
  function diaryPhotosStripHtml(entry) {
    const photos = entry && Array.isArray(entry.photos) ? entry.photos : [];
    if (!photos.length) return '';
    return `<div class="diary-photo-strip"><span class="diary-strip-label">${ic('image')}照片 ${photos.length}</span>${photos.map((ph) => `<span class="diary-strip-thumb"><button type="button" class="diary-strip-open" data-action="view-photo" data-kind="diary" data-owner="${esc(entry.id)}" data-photo="${esc(ph.id)}" title="查看照片"><img src="${esc(ph.data)}" alt="${esc(ph.name || '照片')}" loading="lazy"></button><button type="button" class="diary-strip-remove" data-action="remove-photo" data-kind="diary" data-owner="${esc(entry.id)}" data-photo="${esc(ph.id)}" title="移除照片">${ic('x')}</button></span>`).join('')}<span class="diary-strip-tip">也可以直接 Ctrl+V 粘贴图片</span></div>`;
  }
  function renderDiary() {
    const viewEl = $('#view'); if (!viewEl) return;
    renderChrome();
    const today = todayISO();
    const sel = diarySelectedDate();
    S.diaryMonth = diaryViewMonth();
    const entry = diaryByDate(sel);
    const has = !!entry && diaryHasSubstance(entry);
    const selectedMood = diarySelectedMood(entry);
    const stats = diaryStats();
    const hero = diaryHeroCopy(sel);
    const photos = entry && Array.isArray(entry.photos) ? entry.photos : [];
    const quote = diaryQuoteFor(sel);
    const wordCount = diaryWordCount(entry ? entry.content : '');
    const statusText = has ? `已自动保存 ${diaryTimeHM(entry.updatedAt)}` : '新的一页';
    const dd = parseDate(sel) || new Date();
    const edHeading = sel === today ? '今天的随心' : `${dd.getMonth() + 1} 月 ${dd.getDate()} 日的随心`;
    let polaroidHtml;
    if (photos.length) {
      const ph = photos[0];
      polaroidHtml = `<button type="button" class="diary-polaroid has-photo" data-action="view-photo" data-kind="diary" data-owner="${esc(entry.id)}" data-photo="${esc(ph.id)}" title="查看照片"><img src="${esc(ph.data)}" alt="${esc(ph.name || '随心照片')}" loading="lazy">${photos.length > 1 ? `<span class="diary-photo-count">共 ${photos.length} 张</span>` : ''}</button>`;
    } else {
      polaroidHtml = `<button type="button" class="diary-polaroid is-empty" data-action="diary-add-photo" title="添加今天的照片"><img src="${DIARY_ASSET_BASE}desk.jpg" alt="暖灯下的书桌" loading="lazy"><span class="diary-polaroid-plus">${ic('plus')}添加照片</span></button>`;
    }
    viewEl.innerHTML = `<div class="diary-page">
      <section class="diary-hero">
        <span class="diary-doodle d1" aria-hidden="true">✦</span>
        <span class="diary-doodle d2" aria-hidden="true">✦</span>
        <span class="diary-doodle d3" aria-hidden="true">·</span>
        <div class="diary-hero-copy">
          <div class="diary-hero-top"><span class="diary-date-chip">${ic('calendar')}${diaryDateLabel(sel)}</span><span class="diary-tag">${ic('heart')}随心小札</span></div>
          <h1>${hero.line1}<br class="diary-mobile-br">${hero.line2}</h1>
          <p class="diary-hero-sub"><span class="diary-sub-long">不用写得漂亮，也不用写给谁看。这一刻，慢慢记录，只属于你。</span><span class="diary-sub-short">不用写得多漂亮，只写给自己看。</span></p>
          <div class="diary-hero-stats"><span class="diary-stat-pill">${ic('book')}今年已写 <b>${stats.yearCount}</b> 篇</span><span class="diary-stat-pill diary-stat-streak">${ic('leaf')}连续记录 <b>${stats.streak}</b> 天</span><span class="diary-hero-note">${ic('sun')}慢慢来，记录本身就是礼物</span></div>
        </div>
        <div class="diary-hero-art" aria-hidden="true">
          <div class="diary-bubble">我在这儿陪你～</div>
          <span class="diary-heart-hi">${ic('heart')}</span>
          <img class="diary-bear" src="${DIARY_ASSET_BASE}bear.png" alt="">
        </div>
      </section>
      <div class="diary-grid">
        <section class="diary-editor">
          <div class="diary-ed-head">
            <div class="diary-ed-kicker"><span class="diary-ed-pencil">${ic('edit')}</span><div><b>${edHeading}</b><em>${diaryFlavor(sel)}</em></div></div>
            <div class="diary-ed-status">${has ? `<button type="button" class="diary-del-btn" data-action="diary-delete" title="删除这一天的随心">${ic('trash')}</button>` : ''}<span class="diary-saved-pill ${has ? '' : 'empty'}">${ic('check')}<i class="diary-saved-text">${esc(statusText)}</i></span></div>
          </div>
          <input id="diaryTitle" class="diary-title-input" type="text" maxlength="60" placeholder="给今天起个小标题…" value="${esc(entry ? entry.title : '')}" autocomplete="off">
          ${diaryWeekHtml(sel)}
          <div class="diary-mood-row">
            <span class="diary-mood-label">今天的心情</span>
            <div class="diary-moods">${DIARY_MOODS.map((m) => `<button type="button" class="diary-mood-chip ${selectedMood === m.key ? 'active' : ''}" data-action="diary-set-mood" data-mood="${m.key}" title="${m.label}">${diaryMoodSvg(m.key, 18)}<span>${m.label}</span></button>`).join('')}</div>
          </div>
          <div class="diary-paper">
            <div class="diary-paper-inner">
              <textarea id="diaryContent" class="diary-textarea" maxlength="20000" placeholder="今天发生了什么？开心的小事、没说出口的话，都可以写在这里…">${esc(entry ? entry.content : '')}</textarea>
              <div class="diary-side">${polaroidHtml}<div class="diary-polaroid-cap">${photos.length ? '今天的小瞬间' : '暖灯下的小书桌'}</div></div>
            </div>
            <div class="diary-paper-quote">${ic('leaf')}<span>${esc(quote)}</span>${ic('heart')}</div>
          </div>
          ${diaryPhotosStripHtml(entry)}
          <div class="diary-foot">
            <div class="diary-foot-tools">
              <button type="button" class="diary-tool-btn" data-action="diary-add-photo">${ic('image')}添加照片</button>
              <button type="button" class="diary-tool-btn diary-tool-luck" data-action="diary-add-luck">${ic('heart')}记下小确幸</button>
              <span class="diary-wordcount" id="diaryWordCount">${wordCount} 字</span>
            </div>
            <button type="button" class="diary-save-btn" data-action="diary-save">${ic('check')}收进随心</button>
          </div>
        </section>
        <aside class="diary-rail">
          ${diaryCalendarHtml(sel)}
          ${diaryRecentHtml()}
        </aside>
      </div>
    </div>`;
  }
  function diaryPasteImagesIntoDiary(files) {
    const list = Array.from(files || []).filter((f) => f && String(f.type || '').startsWith('image/'));
    if (!list.length) return Promise.resolve();
    diaryPasteChain = diaryPasteChain.then(async () => {
      const picked = [];
      for (const file of list) {
        if (file.size > 30 * 1024 * 1024) { toast('图片超过 30MB，已跳过', 'err'); continue; }
        try { picked.push(await compressImageFile(file)); } catch (_) { toast('图片读取失败，已跳过', 'err'); }
      }
      if (!picked.length) return;
      const active = document.activeElement;
      const restore = active && active.id && document.body.contains(active) ? { id: active.id, start: active.selectionStart, end: active.selectionEnd, scroll: active.scrollTop } : null;
      const d = diaryEnsureEntry(diarySelectedDate());
      appendPhotos('diary', d.id, picked, { silent: true });
      if (restore && S.view === 'diary') {
        requestAnimationFrame(() => {
          const el = document.getElementById(restore.id);
          if (!el) return;
          try {
            el.focus({ preventScroll: true });
            if (typeof restore.start === 'number') el.setSelectionRange(restore.start, restore.end);
            el.scrollTop = restore.scroll || 0;
          } catch (_) { /* ignore */ }
        });
      }
      toast(`已粘贴 ${picked.length} 张照片`, 'ok');
    }).catch(() => {});
    return diaryPasteChain;
  }
  function diaryInsertLuck() {
    const d = diaryEnsureEntry(diarySelectedDate());
    const line = '今天的小确幸：';
    if (!String(d.content || '').includes(line)) {
      const prefix = d.content && !/\n$/.test(d.content) ? '\n' : '';
      d.content = String(d.content || '') + prefix + line;
      d.updatedAt = nowIso();
      scheduleSave();
      renderDiary();
    }
    requestAnimationFrame(() => { const ta = $('#diaryContent'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollTop = ta.scrollHeight; } });
  }
  function openDiaryAll() {
    const entries = diaryUniqueEntries();
    if (!entries.length) { toast('还没有写过随心'); return; }
    const rows = entries.map((e) => {
      const dd = parseDate(e.date) || new Date();
      const mm = diaryMoodMeta(e.mood);
      const title = String(e.title || '').trim() || '无题的小日记';
      const raw = String(e.content || '').replace(/\s+/g, ' ').trim();
      const ex = raw ? (raw.length > 64 ? raw.slice(0, 64) + '…' : raw) : '这一天只留下了照片和心情。';
      return `<button type="button" class="diary-all-item" data-action="diary-select-date" data-date="${esc(e.date)}"><span class="diary-all-date"><b>${dd.getMonth() + 1} 月 ${dd.getDate()} 日</b><em>周${DIARY_WEEK_CN[(dd.getDay() + 6) % 7]}</em></span><span class="diary-all-main"><b>${esc(title)}</b><span>${esc(ex)}</span></span><i class="diary-mood-tag" style="--tag-bg:${mm.bg};--tag-ink:${mm.ink}">${mm.label}</i></button>`;
    }).join('');
    openModal(`<div class="modal-head"><h3>全部随心 · ${entries.length} 篇</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div><div class="diary-all-list">${rows}</div>`);
  }
  /* ===================== 草稿箱 ===================== */
  function renderDrafts() {
    renderChrome();
    const allList = sortedDrafts();
    S.draftProjectFilter = normalizeRecordFilter(S.draftProjectFilter, allList);
    const list = S.draftProjectFilter === 'all' ? allList : allList.filter((d) => recordProjectKey(d) === S.draftProjectFilter);
    let active = list.find((d) => d.id === S.selectedDraftId);
    if (!active && list.length) { active = list[0]; S.selectedDraftId = active.id; }
    if (!active) S.selectedDraftId = null;

    const head = `<div class="page-head">
      <div><h2>草稿箱</h2><p>还没定稿的想法、片段、客户原话先放这里，按项目归好类；定稿后一键转入文案灵感</p></div>
      <div class="actions"><button class="btn-primary" data-action="new-draft">${ic('plus')}新建草稿</button></div>
    </div>`;
    const filterBar = projectFilterBarHtml('draft', allList, S.draftProjectFilter);

    const items = list.map((d) => `<button class="copy-item draft-item ${d.id === S.selectedDraftId ? 'active' : ''}" data-action="open-draft" data-id="${esc(d.id)}">
        <div class="doc-title">${esc(d.title || '未命名草稿')}</div>
        <div class="doc-excerpt">${esc(excerpt(d.content, 34))}</div>
        <div class="copy-item-meta">${projectChipHtml(d)}<span>${esc(fmtListUpdate(d.updatedAt))} · ${draftWordCount(d.content)} 字${photosOf(d).length ? ` · 照片 ${photosOf(d).length}` : ''}</span></div>
      </button>`).join('');

    const leftEmpty = allList.length
      ? `<div class="empty" style="min-height:260px">${ic('draft')}<b>这个项目下还没有草稿</b><span>从右上角新建，或切回「全部项目」</span><button class="btn-outline sm" data-action="new-draft">${ic('plus')}新建草稿</button></div>`
      : `<div class="empty" style="min-height:260px">${ic('draft')}<b>草稿箱是空的</b><span>新建一篇，随手记下还没定稿的内容</span><button class="btn-outline sm" data-action="new-draft">${ic('plus')}新建草稿</button></div>`;
    const left = `<div class="wb-card copy-list draft-list">
      <div class="copy-list-head"><h3>全部草稿（${list.length}）</h3></div>
      ${items || leftEmpty}
    </div>`;

    let right;
    if (!active) {
      right = `<div class="wb-card copy-editor draft-editor"><div class="empty">${ic('draft')}<b>${allList.length ? '这个项目下还没有草稿' : '还没有草稿'}</b><span>把还没想好的句子、脚本片段或客户要求先记在这里</span><button class="btn-primary sm" data-action="new-draft">${ic('plus')}新建草稿</button></div></div>`;
    } else {
      right = `<div class="wb-card copy-editor draft-editor">
        <button class="btn-sm-ghost mobile-back-btn" data-action="mobile-back-drafts">${ic('chevron-left')}全部草稿</button>
        <input class="editor-title" id="draftTitle" placeholder="草稿标题" value="${esc(active.title || '')}" autocomplete="off">
        <div class="editor-meta">
          <span>草稿</span>
          ${projectSelectHtml(active, 'draftProject', 'draft-project')}
          <span id="draftUpdatedAt">更新于 ${esc(fmtUpdate(active.updatedAt))}</span>
          <span class="grow" style="flex:1"></span>
          <button class="btn-sm-ghost" data-action="add-draft-photos" data-id="${esc(active.id)}" title="导入参考照片">${ic('image')}导入照片</button>
          <span class="save-state">自动保存</span>
        </div>
        <textarea class="editor-body" id="draftContent" placeholder="随便写：脚本片段、客户需求、灵感、待办思路…">${esc(active.content || '')}</textarea>
        ${photoPanelHtml(active, 'draft')}
        <div class="editor-foot">
          <span class="draft-count" id="draftCount">${draftWordCount(active.content)} 字</span>
          <span class="grow"></span>
          <button class="btn-primary sm transfer-btn" data-action="draft-to-doc" title="定稿后转入文案灵感，项目和照片会一起带过去">${ic('file')}转入文案灵感</button>
          <button class="btn-sm-ghost" data-action="copy-draft">${ic('copy')}复制全文</button>
          <button class="btn-danger" data-action="del-draft" data-id="${esc(active.id)}">${ic('trash')}删除</button>
        </div>
      </div>`;
    }

    $('#view').innerHTML = head + filterBar + `<div class="copy-layout${S.mobileDraftDetail ? ' mobile-detail' : ''}">${left}${right}</div>`;
    $('#view').classList.toggle('mobile-detail-view', !!S.mobileDraftDetail);

    if (S.focusDraftTitle) {
      S.focusDraftTitle = false;
      requestAnimationFrame(() => { const t = $('#draftTitle'); if (t) { t.focus(); t.select(); } });
    }
  }
  function newDraft() {
    const t = nowIso();
    const filter = S.draftProjectFilter;
    const projectId = filter && filter !== 'all' && filter !== '__unassigned__' && findProject(filter) ? filter : '';
    const draft = { id: uid('dr'), title: '', content: '', projectId, photos: [], createdAt: t, updatedAt: t };
    S.ws.drafts.unshift(draft);
    S.selectedDraftId = draft.id;
    S.focusDraftTitle = true;
    scheduleSave();
    go('drafts', { draftId: draft.id });
  }
  function updateDraftFromInput(kind, value) {
    const d = findDraft(S.selectedDraftId); if (!d) return;
    d[kind] = value;
    d.updatedAt = nowIso();
    scheduleSave();
    const item = document.querySelector(`.draft-item[data-id="${d.id}"]`);
    if (item) {
      const t = item.querySelector('.doc-title'); if (t) t.textContent = d.title || '未命名草稿';
      const e = item.querySelector('.doc-excerpt'); if (e) e.textContent = excerpt(d.content, 34);
      const m = item.querySelector('.copy-item-meta span:last-child'); if (m) m.textContent = `${fmtListUpdate(d.updatedAt)} · ${draftWordCount(d.content)} 字${photosOf(d).length ? ` · 照片 ${photosOf(d).length}` : ''}`;
    }
    const metaTime = $('#draftUpdatedAt'); if (metaTime) metaTime.textContent = '更新于 ' + fmtUpdate(d.updatedAt);
    const count = $('#draftCount'); if (count) count.textContent = `${draftWordCount(d.content)} 字`;
  }
  function openDraft(id) {
    const draft = findDraft(id);
    if (!draft) return;
    S.selectedDraftId = id;
    if (S.draftProjectFilter !== 'all' && recordProjectKey(draft) !== S.draftProjectFilter) S.draftProjectFilter = 'all';
    S.mobileDraftDetail = true;
    if (S.view === 'drafts') renderDrafts(); else go('drafts', { draftId: id });
  }
  function transferDraftToDoc() {
    const draft = findDraft(S.selectedDraftId);
    if (!draft) { toast('先选一篇草稿', 'err'); return; }
    const now = nowIso();
    const doc = {
      id: draft.id, title: draft.title || '未命名', kind: draft.kind || '文案', projectId: recordProjectId(draft),
      content: draft.content || '', photos: Array.isArray(draft.photos) ? draft.photos : [],
      createdAt: draft.createdAt || now, updatedAt: now, history: []
    };
    S.ws.drafts = S.ws.drafts.filter((x) => x.id !== draft.id);
    S.ws.docs.push(doc);
    S.selectedDraftId = null;
    S.selectedDocId = doc.id;
    S.copyFilter = 'all';
    S.docProjectFilter = 'all';
    S.mobileDraftDetail = false;
    scheduleSave(true);
    go('copy', { docId: doc.id });
    const proj = recordProjectId(doc) ? ` · ${recordProjectName(doc)}` : '';
    toast('已转入文案灵感' + proj, 'ok');
  }
  function transferDocToDraft() {
    const doc = findDoc(S.selectedDocId);
    if (!doc) { toast('先选一篇文案', 'err'); return; }
    const linkedN = docLinkedCount(doc.id);
    const doMove = () => {
      const now = nowIso();
      const draft = {
        id: doc.id, title: doc.title || '', kind: doc.kind || '文案', projectId: recordProjectId(doc),
        content: doc.content || '', photos: Array.isArray(doc.photos) ? doc.photos : [],
        createdAt: doc.createdAt || now, updatedAt: now
      };
      S.ws.docs = S.ws.docs.filter((x) => x.id !== doc.id);
      S.ws.drafts.push(draft);
      S.selectedDocId = null;
      S.selectedDraftId = draft.id;
      S.draftProjectFilter = 'all';
      S.copyFilter = 'all';
      S.mobileCopyDetail = false;
      scheduleSave(true);
      go('drafts', { draftId: draft.id });
      const proj = recordProjectId(draft) ? ` · ${recordProjectName(draft)}` : '';
      toast((linkedN ? `已退回草稿箱，${linkedN} 条发布记录保留` : '已退回草稿箱') + proj, 'ok');
    };
    if (linkedN) {
      confirmDialog({
        title: '退回草稿箱',
        message: `这篇文案关联了 ${linkedN} 条发布记录。退回草稿箱后记录会保留，之后转回文案灵感时还会接回来。`,
        okText: '退回草稿箱',
        onOk: doMove
      });
    } else doMove();
  }
  function copyDraft() {
    const d = findDraft(S.selectedDraftId); if (!d) return;
    const text = [d.title || '未命名草稿', d.content || ''].filter(Boolean).join('\n\n');
    copyText(text);
  }
  function deleteDraft(id) {
    const d = findDraft(id); if (!d) return;
    confirmDialog({
      title: '删除草稿', message: `确定删除「${esc(d.title || '未命名草稿')}」吗？`, okText: '删除',
      onOk() {
        S.ws.drafts = S.ws.drafts.filter((x) => x.id !== id);
        if (S.selectedDraftId === id) S.selectedDraftId = null;
        S.mobileDraftDetail = false;
        scheduleSave(); if (S.view === 'drafts') renderDrafts(); else renderView(); toast('草稿已删除');
      }
    });
  }

  /* ===================== 文案灵感 ===================== */
  function docLinkedCount(docId) { return S.ws.analytics.filter((r) => r.docId === docId).length; }
  function docItemMeta(d) {
    const n = docLinkedCount(d.id);
    const pn = photosOf(d).length;
    return [d.kind || '文案', fmtListUpdate(d.updatedAt), n ? `已发布 ${n}` : '', pn ? `照片 ${pn}` : ''].filter(Boolean).join(' · ');
  }
  function docPublishPanelHtml(doc) {
    const linked = sortedAnalytics().filter((r) => r.docId === doc.id);
    if (!linked.length) return '';
    const rows = linked.map((r) => `<div class="doc-pub-row">
        ${platformTagHtml(r.platform)}
        <span class="doc-pub-acct${recAccount(r) ? '' : ' unset'}" title="${recAccount(r) ? '账号：' + esc(recAccount(r)) : '未填账号'}">${recAccount(r) ? '@' + esc(recAccount(r)) : '未填账号'}</span>
        <span class="doc-pub-date">${esc(r.publishDate || '—')}</span>
        <span class="doc-pub-num">播放 ${fmtMetric(r.views)} · 赞 ${fmtMetric(r.likes)} · 评 ${fmtMetric(r.comments)} · 藏 ${fmtMetric(r.saves)} · 互动率 ${fmtRate(interactionRate(r))}</span>
        <button class="btn-sm-ghost" data-action="edit-analytics" data-id="${esc(r.id)}" title="编辑这条发布记录">${ic('edit')}</button>
      </div>`).join('');
    return `<div class="doc-pub-panel">
      <div class="doc-pub-head"><b>已发布数据（${linked.length}）</b><button class="btn-sm-ghost" data-action="new-analytics-for-doc" data-id="${esc(doc.id)}">${ic('plus')}添加一条</button></div>
      <div class="doc-pub-list">${rows}</div>
    </div>`;
  }
  function renderCopy() {
    renderChrome();
    const allDocs = sortedDocs();
    S.docProjectFilter = normalizeRecordFilter(S.docProjectFilter, allDocs);
    let list = S.docProjectFilter === 'all' ? allDocs : allDocs.filter((d) => recordProjectKey(d) === S.docProjectFilter);
    if (S.copyFilter !== 'all') list = list.filter((d) => (d.kind || '文案') === S.copyFilter);
    let active = list.find((d) => d.id === S.selectedDocId);
    if (!active && list.length) { active = list[0]; S.selectedDocId = active.id; }
    if (!active) S.selectedDocId = null;

    const head = `<div class="page-head">
      <div><h2>文案灵感</h2><p>按项目整理文案和灵感；写到一半可以一键退回草稿箱继续改，两个板块随时互通</p></div>
      <div class="actions"><button class="btn-primary" data-action="new-doc">${ic('plus')}新建文案</button></div>
    </div>`;
    const filterBar = projectFilterBarHtml('doc', allDocs, S.docProjectFilter);

    const tabs = [['all', '全部'], ['文案', '文案'], ['灵感', '灵感']].map(([k, label]) =>
      `<button class="copy-tab ${S.copyFilter === k ? 'active' : ''}" data-action="copy-tab" data-filter="${k}">${label}</button>`).join('');

    const items = list.map((d) => `<button class="copy-item ${d.id === S.selectedDocId ? 'active' : ''}" data-action="open-doc" data-id="${esc(d.id)}">
        <div class="doc-title">${esc(d.title || '未命名')}</div>
        <div class="doc-excerpt">${esc(excerpt(d.content, 34))}</div>
        <div class="copy-item-meta">${projectChipHtml(d)}<span>${esc(docItemMeta(d))}</span></div>
      </button>`).join('');

    const emptyTitle = allDocs.length
      ? (S.docProjectFilter !== 'all' ? '这个项目下还没有内容' : '这个分类下还没有内容')
      : '还没有文案或灵感';
    const emptyDesc = allDocs.length ? '切到「全部项目 / 全部」看看，或者新建一篇' : '新建一篇，或者从「今日」快捷记一句';
    const left = `<div class="wb-card copy-list">
      <div class="copy-list-head"><h3>全部内容（${list.length}）</h3></div>
      <div class="copy-tabs">${tabs}</div>
      ${items || `<div class="empty" style="min-height:200px"><span>${emptyTitle}</span>${allDocs.length ? '' : `<button class="btn-outline sm" data-action="new-doc">${ic('plus')}写第一篇</button>`}</div>`}
    </div>`;

    let right;
    if (!active) {
      right = `<div class="wb-card copy-editor"><div class="empty">${ic('file')}<b>${emptyTitle}</b><span>${emptyDesc}</span><button class="btn-primary sm" data-action="new-doc">${ic('plus')}新建文案</button></div></div>`;
    } else {
      const kind = active.kind || '文案';
      right = `<div class="wb-card copy-editor">
        <button class="btn-sm-ghost mobile-back-btn" data-action="mobile-back-copy">${ic('chevron-left')}全部文案</button>
        <input class="editor-title" id="docTitle" placeholder="标题" value="${esc(active.title || '')}" autocomplete="off">
        <div class="editor-meta">
          <button class="btn-sm-ghost" data-action="doc-toggle-kind" title="点击切换类型">${ic('file')}${esc(kind)}</button>
          ${projectSelectHtml(active, 'docProject', 'doc-project')}
          <span id="docUpdatedAt">更新于 ${esc(fmtUpdate(active.updatedAt))}</span>
          <span class="grow" style="flex:1"></span>
          <button class="btn-sm-ghost" data-action="add-doc-photos" data-id="${esc(active.id)}" title="导入参考照片">${ic('image')}导入照片</button>
          <button class="btn-sm-ghost" data-action="new-analytics-for-doc" data-id="${esc(active.id)}" title="把这篇文章的发布数据记下来">${ic('chart')}记录发布数据</button>
          <span class="save-state">自动保存</span>
        </div>
        <textarea class="editor-body" id="docContent" placeholder="在这里写脚本、标题、口播稿，或者随手记一句灵感…">${esc(active.content || '')}</textarea>
        ${photoPanelHtml(active, 'doc')}
        ${docPublishPanelHtml(active)}
        <div class="editor-foot">
          <button class="ai-btn" data-action="doc-polish" ${S.polishBusy ? 'disabled' : ''}>${ic('sparkles')}${S.polishBusy ? '美化中…' : 'AI 美化'}</button>
          ${active.history && active.history.length ? `<button class="btn-sm-ghost" data-action="doc-history" title="恢复上一版正文">${ic('clock')}恢复上一版</button>` : ''}
          <span class="grow"></span>
          <button class="transfer-out" data-action="doc-to-draft" title="退回草稿箱继续修改，项目和照片会一起带过去">${ic('draft')}退回草稿箱</button>
          <button class="btn-sm-ghost" data-action="doc-copy">${ic('copy')}复制</button>
          <button class="btn-danger" data-action="doc-delete">${ic('trash')}删除</button>
        </div>
      </div>`;
    }

    $('#view').innerHTML = head + filterBar + `<div class="copy-layout${S.mobileCopyDetail ? ' mobile-detail' : ''}">${left}${right}</div>`;
    $('#view').classList.toggle('mobile-detail-view', !!S.mobileCopyDetail);

    if (S.focusDocTitle) {
      S.focusDocTitle = false;
      requestAnimationFrame(() => { const t = $('#docTitle'); if (t) { t.focus(); t.select(); } });
    }
  }
  function createDoc(kind, title, content, projectId = '') {
    const t = nowIso();
    const doc = { id: uid('d'), title: title || '未命名', kind: kind || '文案', projectId: projectId || '', content: content || '', photos: [], createdAt: t, updatedAt: t, history: [] };
    S.ws.docs.push(doc);
    S.selectedDocId = doc.id;
    return doc;
  }
  function newDoc() {
    const filter = S.docProjectFilter;
    const projectId = filter && filter !== 'all' && filter !== '__unassigned__' && findProject(filter) ? filter : '';
    const doc = createDoc('文案', '', '', projectId);
    S.copyFilter = 'all';
    S.focusDocTitle = true;
    scheduleSave();
    go('copy', { docId: doc.id, filter: 'all' });
  }
  function updateDocFromInput(kind, value) {
    const doc = findDoc(S.selectedDocId); if (!doc) return;
    doc[kind] = value;
    doc.updatedAt = nowIso();
    scheduleSave();
    const item = document.querySelector(`.copy-item[data-id="${doc.id}"]`);
    if (item) {
      const t = item.querySelector('.doc-title'); if (t) t.textContent = doc.title || '未命名';
      const e = item.querySelector('.doc-excerpt'); if (e) e.textContent = excerpt(doc.content, 34);
      const m = item.querySelector('.copy-item-meta span:last-child'); if (m) m.textContent = docItemMeta(doc);
    }
    const metaTime = $('#docUpdatedAt'); if (metaTime) metaTime.textContent = '更新于 ' + fmtUpdate(doc.updatedAt);
  }
  async function polishDoc() {
    const doc = findDoc(S.selectedDocId); if (!doc) return;
    const text = (doc.content || '').trim();
    if (!text) { toast('先写一点正文，再让 AI 美化', 'err'); const area = $('#docContent'); if (area) area.focus(); return; }
    if (!S.config || !S.config.hasKey) { showAiKeyModal(); return; }
    S.polishBusy = true; renderCopy();
    try {
      const res = await api('/api/ai/polish', { method: 'POST', body: JSON.stringify({ text }) });
      const latest = findDoc(doc.id);
      if (latest) {
        latest.history = Array.isArray(latest.history) ? latest.history : [];
        latest.history.unshift(latest.content);
        latest.history = latest.history.slice(0, 5);
        latest.content = res.text;
        latest.updatedAt = nowIso();
        scheduleSave(true);
        toast('已美化，上一版已留在历史里', 'ok');
      }
    } catch (e) {
      toast(e.message || 'AI 美化失败', 'err', 4500);
    }
    S.polishBusy = false;
    if (S.view === 'copy') renderCopy();
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('已复制到剪贴板', 'ok')).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('已复制到剪贴板', 'ok'); } catch (_) { toast('复制失败，请手动选择复制', 'err'); }
    ta.remove();
  }

  /* ===================== 数据分析 ===================== */
  function analyticsOverview(records) {
    const total = records.length;
    const views = records.reduce((s, r) => s + numVal(r.views), 0);
    const likes = records.reduce((s, r) => s + numVal(r.likes), 0);
    const comments = records.reduce((s, r) => s + numVal(r.comments), 0);
    const saves = records.reduce((s, r) => s + numVal(r.saves), 0);
    const shares = records.reduce((s, r) => s + numVal(r.shares), 0);
    const followers = records.reduce((s, r) => s + numVal(r.followers), 0);
    const interactions = likes + comments + saves + shares;
    const platforms = new Set(records.map(recPlatform));
    const accounts = new Set(records.filter((r) => recAccount(r)).map(recAccountValue));
    return {
      total, views, likes, comments, saves, shares, followers, interactions,
      rate: views > 0 ? interactions / views * 100 : 0,
      avgViews: total ? Math.round(views / total) : 0,
      platformCount: platforms.size,
      accountCount: accounts.size,
      latest: records.length ? (records[0].publishDate || '') : ''
    };
  }
  function renderAnalytics() {
    renderChrome();
    const records = sortedAnalytics();
    const present = PLATFORMS.filter((p) => records.some((r) => recPlatform(r) === p));
    records.forEach((r) => { const p = recPlatform(r); if (!present.includes(p)) present.push(p); });
    if (S.analyticsFilter !== 'all' && !present.includes(S.analyticsFilter)) { S.analyticsFilter = 'all'; S.analyticsAccountFilter = 'all'; }
    const byPlatFiltered = S.analyticsFilter === 'all' ? records : records.filter((r) => recPlatform(r) === S.analyticsFilter);
    const accountChoices = accountValues(byPlatFiltered).map((r) => ({ value: recAccountValue(r), platform: recPlatform(r), key: recAccountKey(r) }))
      .sort((a, b) => (present.indexOf(a.platform) - present.indexOf(b.platform)) || (a.key === ACCOUNT_UNSET ? 1 : b.key === ACCOUNT_UNSET ? -1 : a.key.localeCompare(b.key, 'zh-CN')));
    if (S.analyticsAccountFilter !== 'all' && !accountChoices.some((a) => a.value === S.analyticsAccountFilter)) S.analyticsAccountFilter = 'all';
    const filtered = S.analyticsAccountFilter === 'all' ? byPlatFiltered : byPlatFiltered.filter((r) => recAccountValue(r) === S.analyticsAccountFilter);
    const o = analyticsOverview(records);
    const emptyAll = !records.length;
    const activeAccount = accountChoices.find((a) => a.value === S.analyticsAccountFilter) || null;

    const head = `<div class="page-head">
      <div><h2>数据分析</h2><p>记录各平台、各账号已发布内容的表现，写过的文案可以直接关联过来</p></div>
      <div class="actions"><button class="btn-primary" data-action="new-analytics">${ic('plus')}记录发布内容</button></div>
    </div>`;
    const coverage = o.total ? `覆盖 ${o.platformCount} 个平台 · ${o.accountCount ? o.accountCount + ' 个账号' : '未填账号'} · 最近 ${esc(o.latest || '—')}` : '记录第一条发布内容';

    const kpis = `<div class="analytics-kpis">
      <div class="wb-card kpi-card">
        <span class="kpi-label">已发布内容</span>
        <div class="kpi-val">${o.total}<small>条</small></div>
        <div class="kpi-sub">${coverage}</div>
      </div>
      <div class="wb-card kpi-card">
        <span class="kpi-label">总播放 / 阅读</span>
        <div class="kpi-val">${fmtMetric(o.views)}<small>次</small></div>
        <div class="kpi-sub">篇均 ${fmtMetric(o.avgViews)} · 涨粉 ${o.followers > 0 ? '+' : ''}${fmtMetric(o.followers)}</div>
      </div>
      <div class="wb-card kpi-card">
        <span class="kpi-label">总互动</span>
        <div class="kpi-val">${fmtMetric(o.interactions)}<small>次</small></div>
        <div class="kpi-sub">赞 ${fmtMetric(o.likes)} · 评 ${fmtMetric(o.comments)} · 藏 ${fmtMetric(o.saves)} · 转 ${fmtMetric(o.shares)}</div>
      </div>
      <div class="wb-card kpi-card">
        <span class="kpi-label">互动率</span>
        <div class="kpi-val">${fmtRate(o.rate)}</div>
        <div class="kpi-sub">(赞 + 评 + 藏 + 转) ÷ 播放/阅读</div>
      </div>
    </div>`;

    const byPlatform = present.map((p) => {
      const rs = records.filter((r) => recPlatform(r) === p);
      const views = rs.reduce((s, r) => s + numVal(r.views), 0);
      const acctMap = new Map();
      rs.forEach((r) => {
        const key = recAccountKey(r);
        let a = acctMap.get(key);
        if (!a) { a = { key, name: accountLabel(key), value: accountFilterValue(p, key), count: 0, views: 0, interactions: 0 }; acctMap.set(key, a); }
        a.count += 1;
        a.views += numVal(r.views);
        a.interactions += numVal(r.likes) + numVal(r.comments) + numVal(r.saves) + numVal(r.shares);
      });
      const accounts = Array.from(acctMap.values()).map((a) => ({
        ...a,
        avg: a.count ? Math.round(a.views / a.count) : 0,
        rate: a.views > 0 ? a.interactions / a.views * 100 : 0
      })).sort((a, b) => b.views - a.views || b.count - a.count || (a.key === ACCOUNT_UNSET ? 1 : b.key === ACCOUNT_UNSET ? -1 : a.name.localeCompare(b.name, 'zh-CN')));
      return { name: p, color: PLATFORM_COLORS[p] || '#64748B', count: rs.length, views, avg: rs.length ? Math.round(views / rs.length) : 0, accounts };
    }).sort((a, b) => b.views - a.views || b.count - a.count);
    const maxPv = Math.max(...byPlatform.map((x) => x.views), 1);
    const maxAcctPv = Math.max(...byPlatform.flatMap((x) => x.accounts.map((a) => a.views)), 1);
    const platformBars = byPlatform.map((x) => `<div class="platform-group">
        <div class="platform-bar-row">
          <div class="platform-bar-top">
            ${platformTagHtml(x.name)}
            <span class="muted">${x.count} 篇 · 篇均 ${fmtMetric(x.avg)}</span>
            <b>${fmtMetric(x.views)}</b>
          </div>
          <div class="platform-bar-track"><i style="width:${x.views > 0 ? Math.max(4, Math.round(x.views / maxPv * 100)) : 0}%"></i></div>
        </div>
        <div class="account-bars">${x.accounts.map((a) => {
          const active = S.analyticsFilter === x.name && S.analyticsAccountFilter === a.value;
          const tip = `${a.name}｜${a.count} 篇｜播放 ${fmtMetric(a.views)}｜互动 ${fmtMetric(a.interactions)}｜互动率 ${fmtRate(a.rate)}｜点击只看这个账号`;
          return `<button class="account-bar-row${active ? ' active' : ''}${a.key === ACCOUNT_UNSET ? ' unset' : ''}" data-action="analytics-account-pick" data-platform="${esc(x.name)}" data-account="${esc(a.value)}" title="${esc(tip)}">
            <span class="account-name">${esc(a.name)}</span>
            <span class="account-track"><i style="width:${a.views > 0 ? Math.max(4, Math.round(a.views / maxAcctPv * 100)) : 0}%;background:${x.color}"></i></span>
            <span class="account-meta">${a.count} 篇 · 均 ${fmtMetric(a.avg)}</span>
            <b class="account-views">${fmtMetric(a.views)}</b>
          </button>`;
        }).join('')}</div>
      </div>`).join('');

    const top = [...records].filter((r) => numVal(r.views) > 0).sort((a, b) => numVal(b.views) - numVal(a.views)).slice(0, 3);
    const topHtml = top.map((r, i) => `<button class="top-item" data-action="edit-analytics" data-id="${esc(r.id)}" title="编辑这条发布记录">
        <span class="top-rank">${i + 1}</span>
        <span class="top-main"><b>${esc(r.title || '未命名作品')}</b><span>${platformTagHtml(r.platform)}${recAccount(r) ? `<em class="top-acct" title="账号：${esc(recAccount(r))}">@${esc(recAccount(r))}</em>` : ''}<em>${esc(r.publishDate || '')}</em></span></span>
        <span class="top-views">${fmtMetric(r.views)}<small>播放</small></span>
      </button>`).join('');

    const mid = `<div class="analytics-panels">
      <div class="wb-card analytics-panel">
        <div class="card-head"><h3>平台 / 账号表现</h3><span class="muted" style="font-size:11.5px">按总播放/阅读排序 · 点账号看明细</span></div>
        ${byPlatform.length ? `<div class="platform-bars">${platformBars}</div>` : `<div class="empty" style="min-height:150px">${ic('chart')}<b>还没有平台数据</b><span>记录发布内容后，这里会按平台和账号自动汇总</span></div>`}
      </div>
      <div class="wb-card analytics-panel">
        <div class="card-head"><h3>播放 / 阅读 Top 3</h3><span class="muted" style="font-size:11.5px">看哪类内容更抓人</span></div>
        ${top.length ? `<div class="top-list">${topHtml}</div>` : `<div class="empty" style="min-height:150px">${ic('chart')}<b>还没有播放数据</b><span>记下播放/阅读数后，这里会排出前三条</span></div>`}
      </div>
    </div>`;

    const tabs = `<button class="copy-tab ${S.analyticsFilter === 'all' ? 'active' : ''}" data-action="analytics-filter" data-filter="all">全部 ${records.length}</button>` +
      present.map((p) => `<button class="copy-tab ${S.analyticsFilter === p ? 'active' : ''}" data-action="analytics-filter" data-filter="${esc(p)}">${esc(p)} ${records.filter((r) => recPlatform(r) === p).length}</button>`).join('');
    const accountOptions = `<option value="all">全部账号</option>` + accountChoices.map((a) => {
      const n = byPlatFiltered.filter((r) => recAccountValue(r) === a.value).length;
      const label = (S.analyticsFilter === 'all' ? a.platform + ' · ' : '') + accountLabel(a.key) + `（${n}）`;
      return `<option value="${esc(a.value)}" ${S.analyticsAccountFilter === a.value ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('');
    const accountFilter = accountChoices.length ? `<select class="sel analytics-account-sel" id="analyticsAccountFilter" data-change="analytics-account-filter" aria-label="按账号筛选">${accountOptions}</select>` : '';

    const rows = filtered.map((r) => {
      const doc = r.docId ? findDoc(r.docId) : null;
      const draft = !doc && r.docId ? findDraft(r.docId) : null;
      const hasUrl = /^https?:\/\//i.test(r.url || '');
      const photos = photosOf(r);
      const cover = photos[0];
      return `<div class="table-row analytics-grid">
        <div class="an-title-cell">
          <div class="an-title-wrap">
            ${cover ? `<button class="an-cover" data-action="view-photo" data-kind="analytics" data-owner="${esc(r.id)}" data-photo="${esc(cover.id)}" title="查看作品照片"><img src="${cover.data}" alt="${esc(cover.name || '作品照片')}" loading="lazy">${photos.length > 1 ? `<span class="an-cover-n">${photos.length}</span>` : ''}</button>` : ''}
            <div class="an-title-body">
              <div class="strong an-title" title="${esc(r.title || '未命名作品')}">${esc(r.title || '未命名作品')}</div>
              ${doc ? `<button class="an-doc-link" data-action="open-doc" data-id="${esc(doc.id)}" title="打开关联的文案灵感">${ic('file')}<span>${esc(doc.title || '未命名文案')}</span></button>` : (draft ? `<button class="an-doc-link" data-action="open-draft" data-id="${esc(draft.id)}" title="打开关联的草稿">${ic('draft')}<span>${esc(draft.title || '未命名草稿')}（草稿箱）</span></button>` : (r.docId ? `<span class="an-doc-missing">原文案已删除</span>` : ''))}
              ${r.note ? `<div class="an-note" title="${esc(r.note)}">${esc(excerpt(r.note, 36))}</div>` : ''}
            </div>
          </div>
        </div>
        ${platformTagHtml(r.platform)}
        <span class="an-acct${recAccount(r) ? '' : ' unset'}" title="${recAccount(r) ? '账号：' + esc(recAccount(r)) : '未填写账号'}">${esc(recAccount(r) || '未填账号')}</span>
        <span class="muted an-date">${esc(r.publishDate || '—')}</span>
        <span class="an-num" data-label="播放/阅读">${fmtMetric(r.views)}</span>
        <span class="an-num" data-label="点赞">${fmtMetric(r.likes)}</span>
        <span class="an-num" data-label="评论">${fmtMetric(r.comments)}</span>
        <span class="an-num" data-label="收藏">${fmtMetric(r.saves)}</span>
        <span class="an-num an-rate" data-label="互动率">${fmtRate(interactionRate(r))}</span>
        <span class="ops">
          ${hasUrl ? `<a class="btn-sm-ghost" href="${esc(r.url)}" target="_blank" rel="noopener" title="打开作品链接">${ic('arrow')}</a>` : ''}
          <button class="btn-sm-ghost" data-action="edit-analytics" data-id="${esc(r.id)}" title="编辑发布记录">${ic('edit')}</button>
          <button class="btn-sm-ghost" data-action="del-analytics" data-id="${esc(r.id)}" title="删除发布记录">${ic('trash')}</button>
        </span>
      </div>`;
    }).join('');

    const listTitle = filtered.length === records.length ? `${records.length}` : `${filtered.length} / ${records.length}`;
    const emptyTitle = emptyAll ? '还没有发布记录' : (activeAccount ? '这个账号还没有记录' : '这个平台还没有记录');
    const emptyDesc = emptyAll ? '发布内容后，把平台、账号、日期和数据记下来，就能看到按平台和账号的汇总' : '切回全部账号或平台，或者记录一条新的发布数据';
    const listCard = `<div class="wb-card list-card analytics-list-card">
      <div class="list-head analytics-list-head">
        <h3>发布记录（${listTitle}）</h3>
        <div class="analytics-controls"><div class="copy-tabs analytics-tabs">${tabs}</div>${accountFilter}</div>
      </div>
      ${filtered.length ? `<div class="table-scroll">
        <div class="table-row head analytics-grid">
          <span>作品 / 关联文案</span><span>平台</span><span>账号</span><span>发布日期</span><span>播放/阅读</span><span>点赞</span><span>评论</span><span>收藏</span><span>互动率</span><span></span>
        </div>
        ${rows}
      </div>` : `<div class="empty" style="min-height:220px">${ic('chart')}<b>${emptyTitle}</b><span>${emptyDesc}</span>${emptyAll ? `<button class="btn-primary sm" data-action="new-analytics">${ic('plus')}记录发布内容</button>` : ''}</div>`}
    </div>`;

    $('#view').innerHTML = head + kpis + mid + listCard;
  }
  function openAnalyticsModal(id, opts = {}) {
    const rec = id ? findAnalytics(id) : null;
    const presetDoc = rec ? (rec.docId || '') : (opts.docId || '');
    const presetDocObj = presetDoc ? findDoc(presetDoc) : null;
    const docOptions = `<option value="">不关联文案灵感</option>` + sortedDocs().map((d) => `<option value="${esc(d.id)}" ${presetDoc === d.id ? 'selected' : ''}>${esc(d.title || '未命名')}（${esc(d.kind || '文案')}）</option>`).join('');
    const currentPlatform = rec ? (rec.platform || '其他') : '抖音';
    const platformOptions = PLATFORMS.map((p) => `<option value="${esc(p)}" ${currentPlatform === p ? 'selected' : ''}>${esc(p)}</option>`).join('');
    const titleVal = rec ? (rec.title || '') : (presetDocObj ? (presetDocObj.title || '') : '');
    const v = (k) => rec ? numVal(rec[k]) : 0;
    let modalPhotos = photosOf(rec).map((p) => Object.assign({}, p));

    openModal(`
      <div class="modal-head"><h3>${rec ? '编辑发布记录' : '记录发布内容'}</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <form id="analyticsForm" class="set-stack">
        <div class="form-grid">
          <div class="field full"><label>作品标题</label><input class="inp" id="anTitle" value="${esc(titleVal)}" placeholder="例如：行李箱广告 25s" autocomplete="off"></div>
          <div class="field"><label>发布平台</label><select class="sel" id="anPlatform">${platformOptions}</select></div>
          <div class="field"><label>发布账号</label><input class="inp" id="anAccount" list="anAccountList" value="${esc(rec ? (rec.account || '') : '')}" placeholder="例如：主号 / 生活号" maxlength="30" autocomplete="off"><datalist id="anAccountList"></datalist></div>
          <div class="field"><label>发布日期</label><input class="inp" id="anDate" type="date" value="${esc(rec ? (rec.publishDate || '') : todayISO())}"></div>
          <div class="field"><label>作品链接（可选）</label><input class="inp" id="anUrl" value="${esc(rec ? (rec.url || '') : '')}" placeholder="https://…" autocomplete="off"></div>
          <div class="field full"><label>关联文案灵感（可选）</label><select class="sel" id="anDoc">${docOptions}</select><span class="hint">关联后，这篇文案的编辑页会显示这条发布数据</span></div>
          <div class="field full"><label>作品照片（可选）</label>
            <div class="photo-edit-box">
              <div class="photo-list photo-list-edit" id="anPhotoList"></div>
              <button type="button" class="btn-outline sm" id="anAddPhotosBtn">${ic('image')}导入照片</button>
            </div>
          </div>
        </div>
        <div class="form-grid an-metrics">
          <div class="field"><label>播放 / 阅读</label><input class="inp" id="anViews" type="number" min="0" step="1" value="${v('views')}"></div>
          <div class="field"><label>点赞</label><input class="inp" id="anLikes" type="number" min="0" step="1" value="${v('likes')}"></div>
          <div class="field"><label>评论</label><input class="inp" id="anComments" type="number" min="0" step="1" value="${v('comments')}"></div>
          <div class="field"><label>收藏</label><input class="inp" id="anSaves" type="number" min="0" step="1" value="${v('saves')}"></div>
          <div class="field"><label>转发</label><input class="inp" id="anShares" type="number" min="0" step="1" value="${v('shares')}"></div>
          <div class="field"><label>涨粉</label><input class="inp" id="anFollowers" type="number" step="1" value="${v('followers')}"></div>
        </div>
        <div class="field"><label>复盘备注（可选）</label><textarea class="textarea" id="anNote" rows="2" placeholder="选题、封面、钩子、发布时间…哪些有用，下次怎么改">${esc(rec ? (rec.note || '') : '')}</textarea></div>
        <div class="modal-actions">
          <button type="button" class="btn-outline" data-close-modal>取消</button>
          <button type="submit" class="btn-primary">${rec ? '保存修改' : '保存记录'}</button>
        </div>
      </form>`, {
      wide: true,
      onMount(modal) {
        const titleEl = modal.querySelector('#anTitle');
        if (titleEl) titleEl.focus();
        const platformEl = modal.querySelector('#anPlatform');
        const accountList = modal.querySelector('#anAccountList');
        const fillAccountOptions = () => {
          const p = platformEl.value || '其他';
          const names = Array.from(new Set(S.ws.analytics.filter((r) => recPlatform(r) === p).map(recAccount).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'zh-CN'));
          accountList.innerHTML = names.map((n) => `<option value="${esc(n)}"></option>`).join('');
        };
        fillAccountOptions();
        platformEl.addEventListener('change', fillAccountOptions);
        const photoListEl = modal.querySelector('#anPhotoList');
        const renderModalPhotos = () => {
          photoListEl.innerHTML = modalPhotos.length
            ? modalPhotos.map((ph) => `<div class="photo-thumb">
                <button type="button" class="photo-open" data-photo-view="${esc(ph.id)}" title="查看照片"><img src="${ph.data}" alt="${esc(ph.name || '照片')}"></button>
                <button type="button" class="photo-remove" data-photo-remove="${esc(ph.id)}" title="移除照片">${ic('x')}</button>
              </div>`).join('')
            : `<span class="muted photo-empty-hint">还没有照片，可导入封面或作品截图</span>`;
        };
        renderModalPhotos();
        modal.querySelector('#anAddPhotosBtn').addEventListener('click', () => {
          pickPhotos((photos) => {
            modalPhotos = modalPhotos.concat(photos);
            renderModalPhotos();
            toast(`已导入 ${photos.length} 张照片`, 'ok');
          });
        });
        photoListEl.addEventListener('click', (e) => {
          const view = e.target.closest('[data-photo-view]');
          if (view) {
            const ph = modalPhotos.find((p) => p.id === view.dataset.photoView);
            if (ph) openPhotoLightbox(ph);
            return;
          }
          const rm = e.target.closest('[data-photo-remove]');
          if (rm) {
            modalPhotos = modalPhotos.filter((p) => p.id !== rm.dataset.photoRemove);
            renderModalPhotos();
          }
        });
        modal.querySelector('#analyticsForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = titleEl.value.trim();
          if (!title) { toast('先写作品标题', 'err'); titleEl.focus(); return; }
          const pickInt = (sel, allowNeg = false) => {
            const n = Math.trunc(Number(modal.querySelector(sel).value));
            if (!Number.isFinite(n)) return 0;
            return allowNeg ? n : Math.max(0, n);
          };
          let url = modal.querySelector('#anUrl').value.trim();
          if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
          const data = {
            title,
            platform: modal.querySelector('#anPlatform').value || '其他',
            account: modal.querySelector('#anAccount').value.trim(),
            publishDate: modal.querySelector('#anDate').value || todayISO(),
            url,
            docId: modal.querySelector('#anDoc').value || '',
            views: pickInt('#anViews'),
            likes: pickInt('#anLikes'),
            comments: pickInt('#anComments'),
            saves: pickInt('#anSaves'),
            shares: pickInt('#anShares'),
            followers: pickInt('#anFollowers', true),
            note: modal.querySelector('#anNote').value.trim(),
            photos: modalPhotos.map((p) => Object.assign({}, p))
          };
          if (rec) {
            Object.assign(rec, data);
            rec.updatedAt = nowIso();
          } else {
            S.ws.analytics.unshift(Object.assign({ id: uid('an'), createdAt: nowIso(), updatedAt: nowIso() }, data));
          }
          scheduleSave();
          closeModal();
          if (S.view === 'analytics') renderAnalytics(); else if (S.view === 'copy') renderCopy(); else renderView();
          toast(rec ? '发布记录已更新' : '发布记录已保存', 'ok');
        });
      }
    });
  }
  function deleteAnalytics(id) {
    const r = findAnalytics(id); if (!r) return;
    confirmDialog({
      title: '删除发布记录', message: `确定删除「${esc(r.title || '未命名作品')}」这条发布记录吗？`, okText: '删除',
      onOk() {
        S.ws.analytics = S.ws.analytics.filter((x) => x.id !== id);
        scheduleSave();
        if (S.view === 'analytics') renderAnalytics(); else if (S.view === 'copy') renderCopy(); else renderView();
        toast('发布记录已删除');
      }
    });
  }

/* ===================== 喘口气 · 解压角 ===================== */
  const BREATHE_ASSET_BASE = './assets/breathe/';
  const BREATHE_SOUNDS = [
    { key: 'rain', label: '雨声', name: '小雨落在窗台', icon: 'rain' },
    { key: 'fire', label: '壁炉', name: '柴火轻轻噼啪', icon: 'fire' },
    { key: 'cafe', label: '咖啡馆', name: '咖啡馆的低语', icon: 'cup' },
    { key: 'keyboard', label: '键盘声', name: '轻轻敲击键盘', icon: 'keyboard' },
    { key: 'wave', label: '海浪', name: '海浪慢慢拍岸', icon: 'wave' }
  ];
  const BREATHE_ACTIONS = [
    '把视线移到窗外，发 20 秒呆',
    '慢慢转一圈脖子，前后左右',
    '站起来伸个懒腰，踮踮脚',
    '喝两口水，看看远处',
    '搓热手掌，捂住眼睛 10 秒',
    '耸一下肩，再慢慢落下',
    '闭眼听 30 秒周围的声音',
    '深呼吸三次，呼气长一点',
    '只收一件桌上的小东西',
    '伸个懒腰，再走两步',
    '对着屏幕里的自己笑一下',
    '给自己倒一杯温水'
  ];
  const BREATHE_CYCLE = 14; // 4 秒吸气 + 4 秒停住 + 6 秒呼气
  const breatheAudio = { ctx: null, master: null, active: null, buffers: {} };

  function breatheVolumeGain(vol) {
    const v = clamp(Number(vol) || 0, 0, 100) / 100;
    return v * v * 1.05;
  }

  function breatheAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!breatheAudio.ctx) {
      try {
        breatheAudio.ctx = new AC();
        breatheAudio.master = breatheAudio.ctx.createGain();
        breatheAudio.master.gain.value = breatheVolumeGain(S.breathe.volume);
        breatheAudio.master.connect(breatheAudio.ctx.destination);
      } catch (_) {
        breatheAudio.ctx = null;
        breatheAudio.master = null;
        return null;
      }
    }
    return breatheAudio.ctx;
  }

  function breatheNoiseBuffer(ctx, kind) {
    if (breatheAudio.buffers[kind]) return breatheAudio.buffers[kind];
    const len = Math.floor(ctx.sampleRate * 4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (kind === 'white') {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } else if (kind === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
    }
    breatheAudio.buffers[kind] = buf;
    return buf;
  }

  function breatheBuildAmbient(ctx, key) {
    const nodes = [];
    const timers = [];
    let stopped = false;
    const later = (fn, ms) => {
      const id = setTimeout(() => { if (!stopped) fn(); }, ms);
      timers.push(id);
    };
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(breatheAudio.master);
    nodes.push(out);
    const addLoop = (kind, build) => {
      const src = ctx.createBufferSource();
      src.buffer = breatheNoiseBuffer(ctx, kind);
      src.loop = true;
      build(src);
      try { src.start(); } catch (_) {}
      nodes.push(src);
      return src;
    };
    const addLfo = (freq, depth, target, base) => {
      if (base != null) target.value = base;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = depth;
      osc.connect(g);
      g.connect(target);
      try { osc.start(); } catch (_) {}
      nodes.push(osc, g);
    };
    const chain = (...items) => { for (let i = 0; i < items.length - 1; i++) items[i].connect(items[i + 1]); return items[items.length - 1]; };

    if (key === 'fire') {
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      chain(g, lp, out);
      addLoop('brown', (s) => s.connect(g));
      addLfo(0.7, 0.05, g.gain, 0.24);
      out.gain.value = 0.85;
      const crackle = (delay) => {
        later(() => {
          try {
            const t = ctx.currentTime;
            const src = ctx.createBufferSource(); src.buffer = breatheNoiseBuffer(ctx, 'white');
            const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
            bp.frequency.value = 1300 + Math.random() * 1800; bp.Q.value = 1.3;
            const g2 = ctx.createGain();
            const amp = 0.05 + Math.random() * 0.10;
            g2.gain.setValueAtTime(0.0001, t);
            g2.gain.exponentialRampToValueAtTime(amp, t + 0.006);
            g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.045 + Math.random() * 0.04);
            chain(src, bp, g2, out);
            src.start(t, Math.random() * 3, 0.12);
            crackle(70 + Math.random() * 320);
          } catch (_) { /* ignore */ }
        }, delay);
      };
      crackle(140);
    } else if (key === 'cafe') {
      const g = ctx.createGain();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.65;
      chain(g, bp, out);
      addLoop('brown', (s) => s.connect(g));
      addLfo(0.22, 0.05, g.gain, 0.20);
      const g2 = ctx.createGain();
      const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 1200; bp2.Q.value = 0.8;
      chain(g2, bp2, out);
      addLoop('pink', (s) => s.connect(g2));
      addLfo(0.13, 0.025, g2.gain, 0.08);
      out.gain.value = 0.80;
    } else if (key === 'keyboard') {
      out.gain.value = 0.90;
      const room = ctx.createGain();
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      chain(room, lp, out);
      addLoop('pink', (s) => s.connect(room));
      addLfo(0.12, 0.012, room.gain, 0.04);
      const keyClick = () => {
        try {
          const t = ctx.currentTime;
          const src = ctx.createBufferSource(); src.buffer = breatheNoiseBuffer(ctx, 'white');
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
          bp.frequency.value = 1500 + Math.random() * 700; bp.Q.value = 1.1;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.10 + Math.random() * 0.04, t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
          chain(src, bp, g, out);
          src.start(t, Math.random() * 3, 0.05);
          const osc = ctx.createOscillator(); osc.type = 'sine';
          osc.frequency.setValueAtTime(175 + Math.random() * 30, t);
          osc.frequency.exponentialRampToValueAtTime(85, t + 0.035);
          const og = ctx.createGain();
          og.gain.setValueAtTime(0.0001, t);
          og.gain.exponentialRampToValueAtTime(0.075, t + 0.004);
          og.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          chain(osc, og, out);
          osc.start(t); osc.stop(t + 0.06);
        } catch (_) { /* ignore */ }
      };
      let cluster = 0;
      const typeTick = () => {
        if (stopped) return;
        keyClick();
        cluster += 1;
        if (cluster >= 3 + Math.floor(Math.random() * 4)) {
          cluster = 0;
          later(typeTick, 520 + Math.random() * 1100);
        } else {
          later(typeTick, 100 + Math.random() * 130);
        }
      };
      later(typeTick, 380);
    } else if (key === 'wave') {
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650;
      chain(g, lp, out);
      addLoop('white', (s) => s.connect(g));
      addLfo(0.10, 0.13, g.gain, 0.17);
      const g2 = ctx.createGain();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.5;
      chain(g2, bp, out);
      addLoop('white', (s) => s.connect(g2));
      addLfo(0.10, 0.05, g2.gain, 0.065);
      out.gain.value = 0.80;
    } else {
      // 雨声：细雨底噪 + 一层柔和的沙沙声
      const g = ctx.createGain();
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
      chain(g, hp, lp, out);
      addLoop('white', (s) => s.connect(g));
      addLfo(0.08, 0.03, g.gain, 0.17);
      const g2 = ctx.createGain();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.5;
      chain(g2, bp, out);
      addLoop('pink', (s) => s.connect(g2));
      addLfo(0.11, 0.025, g2.gain, 0.09);
      out.gain.value = 0.75;
    }

    return {
      stop() {
        stopped = true;
        timers.forEach((id) => clearTimeout(id));
        nodes.forEach((n) => {
          try { if (n.stop) n.stop(); } catch (_) {}
          try { n.disconnect(); } catch (_) {}
        });
      }
    };
  }

  function breatheStopAmbient(suspend) {
    if (breatheAudio.active) {
      try { breatheAudio.active.stop(); } catch (_) {}
      breatheAudio.active = null;
    }
    if (suspend && breatheAudio.ctx && breatheAudio.ctx.state === 'running') {
      try { breatheAudio.ctx.suspend(); } catch (_) {}
    }
  }

  function breatheStartAmbient() {
    const st = S.breathe;
    breatheStopAmbient(false);
    const ctx = breatheAudioCtx();
    if (!ctx) { st.audioPending = false; return; }
    try {
      breatheAudio.master.gain.cancelScheduledValues(ctx.currentTime);
      breatheAudio.master.gain.setTargetAtTime(breatheVolumeGain(st.volume), ctx.currentTime, 0.04);
    } catch (_) { breatheAudio.master.gain.value = breatheVolumeGain(st.volume); }
    try { breatheAudio.active = breatheBuildAmbient(ctx, st.sound || 'rain'); } catch (_) { breatheAudio.active = null; }
    const after = () => {
      st.audioPending = ctx.state !== 'running';
      if (S.view === 'breathe') breatheUpdateSoundUI();
    };
    if (ctx.state === 'suspended') {
      try {
        const p = ctx.resume();
        if (p && p.then) p.then(after).catch(() => {});
      } catch (_) {}
    }
    after();
  }

  function breatheAudioUnlock() {
    const st = S.breathe;
    if (S.view !== 'breathe' || !st.active) return;
    const ctx = breatheAudioCtx();
    if (!ctx || ctx.state !== 'suspended') return;
    try {
      const p = ctx.resume();
      if (p && p.then) p.then(() => {
        if (S.view !== 'breathe') return;
        st.audioPending = false;
        if (st.soundOn && !breatheAudio.active) breatheStartAmbient();
        breatheUpdateSoundUI();
      }).catch(() => {});
    } catch (_) {}
  }

  function breathePlayPop() {
    const ctx = breatheAudioCtx();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(460 + Math.random() * 70, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    } catch (_) { /* ignore */ }
  }

  function breathePhaseInfo(elapsed) {
    if (elapsed >= S.breathe.durationMin * 60) return { phase: 'done', label: '完成啦', dur: 0, left: 0, p: 1 };
    const t = elapsed % BREATHE_CYCLE;
    if (t < 4) return { phase: 'inhale', label: '慢慢吸气', dur: 4, left: 4 - t, p: t / 4 };
    if (t < 8) return { phase: 'hold', label: '轻轻停住', dur: 4, left: 8 - t, p: (t - 4) / 4 };
    return { phase: 'exhale', label: '慢慢呼气', dur: 6, left: 14 - t, p: (t - 8) / 6 };
  }

  function breatheBubbleLabel() {
    const n = S.breathe.popped.size;
    if (n <= 0) return '点一个泡泡，听听“啵”';
    if (n >= 50) return '一整张都捏完啦';
    return `已经“啵”了 ${n} 下`;
  }

  function breatheCurrentSound() {
    return BREATHE_SOUNDS.find((s) => s.key === S.breathe.sound) || BREATHE_SOUNDS[0];
  }

  function breatheUpdateSoundUI() {
    const st = S.breathe;
    const row = $('#breatheSoundRow');
    if (row) {
      $$('.breathe-sound-btn', row).forEach((b) => b.classList.toggle('on', !!st.soundOn && b.dataset.sound === st.sound));
    }
    const txt = $('#breatheNowText');
    if (txt) {
      const meta = breatheCurrentSound();
      txt.textContent = !st.soundOn ? '已静音 · 点一个声音播放' : (st.audioPending ? '点一下页面播放 · ' + meta.name : '正在播放 · ' + meta.name);
    }
    const card = $('#breatheSoundCard');
    if (card) card.classList.toggle('is-playing', !!st.soundOn && !st.audioPending && !!breatheAudio.active);
  }

  function breatheUpdateBubbleUI() {
    const el = $('#breatheBubbleCount');
    if (el) el.textContent = breatheBubbleLabel();
  }

  function breatheUpdateActionUI() {
    const el = $('#breatheActionText');
    if (!el) return;
    el.textContent = BREATHE_ACTIONS[S.breathe.actionIdx % BREATHE_ACTIONS.length] || BREATHE_ACTIONS[0];
    el.classList.remove('breathe-action-anim');
    void el.offsetWidth;
    el.classList.add('breathe-action-anim');
  }

  function breatheSyncControls() {
    const st = S.breathe;
    const btn = $('#breatheToggleBtn');
    if (btn) {
      let icon = 'b-play';
      let text = '开始';
      if (st.done) { icon = 'refresh'; text = '再来一轮'; }
      else if (st.running) { icon = 'b-pause'; text = '暂停'; }
      else if (st.elapsed > 0) { icon = 'b-play'; text = '继续'; }
      btn.innerHTML = `${ic(icon)}<span>${text}</span>`;
    }
    $$('.breathe-seg-btn').forEach((b) => b.classList.toggle('on', Number(b.dataset.min) === Number(st.durationMin)));
    const kicker = $('#breatheKicker');
    if (kicker) kicker.textContent = st.done ? '做得很好，休息一下' : (st.running ? '跟我一起呼吸' : '慢慢来，不着急');
    breatheUpdateSoundUI();
  }

  function breathePaintTimer(force) {
    const st = S.breathe;
    if (!st.active) return;
    const info = breathePhaseInfo(st.elapsed);
    const label = $('#breathePhaseLabel');
    const num = $('#breathePhaseNum');
    const unit = $('#breathePhaseUnit');
    const ring = $('#breatheRing');
    if (!ring) return;
    let deg = 0;
    let scale = 1;
    if (info.phase === 'done') {
      deg = 360; scale = 1;
    } else if (info.phase === 'inhale') {
      deg = info.p * 360; scale = 0.84 + 0.16 * info.p;
    } else if (info.phase === 'hold') {
      deg = 360; scale = 1;
    } else {
      deg = (1 - info.p) * 360; scale = 1 - 0.16 * info.p;
    }
    const styleKey = `${Math.round(deg)}|${scale.toFixed(3)}|${info.phase}|${Math.ceil(info.left)}`;
    if (!force && st._paintKey === styleKey) return;
    st._paintKey = styleKey;
    ring.style.setProperty('--deg', `${deg.toFixed(1)}deg`);
    ring.style.setProperty('--ring-scale', scale.toFixed(3));
    if (label) label.textContent = info.label;
    if (num) num.textContent = info.phase === 'done' ? '✓' : String(Math.max(1, Math.ceil(info.left)));
    if (unit) unit.textContent = info.phase === 'done' ? '这次呼吸' : '秒';
    $$('.breathe-step').forEach((el) => el.classList.toggle('on', info.phase !== 'done' && el.dataset.phase === info.phase));
  }

  function breatheLoop(ts) {
    const st = S.breathe;
    if (!st.active || S.view !== 'breathe' || !st.running) { st.raf = 0; return; }
    if (!st.lastTs) st.lastTs = ts;
    let dt = (ts - st.lastTs) / 1000;
    st.lastTs = ts;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.25) dt = 0.25;
    st.elapsed += dt;
    const total = st.durationMin * 60;
    if (st.elapsed >= total) {
      st.elapsed = total;
      st.done = true;
      st.running = false;
      st.lastTs = 0;
      st.raf = 0;
      breathePaintTimer(true);
      breatheSyncControls();
      toast('这一轮呼吸完成了，辛苦了', 'ok', 2200);
      return;
    }
    breathePaintTimer(false);
    st.raf = requestAnimationFrame(breatheLoop);
  }

  function breatheStartLoop() {
    const st = S.breathe;
    if (st.raf) cancelAnimationFrame(st.raf);
    st.lastTs = 0;
    st.raf = requestAnimationFrame(breatheLoop);
  }

  function breatheEnter() {
    const st = S.breathe;
    st.active = true;
    st.durationMin = (st.durationMin === 1 || st.durationMin === 3) ? st.durationMin : 3;
    st.sound = BREATHE_SOUNDS.some((s) => s.key === st.sound) ? st.sound : 'rain';
    st.volume = typeof st.volume === 'number' ? clamp(Math.round(st.volume), 0, 100) : 60;
    st.elapsed = 0;
    st.done = false;
    st.running = true;
    st.lastTs = 0;
    st._paintKey = '';
    st.popped = new Set();
    st.soundOn = true;
    st.audioPending = false;
    breatheStartAmbient();
    breatheStartLoop();
  }

  function breatheLeave() {
    const st = S.breathe;
    st.active = false;
    st.running = false;
    st.lastTs = 0;
    if (st.raf) cancelAnimationFrame(st.raf);
    st.raf = 0;
    breatheStopAmbient(true);
  }

  function breatheToggle() {
    const st = S.breathe;
    if (!st.active) return;
    if (st.done) {
      st.elapsed = 0; st.done = false; st.running = true; st.lastTs = 0; st._paintKey = '';
      breathePaintTimer(true);
      breatheSyncControls();
      breatheStartLoop();
      return;
    }
    if (st.running) {
      st.running = false;
      st.lastTs = 0;
      if (st.raf) cancelAnimationFrame(st.raf);
      st.raf = 0;
      breatheSyncControls();
    } else {
      st.running = true;
      st.lastTs = 0;
      breatheSyncControls();
      breatheStartLoop();
    }
  }

  function breatheSetDuration(min) {
    const st = S.breathe;
    if (min !== 1 && min !== 3) return;
    if (st.durationMin === min && !st.done) return;
    st.durationMin = min;
    st.elapsed = 0;
    st.done = false;
    st.running = true;
    st.lastTs = 0;
    st._paintKey = '';
    breathePaintTimer(true);
    breatheSyncControls();
    breatheStartLoop();
  }

  function breathePickSound(key) {
    const st = S.breathe;
    if (!BREATHE_SOUNDS.some((s) => s.key === key)) return;
    if (st.soundOn && st.sound === key) {
      st.soundOn = false;
      breatheStopAmbient(false);
      breatheUpdateSoundUI();
      return;
    }
    st.sound = key;
    st.soundOn = true;
    breatheStartAmbient();
    breatheUpdateSoundUI();
  }

  function breatheSetVolume(val) {
    const st = S.breathe;
    st.volume = clamp(Math.round(Number(val) || 0), 0, 100);
    const fill = $('#breatheVolFill');
    const dot = $('#breatheVolDot');
    const txt = $('#breatheVolText');
    if (fill) fill.style.width = st.volume + '%';
    if (dot) dot.style.left = st.volume + '%';
    if (txt) txt.textContent = st.volume + '%';
    if (breatheAudio.ctx && breatheAudio.master) {
      try { breatheAudio.master.gain.setTargetAtTime(breatheVolumeGain(st.volume), breatheAudio.ctx.currentTime, 0.04); } catch (_) {}
    }
  }

  function breathePopBubble(idx, el) {
    const st = S.breathe;
    const i = Number(idx);
    if (!Number.isInteger(i) || i < 0 || i >= 50 || st.popped.has(i)) return;
    st.popped.add(i);
    if (el) {
      el.classList.add('popped', 'pop-anim');
      el.setAttribute('aria-pressed', 'true');
      setTimeout(() => { if (el) el.classList.remove('pop-anim'); }, 280);
    }
    breathePlayPop();
    breatheUpdateBubbleUI();
  }

  function breatheRefreshBubbles() {
    S.breathe.popped = new Set();
    $$('.breathe-bubble').forEach((b) => {
      b.classList.remove('popped', 'pop-anim');
      b.setAttribute('aria-pressed', 'false');
    });
    breatheUpdateBubbleUI();
  }

  function breatheNextAction() {
    const st = S.breathe;
    st.actionIdx = (st.actionIdx + 1) % BREATHE_ACTIONS.length;
    breatheUpdateActionUI();
  }

  function breatheHeroCopyHtml(mobile) {
    const now = new Date();
    const hm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const tag = mobile ? '微休息' : '1 分钟微休息';
    const sub = mobile ? '不用完成什么，待一会儿就好。' : '不用完成什么，挑一件想做的，待一会儿就好。';
    return `<div class="breathe-hero-copy">
      <div class="breathe-eyebrow"><span class="breathe-time-chip">${ic('clock')}${hm} · 工作间隙</span><span class="breathe-tag-soft">${tag}</span></div>
      <h1>先停一下，<br>把肩膀放下来</h1>
      <p class="breathe-hero-sub">${sub}</p>
    </div>`;
  }

  function renderBreathe() {
    renderChrome();
    if (!S.breathe.active) breatheEnter();
    const st = S.breathe;
    const poppedCount = st.popped.size;
    const bubbles = Array.from({ length: 50 }, (_, i) => `<button type="button" class="breathe-bubble${st.popped.has(i) ? ' popped' : ''}" data-action="bubble-pop" data-idx="${i}" aria-label="泡泡 ${i + 1}" aria-pressed="${st.popped.has(i) ? 'true' : 'false'}"></button>`).join('');
    const soundBtns = BREATHE_SOUNDS.map((s) => `<button type="button" class="breathe-sound-btn${st.soundOn && st.sound === s.key ? ' on' : ''}" data-action="sound-pick" data-sound="${s.key}">${ic(s.icon)}<span>${s.label}</span></button>`).join('');
    const actionText = BREATHE_ACTIONS[st.actionIdx % BREATHE_ACTIONS.length] || BREATHE_ACTIONS[0];
    const logoHtml = `<div class="logo"><svg viewBox="0 0 24 24"><path d="M5 16.5 12 5l7 11.5"/><path d="M8.5 17h7"/></svg></div>`;

    $('#view').innerHTML = `<div class="breathe-page">
      <header class="breathe-mobile-top">
        ${logoHtml}
        <div class="breathe-mobile-title">喘口气</div>
        <span class="breathe-mobile-tag">1 分钟微休息</span>
        <button type="button" class="breathe-mobile-close" data-action="breathe-close" aria-label="关闭">${ic('x')}</button>
      </header>
      <div class="breathe-mobile-content">
        <section class="breathe-mobile-hero">
          <img src="${BREATHE_ASSET_BASE}nook_wide.jpg" alt="窗边解压角与小熊">
          <div class="breathe-mobile-veil"></div>
          ${breatheHeroCopyHtml(true)}
          <div class="breathe-speech">${ic('leaf')}我陪你发会儿呆～</div>
        </section>
        <div class="breathe-stage">
          <section class="breathe-scene">
            <img class="breathe-nook" src="${BREATHE_ASSET_BASE}nook.jpg" alt="窗边解压角与小熊">
            <div class="breathe-veil"></div>
            ${breatheHeroCopyHtml(false)}
            <div class="breathe-speech">${ic('leaf')}我陪你发会儿呆～</div>
            <div class="breathe-scene-note">${ic('leaf')}不记录 · 不提醒 · 不打卡，随时可以关掉</div>
          </section>
          <section class="breathe-tray">
            <div class="breathe-tray-head">
              <div class="breathe-tray-icon">${ic('wind')}</div>
              <div class="breathe-tray-name"><b>解压小抽屉</b><span>挑一件想做的，不用每样都来</span></div>
              <span class="breathe-tray-pill">${ic('clock')}1 分钟就够</span>
            </div>
            <div class="breathe-tray-body">
              <div class="breathe-tool-card breathe-card">
                <div class="breathe-ring-wrap">
                  <div class="breathe-ring-halo"></div>
                  <div class="breathe-ring-orbit"></div>
                  <div class="breathe-ring" id="breatheRing">
                    <div class="breathe-ring-inner">
                      <span class="breathe-ring-label" id="breathePhaseLabel">慢慢吸气</span>
                      <span class="breathe-ring-num" id="breathePhaseNum">4</span>
                      <span class="breathe-ring-unit" id="breathePhaseUnit">秒</span>
                    </div>
                  </div>
                </div>
                <div class="breathe-info">
                  <div class="breathe-kicker" id="breatheKicker">跟我一起呼吸</div>
                  <h3>把节奏慢下来</h3>
                  <div class="breathe-sub">4-4-6 呼吸 · 跟着圆圈慢慢来</div>
                  <div class="breathe-steps">
                    <span class="breathe-step on" data-phase="inhale">吸气 4</span>
                    <span class="breathe-step" data-phase="hold">停 4</span>
                    <span class="breathe-step" data-phase="exhale">呼气 6</span>
                  </div>
                  <div class="breathe-foot">
                    <div class="breathe-seg" role="group" aria-label="呼吸时长">
                      <button type="button" class="breathe-seg-btn${st.durationMin === 1 ? ' on' : ''}" data-action="breathe-duration" data-min="1">1 分钟</button>
                      <button type="button" class="breathe-seg-btn${st.durationMin === 3 ? ' on' : ''}" data-action="breathe-duration" data-min="3">3 分钟</button>
                    </div>
                    <button type="button" class="breathe-btn" id="breatheToggleBtn" data-action="breathe-toggle">${ic('b-pause')}<span>暂停</span></button>
                  </div>
                </div>
              </div>

              <div class="breathe-tool-card breathe-bubble-card">
                <div class="breathe-tool-head">
                  <div class="breathe-head-icon">${ic('bubble')}</div>
                  <b>捏泡泡纸</b>
                  <div class="breathe-head-count">
                    <em id="breatheBubbleCount">${breatheBubbleLabel()}</em>
                    <button type="button" class="breathe-mini-link" data-action="bubble-refresh">${ic('refresh')}换一张</button>
                  </div>
                </div>
                <div class="breathe-bubble-grid">${bubbles}</div>
              </div>

              <div class="breathe-tool-card breathe-sound-card${st.soundOn ? ' is-playing' : ''}" id="breatheSoundCard">
                <div class="breathe-tool-head">
                  <div class="breathe-head-icon">${ic('volume')}</div>
                  <b>听点动静</b>
                  <span class="breathe-now-playing"><i></i><span id="breatheNowText">正在播放 · 小雨落在窗台</span></span>
                </div>
                <div class="breathe-sound-row" id="breatheSoundRow">${soundBtns}</div>
                <div class="breathe-volume-row">
                  ${ic('volume')}
                  <div class="breathe-vol-track">
                    <div class="breathe-vol-fill" id="breatheVolFill" style="width:${st.volume}%"></div>
                    <div class="breathe-vol-dot" id="breatheVolDot" style="left:${st.volume}%"></div>
                    <input class="breathe-vol-range" id="breatheVolRange" type="range" min="0" max="100" step="1" value="${st.volume}" aria-label="音量">
                  </div>
                  <span class="breathe-vol-text" id="breatheVolText">${st.volume}%</span>
                </div>
              </div>

              <div class="breathe-tool-card breathe-action-card">
                <div class="breathe-action-icon">${ic('leaf')}</div>
                <div class="breathe-action-copy">
                  <div class="breathe-action-label">抽到一个 10 秒小动作</div>
                  <div class="breathe-action-text" id="breatheActionText">${esc(actionText)}</div>
                </div>
                <button type="button" class="breathe-action-btn" data-action="action-next">${ic('refresh')}换一个</button>
              </div>
            </div>
            <div class="breathe-tray-foot">${ic('leaf')}今天也可以，什么都不做。</div>
          </section>
        </div>
        <div class="breathe-mobile-foot">${ic('leaf')}今天也可以，什么都不做。</div>
      </div>
    </div>`;

    breatheSyncControls();
    breathePaintTimer(true);
    breatheUpdateBubbleUI();
    breatheUpdateSoundUI();
    if (st.running && !st.raf) breatheStartLoop();
  }

  /* ===================== 工时 ===================== */
  function renderTime() {
    renderChrome();
    const wk = weekInfo();
    const running = S.ws.time.running;
    const runningSec = running ? elapsedSeconds(running) : 0;
    const dayStart = wk.start.getTime(), dayEnd = wk.start.getTime() + 7 * 86400000;
    const weekSessions = S.ws.time.sessions
      .filter((s) => { const d = parseDate(s.startedAt); return d && d.getTime() >= dayStart && d.getTime() < dayEnd; })
      .sort((a, b) => (parseDate(b.startedAt) || 0) - (parseDate(a.startedAt) || 0));
    const projOptions = activeProjects().map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');

    const rows = weekSessions.map((s) => {
      const p = s.projectId ? findProject(s.projectId) : null;
      const sub = [p ? p.name : '', s.manual ? '手动补记' : '专注计时', fmtSessionTime(s.startedAt)].filter(Boolean).join(' · ');
      return `<div class="session-row">
        <span class="session-ic">${ic('clock')}</span>
        <div class="session-main"><div class="session-title">${esc(s.title || '专注')}</div><div class="session-sub">${esc(sub)}</div></div>
        <span class="session-dur">${fmtHM(s.seconds)}</span>
        <button class="btn-sm-ghost" data-action="del-session" data-id="${esc(s.id)}" title="删除这条记录">${ic('trash')}</button>
      </div>`;
    }).join('');

    $('#view').innerHTML = `
      <div class="page-head">
        <div><h2>工时</h2><p>专注计时会自动记到这里；忘记开计时也可以手动补一笔</p></div>
        <div class="actions">${running ? `<span class="run-state"><i class="dot green"></i>正在计时 ${fmtClock(runningSec)}</span>` : ''}</div>
      </div>
      <div class="time-top">
        <div class="wb-card week-summary">
          <div class="week-summary-head">
            <h3>本周专注</h3>
            <span class="muted" style="font-size:11.5px">周一至周日</span>
          </div>
          <div class="week-big">${fmtHours(wk.total)}<small>累计时长</small></div>
          <div class="week-chart-lg">${weekBarsHtml(wk, true)}</div>
        </div>
        <div class="wb-card manual-card">
          <h3>手动补一笔</h3>
          <div class="manual-grid">
            <input class="inp sm full" id="manualTitle" placeholder="做了什么（例如：剪行李箱广告音效）" autocomplete="off">
            <select class="sel sm" id="manualProject"><option value="">无项目</option>${projOptions}</select>
            <input class="inp sm" id="manualMinutes" type="number" min="1" step="5" value="60" title="分钟数">
            <input class="inp sm full" id="manualDate" type="date" value="${todayISO()}">
            <button class="btn-primary" data-action="add-manual-session">${ic('plus')}记入工时</button>
          </div>
          <div class="set-desc" style="margin-top:8px">分钟数；日期默认今天。</div>
        </div>
      </div>
      <div class="wb-card sessions-card">
        <div class="card-head"><h3>本周记录</h3><span class="muted" style="font-size:12px">${weekSessions.length} 条 · ${fmtHours(wk.total)}</span></div>
        ${rows ? `<div class="session-list">${rows}</div>` : `<div class="empty" style="min-height:170px">${ic('clock')}<b>本周还没有工时记录</b><span>在「今日」点开始专注，或者右上角手动补一笔</span></div>`}
      </div>`;
  }
  function addManualSession() {
    const titleEl = $('#manualTitle');
    const title = titleEl ? titleEl.value.trim() : '';
    const mins = Number(($('#manualMinutes') || {}).value) || 0;
    if (!title) { toast('先写做了什么', 'err'); titleEl && titleEl.focus(); return; }
    if (mins <= 0) { toast('分钟数要大于 0', 'err'); return; }
    const projectId = ($('#manualProject') || {}).value || '';
    const dateVal = ($('#manualDate') || {}).value || todayISO();
    const start = new Date(dateVal + 'T12:00:00');
    if (isNaN(start.getTime())) { toast('日期格式不对', 'err'); return; }
    const seconds = Math.round(mins * 60);
    const end = new Date(start.getTime() + seconds * 1000);
    S.ws.time.sessions.unshift({
      id: uid('s'), taskId: null, projectId: projectId || null, title, manual: true,
      startedAt: start.toISOString(), endedAt: end.toISOString(), seconds
    });
    scheduleSave();
    renderTime();
    toast(`已记入 ${fmtHM(seconds)}`, 'ok');
  }

  /* ===================== 客户报价 ===================== */
  function newQuoteModal() {
    openModal(`
      <div class="modal-head"><h3>新增报价</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <form id="quoteForm">
        <div class="form-grid">
          <div class="field"><label>客户</label><input class="inp" name="client" required placeholder="客户或店铺名" autocomplete="off"></div>
          <div class="field"><label>项目 / 需求</label><input class="inp" name="project" placeholder="例如：25s 行李箱动画" autocomplete="off"></div>
          <div class="field"><label>金额（元）</label><input class="inp" name="amount" type="number" min="0" step="1" placeholder="例如：3000"></div>
          <div class="field"><label>状态</label><select class="sel" name="status"><option value="待报价">待报价</option><option value="已发送">已发送</option><option value="已确认">已确认</option><option value="已放弃">已放弃</option></select></div>
          <div class="field full"><label>备注</label><input class="inp" name="note" placeholder="包含几次修改、付款方式等" autocomplete="off"></div>
        </div>
        <div class="modal-actions"><button type="button" class="btn-outline" data-close-modal>取消</button><button type="submit" class="btn-primary">保存报价</button></div>
      </form>`, {
      onMount(modal) {
        const form = modal.querySelector('#quoteForm'); form.querySelector('[name="client"]').focus();
        form.addEventListener('submit', (e) => {
          e.preventDefault(); const fd = new FormData(form);
          const client = String(fd.get('client') || '').trim(); if (!client) { toast('先写客户名', 'err'); return; }
          const t = nowIso();
          S.ws.quotes.unshift({ id: uid('q'), client, project: String(fd.get('project') || '').trim(), amount: Number(fd.get('amount')) || 0, status: String(fd.get('status') || '待报价'), note: String(fd.get('note') || '').trim(), createdAt: t, updatedAt: t });
          scheduleSave(); closeModal(); renderQuotes(); toast('报价已保存', 'ok');
        });
      }
    });
  }
  function renderQuotes() {
    renderChrome();
    const quotes = [...S.ws.quotes].sort((a, b) => (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0));
    const statuses = ['待报价', '已发送', '已确认', '已放弃'];
    const rows = quotes.map((q) => `<div class="table-row quotes-grid">
        <span class="strong q-client">${esc(q.client)}</span>
        <span class="ell q-project">${esc(q.project || '—')}</span>
        <span class="strong q-amount">${esc(fmtAmount(q.amount))}</span>
        <select class="mini-select q-status" data-change="quote-status" data-id="${esc(q.id)}">${statuses.map((s) => `<option value="${s}" ${q.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <span class="ell muted q-note">${esc(q.note || '—')}</span>
        <span class="ops"><button class="btn-sm-ghost" data-action="del-quote" data-id="${esc(q.id)}" title="删除">${ic('trash')}</button></span>
      </div>`).join('');
    $('#view').innerHTML = `
      <div class="page-head"><div><h2>客户报价</h2><p>报价、状态和备注放一起，避免聊着聊着就忘了</p></div><div class="actions"><button class="btn-primary" data-action="new-quote">${ic('plus')}新增报价</button></div></div>
      <div class="wb-card list-card">
        ${quotes.length ? `<div class="table-row head quotes-grid"><span>客户</span><span>项目 / 需求</span><span>金额</span><span>状态</span><span>备注</span><span></span></div>${rows}` : `<div class="empty" style="min-height:380px">${ic('wallet')}<b>还没有报价记录</b><span>先记下第一笔报价，状态可以直接在列表里改</span><button class="btn-primary sm" data-action="new-quote">${ic('plus')}新增报价</button></div>`}
      </div>`;
  }

  /* ===================== 素材库 ===================== */
  const ASSET_KIND_ORDER = ['图片', '视频', '音乐', '音效', '字体', '模板', '链接', '其他'];
  const ASSET_UPLOAD_LIMIT = 500 * 1024 * 1024;
  const assetExts = {
    image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif', 'heic'],
    video: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'],
    audio: ['mp3', 'wav', 'flac', 'aac', 'm4a', 'ogg'],
    font: ['ttf', 'otf', 'woff', 'woff2']
  };
  function guessAssetKind(file) {
    const t = String((file && file.type) || '').toLowerCase();
    const ext = String((file && file.name) || '').split('.').pop().toLowerCase();
    if (t.startsWith('image/') || assetExts.image.includes(ext)) return '图片';
    if (t.startsWith('video/') || assetExts.video.includes(ext)) return '视频';
    if (t.startsWith('audio/') || assetExts.audio.includes(ext)) return '音乐';
    if (assetExts.font.includes(ext)) return '字体';
    return '其他';
  }
  function assetFileUrl(a) { return a && a.storedName ? '/api/assets/file/' + encodeURIComponent(a.storedName) : ''; }
  function assetIsUrl(a) { return /^https?:\/\//i.test(String((a && a.path) || '').trim()); }
  function assetLocalAvailable(a) {
    if (!a || !a.storedName) return false;
    const myDevice = (S.config && S.config.device) || '';
    return !a.device || !myDevice || a.device === myDevice;
  }
  function assetMime(a) {
    const m = String((a && a.mime) || '').toLowerCase();
    if (m) return m;
    if (a.kind === '图片') return 'image/*';
    if (a.kind === '视频') return 'video/*';
    if (a.kind === '音乐' || a.kind === '音效') return 'audio/*';
    return '';
  }
  function assetPreviewType(a) {
    if (!a || assetIsUrl(a)) return '';
    if (a.storedName) {
      if (!assetLocalAvailable(a)) return '';
      const m = assetMime(a);
      if (m.startsWith('image/')) return 'image';
      if (m.startsWith('video/')) return 'video';
      if (m.startsWith('audio/')) return 'audio';
    }
    return '';
  }
  function assetSizeText(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(n < 1024 * 1024 * 10 ? 1 : 0) + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }

  function newAssetModal() {
    openModal(`
      <div class="modal-head"><h3>添加素材</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <form id="assetForm">
        <div class="form-grid">
          <div class="field"><label>名称</label><input class="inp" name="name" required placeholder="例如：免费可商用字体包" autocomplete="off"></div>
          <div class="field"><label>类型</label><select class="sel" name="kind"><option>图片</option><option>视频</option><option>音乐</option><option>音效</option><option>字体</option><option>模板</option><option>链接</option><option>其他</option></select></div>
          <div class="field full"><label>本机路径或网址</label><input class="inp" name="path" placeholder="D:\\素材\\字体 或 https://…" autocomplete="off"></div>
          <div class="field full"><label>备注</label><input class="inp" name="note" placeholder="授权范围、用途、注意事项" autocomplete="off"></div>
        </div>
        <div class="modal-actions"><button type="button" class="btn-outline" data-close-modal>取消</button><button type="submit" class="btn-primary">保存素材</button></div>
      </form>`, {
      onMount(modal) {
        const form = modal.querySelector('#assetForm'); form.querySelector('[name="name"]').focus();
        form.addEventListener('submit', (e) => {
          e.preventDefault(); const fd = new FormData(form);
          const name = String(fd.get('name') || '').trim(); if (!name) { toast('先写素材名称', 'err'); return; }
          S.ws.assets.unshift({ id: uid('a'), name, kind: String(fd.get('kind') || '其他'), path: String(fd.get('path') || '').trim(), note: String(fd.get('note') || '').trim(), createdAt: nowIso(), updatedAt: nowIso() });
          scheduleSave(); closeModal(); renderAssets(); toast('素材已保存', 'ok');
        });
      }
    });
  }

  function pickAssetFiles() {
    const input = document.createElement('input');
    input.type = 'file'; input.multiple = true; input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (files.length) uploadLocalAssetFiles(files);
    });
    input.click();
  }

  async function uploadLocalAssetFiles(files) {
    const list = Array.from(files || []);
    if (!list.length) return;
    const btn = $('[data-action="upload-asset"]');
    const originalHtml = btn ? btn.innerHTML : '';
    let ok = 0, failed = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (btn) btn.innerHTML = `${ic('upload')}上传中 ${i + 1}/${list.length}…`;
      if (f.size <= 0) { failed++; toast(`「${f.name}」是空文件，已跳过`, 'err', 3400); continue; }
      if (f.size > ASSET_UPLOAD_LIMIT) { failed++; toast(`「${f.name}」超过 500MB，已跳过`, 'err', 3800); continue; }
      try {
        const res = await api('/api/assets/upload?name=' + encodeURIComponent(f.name), {
          method: 'POST',
          headers: { 'Content-Type': f.type || 'application/octet-stream' },
          body: f
        });
        S.ws.assets.unshift({
          id: uid('a'),
          name: res.name || f.name,
          kind: guessAssetKind(f),
          path: res.path || '',
          note: '',
          createdAt: nowIso(),
          updatedAt: nowIso(),
          storedName: res.storedName,
          originalName: res.name || f.name,
          mime: res.mime || f.type || '',
          size: res.size || f.size,
          device: res.device || '',
          localOnly: true
        });
        ok++;
      } catch (e) {
        failed++;
        toast(`「${f.name}」上传失败：${e.message || '未知错误'}`, 'err', 4600);
      }
    }
    if (ok) scheduleSave(true);
    if (S.view === 'assets') renderAssets();
    else if (btn) btn.innerHTML = originalHtml;
    if (ok) toast(failed ? `已上传 ${ok} 个，${failed} 个失败` : `已上传 ${ok} 个素材到本机`, failed ? 'err' : 'ok');
  }

  async function assetLocalAction(id, kind) {
    const a = S.ws.assets.find((x) => x.id === id);
    if (!a) return;
    if (kind === 'open' && assetIsUrl(a)) { window.open(a.path, '_blank', 'noopener'); return; }
    try {
      await api(kind === 'open' ? '/api/assets/open' : '/api/assets/reveal', { method: 'POST', body: JSON.stringify({ id }) });
      toast(kind === 'open' ? '已用本机程序打开' : '已打开所在文件夹', 'ok', 1800);
    } catch (e) {
      toast(e.message || '操作失败', 'err', 3600);
    }
  }

  function openAssetMediaModal(a, type) {
    const url = assetFileUrl(a);
    const isVideo = type === 'video';
    const metaBits = [a.kind, assetSizeText(a.size), a.originalName || ''].filter(Boolean).map(esc).join(' · ');
    openModal(`
      <div class="modal-head"><h3>${esc(a.name)}</h3><button class="modal-close" data-close-modal>${ic('x')}</button></div>
      <div class="asset-preview-stage ${isVideo ? 'video' : 'audio'}">
        ${isVideo ? `<video class="asset-video" src="${esc(url)}" controls autoplay playsinline preload="metadata"></video>` : `<audio class="asset-audio" src="${esc(url)}" controls autoplay preload="metadata"></audio>`}
      </div>
      <div class="asset-preview-meta">${metaBits}</div>
      <div class="asset-preview-actions">
        <button class="btn-outline sm" data-action="open-asset" data-id="${esc(a.id)}">${ic('arrow')}用本机程序打开</button>
        <button class="btn-outline sm" data-action="reveal-asset" data-id="${esc(a.id)}">${ic('folder')}打开所在文件夹</button>
        <a class="btn-outline sm" href="${esc(url)}?download=1&amp;name=${encodeURIComponent(a.name || '素材')}" download>${ic('download')}下载</a>
      </div>`, { wide: true, cls: 'asset-preview-modal' });
  }

  function openAssetPreview(a) {
    if (!a) return;
    if (assetIsUrl(a)) { window.open(a.path, '_blank', 'noopener'); return; }
    if (a.storedName && !assetLocalAvailable(a)) { toast('这个文件在另一台电脑上传，本机没有保存', 'err', 3400); return; }
    const type = assetPreviewType(a);
    if (type === 'image') { openPhotoLightbox({ name: a.name, data: assetFileUrl(a) }); return; }
    if (type === 'video' || type === 'audio') { openAssetMediaModal(a, type); return; }
    if (a.storedName || (a.path && !assetIsUrl(a))) { assetLocalAction(a.id, 'open'); return; }
    toast('这个素材没有可预览的文件', '', 2400);
  }

  function renderAssets() {
    renderChrome();
    const all = [...S.ws.assets];
    const presentKinds = ASSET_KIND_ORDER.filter((k) => all.some((a) => (a.kind || '其他') === k));
    if (S.assetFilter !== 'all' && !presentKinds.includes(S.assetFilter)) S.assetFilter = 'all';
    const curFilter = S.assetFilter || 'all';
    const assets = curFilter === 'all' ? all : all.filter((a) => (a.kind || '其他') === curFilter);
    const tabs = presentKinds.length ? [`
      <button class="copy-tab ${curFilter === 'all' ? 'active' : ''}" data-action="asset-filter" data-filter="all">全部 <span class="asset-tab-count">${all.length}</span></button>
      ${presentKinds.map((k) => `<button class="copy-tab ${curFilter === k ? 'active' : ''}" data-action="asset-filter" data-filter="${esc(k)}">${esc(k)} <span class="asset-tab-count">${all.filter((a) => (a.kind || '其他') === k).length}</span></button>`).join('')}`].join('') : `<span class="asset-dir-hint">上传的文件保存在这台电脑的素材文件夹里</span>`;

    const rows = assets.map((a) => {
      const kind = a.kind || '其他';
      const isLocal = !!a.storedName;
      const available = isLocal && assetLocalAvailable(a);
      const mismatch = isLocal && !available;
      const type = assetPreviewType(a);
      const url = assetFileUrl(a);
      let thumbInner;
      if (type === 'image') thumbInner = `<img src="${esc(url)}" alt="" loading="lazy">`;
      else if (type === 'video') thumbInner = `<span class="asset-thumb-video"><video src="${esc(url)}" muted preload="metadata" playsinline></video><i class="asset-play">${ic('play')}</i></span>`;
      else {
        const iconName = kind === '图片' ? 'image' : kind === '视频' ? 'video' : (kind === '音乐' || kind === '音效') ? 'music' : kind === '字体' ? 'file' : kind === '链接' ? 'send' : 'folder';
        thumbInner = `<span class="asset-thumb-fallback">${ic(iconName)}</span>`;
      }
      const badge = isLocal ? (mismatch ? `<span class="asset-badge warn">另一台电脑上传 · 本机未保存</span>` : `<span class="asset-badge">仅本机</span>`) : '';
      const subText = isLocal ? [assetSizeText(a.size), a.originalName || a.name].filter(Boolean).join(' · ') : (a.path || '—');
      const canPreview = type === 'image' || type === 'video' || type === 'audio' || assetIsUrl(a) || isLocal || (a.path && !assetIsUrl(a));
      let primary = '';
      if (type === 'image') primary = `<button class="btn-sm-ghost asset-op-primary" data-action="preview-asset" data-id="${esc(a.id)}" title="预览图片">${ic('image')}预览</button>`;
      else if (type === 'video') primary = `<button class="btn-sm-ghost asset-op-primary" data-action="preview-asset" data-id="${esc(a.id)}" title="播放视频">${ic('play')}播放</button>`;
      else if (type === 'audio') primary = `<button class="btn-sm-ghost asset-op-primary" data-action="preview-asset" data-id="${esc(a.id)}" title="播放音频">${ic('music')}播放</button>`;
      else if (assetIsUrl(a)) primary = `<button class="btn-sm-ghost asset-op-primary" data-action="open-asset" data-id="${esc(a.id)}" title="打开网址">${ic('send')}打开</button>`;
      else if (!mismatch && (isLocal || a.path)) primary = `<button class="btn-sm-ghost asset-op-primary" data-action="open-asset" data-id="${esc(a.id)}" title="用本机默认程序打开">${ic('arrow')}打开</button>`;
      const revealBtn = !assetIsUrl(a) && !mismatch && (isLocal || a.path) ? `<button class="btn-sm-ghost" data-action="reveal-asset" data-id="${esc(a.id)}" title="打开所在文件夹">${ic('folder')}</button>` : '';
      const thumbBtn = `<button class="asset-thumb ${type ? 'media' : ''} ${mismatch ? 'missing' : ''}" data-action="preview-asset" data-id="${esc(a.id)}" title="${canPreview ? '点击预览' : ''}">${thumbInner}</button>`;
      return `<div class="asset-row">
        ${thumbBtn}
        <div class="asset-main">
          <div class="asset-title-line"><b class="asset-name ell">${esc(a.name)}</b><span class="asset-kind">${esc(kind)}</span>${badge}</div>
          <div class="asset-sub ell" title="${esc(isLocal ? (a.path || '') : (a.path || ''))}">${esc(subText)}</div>
          ${a.note ? `<div class="asset-note ell" title="${esc(a.note)}">${esc(a.note)}</div>` : ''}
        </div>
        <div class="asset-ops">
          ${primary}
          ${revealBtn}
          ${a.path ? `<button class="btn-sm-ghost" data-action="copy-asset-path" data-id="${esc(a.id)}" title="复制路径">${ic('copy')}</button>` : ''}
          <button class="btn-sm-ghost" data-action="del-asset" data-id="${esc(a.id)}" title="删除">${ic('trash')}</button>
        </div>
      </div>`;
    }).join('');

    const emptyAll = `<div class="empty" style="min-height:380px">${ic('folder')}<b>素材库是空的</b><span>${window.WB_STANDALONE ? '手机独立版可以记下素材路径或网址；大视频和文件请在电脑端上传' : '把图片、视频或文件上传到本机素材库，也可以记下本地路径或网址'}</span><div class="empty-actions"><button class="btn-primary sm" data-action="upload-asset">${ic('upload')}上传本地文件</button><button class="btn-outline sm" data-action="new-asset">${ic('plus')}添加素材</button></div></div>`;
    const emptyFilter = `<div class="empty" style="min-height:300px">${ic('folder')}<b>这个分类下还没有素材</b><span>切回「全部」看看${window.WB_STANDALONE ? '' : '，或者上传一个新的'}</span><button class="btn-primary sm" data-action="upload-asset">${ic('upload')}上传本地文件</button></div>`;

    $('#view').innerHTML = `
      <div class="page-head"><div><h2>素材库</h2><p>${window.WB_STANDALONE ? '记录素材的路径或网址；大视频和本机文件请在电脑端素材库上传和预览' : '上传本地图片、视频和文件，直接预览或用本机程序打开；也可以把文件拖进来，或记下素材路径'}</p></div><div class="actions"><button class="btn-outline" data-action="new-asset">${ic('plus')}添加素材</button><button class="btn-primary" data-action="upload-asset">${ic('upload')}上传本地文件</button></div></div>
      <div class="wb-card asset-card">
        <div class="asset-toolbar">
          <div class="copy-tabs asset-tabs">${tabs}</div>
          <button class="btn-sm-ghost asset-dir-btn" data-action="reveal-asset-dir" title="打开本机素材文件夹">${ic('folder')}本机素材文件夹</button>
        </div>
        <div class="asset-list">${all.length === 0 ? emptyAll : (assets.length === 0 ? emptyFilter : rows)}</div>
      </div>`;

    const card = $('#view .asset-card');
    if (card) {
      const hasFiles = (e) => !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
      card.addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); card.classList.add('drop-active'); } });
      card.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; card.classList.add('drop-active'); } });
      card.addEventListener('dragleave', (e) => { if (!e.relatedTarget || !card.contains(e.relatedTarget)) card.classList.remove('drop-active'); });
      card.addEventListener('drop', (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        card.classList.remove('drop-active');
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length) uploadLocalAssetFiles(files);
      });
    }
  }

  /* ===================== 归档 ===================== */
  function renderArchive() {
    renderChrome();
    const archived = S.ws.projects.filter((p) => p.archived).sort((a, b) => (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0));
    const rows = archived.map((p) => `<div class="table-row archive-grid">
        <span class="strong arc-name">${esc(p.name)}</span>
        <span class="muted arc-stage">${esc(p.stage || '—')}</span>
        <span class="muted arc-progress">${clamp(Number(p.progress) || 0, 0, 100)}%</span>
        <span class="ell muted arc-next">${esc(p.nextStep || '—')}</span>
        <span class="ops"><button class="btn-outline sm" data-action="restore-project" data-id="${esc(p.id)}" style="height:28px;padding:0 9px;font-size:11.5px">恢复</button><button class="btn-sm-ghost" data-action="delete-project" data-id="${esc(p.id)}" title="删除">${ic('trash')}</button></span>
      </div>`).join('');
    $('#view').innerHTML = `
      <div class="page-head"><div><h2>归档</h2><p>已经交付或暂停的项目会收在这里，随时可以恢复</p></div></div>
      <div class="wb-card list-card">
        ${archived.length ? `<div class="table-row head archive-grid"><span>项目</span><span>阶段</span><span>进度</span><span>下一步</span><span></span></div>${rows}` : `<div class="empty" style="min-height:380px">${ic('archive')}<b>还没有归档的项目</b><span>在「项目」里点归档，项目就会出现在这里</span></div>`}
      </div>`;
  }

  /* ===================== 知夏 ===================== */
  function buildContext() {
    const ws = S.ws;
    const open = sortedOpenTasks();
    const focus = getFocusTask();
    const active = activeProjects();
    const docs = sortedDocs().slice(0, 5);
    const lines = [];
    lines.push(`工作台：${ws.meta.workspaceName || '一人工作室'}`);
    lines.push(`今天：${fullDateLabel()}`);
    const todayPlans = schedulesOn(todayISO());
    lines.push(`今日行程（${todayPlans.length} 项）：`);
    if (todayPlans.length) todayPlans.forEach((s) => lines.push(`- ${s.time || '全天'} ${s.title}${s.done ? '（已完成）' : ''}`));
    else lines.push('- （无）');
    const r = ws.time.running;
    if (r) lines.push(`正在计时：${r.title}（已 ${fmtHM(elapsedSeconds(r))}）`);
    lines.push(`待办（未完成 ${open.length} 件）：`);
    if (open.length) open.slice(0, 10).forEach((t) => {
      const p = t.projectId ? findProject(t.projectId) : null;
      lines.push(`- ${t.title}${p ? '｜项目：' + p.name : ''}｜截止：${dueInfo(t.dueAt).text}${focus && t.id === focus.id ? '｜当前重点' : ''}${t.priority ? '｜优先' : ''}`);
      const subs = childTasksOf(t.id);
      if (subs.length) lines.push(`  · 子任务（${subs.filter((k) => k.done).length}/${subs.length}）：${subs.map((k) => (k.done ? '✓ ' : '□ ') + k.title).join('；')}`);
    }); else lines.push('- （无）');
    const openIssues = (ws.issues || []).filter((q) => !q.done)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || (parseDate(a.createdAt) || 0) - (parseDate(b.createdAt) || 0));
    lines.push(`今日疑难（未解决 ${openIssues.length} 条）：`);
    if (openIssues.length) openIssues.slice(0, 8).forEach((q) => {
      const qd = issueDayLabel(q);
      lines.push(`- ${q.title}${q.blocker ? '｜卡在：' + q.blocker : ''}${q.nextStep ? '｜下一步：' + q.nextStep : ''}${qd ? '｜' + qd : ''}`);
    }); else lines.push('- （无）');
    lines.push(`项目（${active.length} 个）：`);
    if (active.length) active.slice(0, 8).forEach((p) => {
      lines.push(`- ${p.name}${p.priority ? '｜优先' : ''}｜${p.stage || '未设阶段'}｜${p.nextStep || '未写下一步'}｜进度 ${clamp(Number(p.progress) || 0, 0, 100)}%${p.waitingFor ? '｜' + p.waitingFor : ''}${p.deadline ? '｜截止 ' + p.deadline : ''}`);
    }); else lines.push('- （无）');
    lines.push(`最近的文案与灵感：`);
    if (docs.length) docs.forEach((d) => lines.push(`- 《${d.title || '未命名'}》（${d.kind || '文案'}）：${excerpt(d.content, 70)}`));
    else lines.push('- （无）');
    const drafts = sortedDrafts().slice(0, 3);
    lines.push(`草稿箱（${S.ws.drafts.length} 篇）：`);
    if (drafts.length) drafts.forEach((d) => lines.push(`- 《${d.title || '未命名草稿'}》：${excerpt(d.content, 70)}`));
    else lines.push('- （无）');
    const pubs = sortedAnalytics();
    const pubO = analyticsOverview(pubs);
    lines.push(`已发布内容数据（${pubs.length} 条，覆盖 ${pubO.platformCount} 个平台 / ${pubO.accountCount} 个账号）：`);
    if (pubs.length) {
      lines.push(`- 汇总：总播放/阅读 ${fmtMetric(pubO.views)}，总互动 ${fmtMetric(pubO.interactions)}，互动率 ${fmtRate(pubO.rate)}`);
      const pubGroups = new Map();
      pubs.forEach((r) => {
        const k = `${recPlatform(r)} / ${recAccount(r) || '未填账号'}`;
        let g = pubGroups.get(k);
        if (!g) { g = { count: 0, views: 0, interactions: 0 }; pubGroups.set(k, g); }
        g.count += 1; g.views += numVal(r.views); g.interactions += numVal(r.likes) + numVal(r.comments) + numVal(r.saves) + numVal(r.shares);
      });
      if (pubGroups.size) lines.push(`- 分平台账号：${Array.from(pubGroups.entries()).slice(0, 10).map(([k, g]) => `${k} ${g.count} 条，播放 ${fmtMetric(g.views)}，互动率 ${fmtRate(g.views ? g.interactions / g.views * 100 : 0)}`).join('；')}`);
      pubs.slice(0, 4).forEach((r) => {
        const linked = r.docId ? findDoc(r.docId) : null;
        lines.push(`- ${recPlatform(r)}${recAccount(r) ? ' · @' + recAccount(r) : ' · 未填账号'}《${r.title || '未命名作品'}》${r.publishDate || ''}：播放 ${fmtMetric(r.views)}，赞 ${fmtMetric(r.likes)}，评 ${fmtMetric(r.comments)}，藏 ${fmtMetric(r.saves)}，互动率 ${fmtRate(interactionRate(r))}${linked ? `，关联文案《${linked.title || '未命名'}》` : ''}`);
      });
    } else lines.push('- （无）');
    const wk = weekInfo();
    lines.push(`本周专注：${fmtHours(wk.total)}`);
    return lines.join('\n').slice(0, 6000);
  }
  function renderChat() {
    renderChrome();
    const msgs = S.ws.ai.messages || [];
    const msgHtml = msgs.length ? msgs.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : 'assistant'}"><div class="msg-bubble">${esc(m.content || '')}</div></div>`).join('')
      : `<div class="chat-empty">${ic('sparkles')}<b>我是知夏，只在这一个入口</b>我看得到你的今日待办、今日行程、项目进度、草稿、文案和发布数据。今天想先聊哪一件？</div>`;
    const typing = S.chatBusy ? `<div class="msg assistant typing"><div class="msg-bubble">整理工作台信息，想一下…</div></div>` : '';
    $('#view').innerHTML = `
      <div class="page-head">
        <div><h2>知夏</h2><p>只在这个入口；每次提问会带上当前工作台摘要</p></div>
        <div class="actions"><button class="btn-outline" data-action="chat-clear">${ic('trash')}清空对话</button></div>
      </div>
      <div class="wb-card chat-card">
        <div class="chat-top">
          <h3>${ic('sparkles')}工作台上下文已接入</h3>
          <div class="chat-tools"><span class="muted" style="font-size:11.5px">${(S.ws.ai.messages || []).length} 条消息</span></div>
        </div>
        <div class="chat-msgs" id="chatMsgs">${msgHtml}${typing}</div>
        <div class="chat-quick">
          <button data-action="chat-quick" data-text="今天先做什么？只列 3 件。">今天先做什么</button>
          <button data-action="chat-quick" data-text="帮我检查一下项目进度，哪个卡住了？">看项目进度</button>
          <button data-action="chat-quick" data-text="根据我最近的文案，给我 3 个抖音标题。">给 3 个标题</button>
        </div>
        <div class="chat-input-row">
          <textarea id="chatDraft" rows="1" placeholder="问知夏，比如今天先做什么">${esc(S.chatDraft || '')}</textarea>
          <button class="btn-primary" data-action="chat-send" ${S.chatBusy ? 'disabled' : ''}>${ic('send')}发送</button>
        </div>
      </div>`;
    const box = $('#chatMsgs'); if (box) box.scrollTop = box.scrollHeight;
  }
  async function sendChat(text) {
    if (S.chatBusy) return;
    const ta = $('#chatDraft');
    const msg = (typeof text === 'string' ? text : (ta ? ta.value : '')).trim();
    if (!msg) { toast('先说点什么', 'err'); return; }
    if (!S.config || !S.config.hasKey) { showAiKeyModal(); return; }
    S.ws.ai.messages.push({ role: 'user', content: msg, ts: nowIso() });
    S.ws.ai.messages = S.ws.ai.messages.slice(-40);
    S.chatDraft = '';
    S.chatBusy = true;
    renderChat();
    try {
      const payload = {
        messages: S.ws.ai.messages.filter((m) => m.role === 'user' || m.role === 'assistant').slice(-16).map((m) => ({ role: m.role, content: m.content })),
        context: buildContext()
      };
      const res = await api('/api/ai/chat', { method: 'POST', body: JSON.stringify(payload) });
      S.ws.ai.messages.push({ role: 'assistant', content: res.reply, ts: nowIso() });
      S.ws.ai.messages = S.ws.ai.messages.slice(-40);
      scheduleSave();
    } catch (e) {
      toast(e.message || '知夏暂时没回应', 'err', 4500);
    }
    S.chatBusy = false;
    if (S.view === 'zhixia') renderChat();
  }

  /* ===================== 设置 ===================== */
  function renderSettings() {
    renderChrome();
    const cfg = S.config || {};
    const sync = Object.assign({}, cfg.sync || {}, S.sync || {});
    const wsName = S.ws.meta.workspaceName || '一人工作室';
    $('#view').innerHTML = `
      <div class="page-head"><div><h2>设置</h2><p>${window.WB_STANDALONE ? '手机独立版的数据、GitHub 同步与备份' : '工作台数据、AI 接口和多电脑同步都收在这里'}</p></div></div>
      <div class="settings-grid">
        <div class="wb-card set-card">
          <h3>${ic('archive')}工作台与本地数据</h3>
          <div class="set-stack">
            <div class="field"><label>工作台名称</label>
              <div style="display:flex;gap:8px"><input class="inp" id="setName" value="${esc(wsName)}" placeholder="一人工作室"><button class="btn-primary" data-action="save-name" style="height:36px;flex:none">保存名称</button></div>
              ${window.WB_STANDALONE ? '<span class="hint">这个名字用于电脑端工作台；手机端固定显示 WorkSpace。</span>' : ''}
            </div>
            <div class="field"><label>数据文件位置</label><div class="code-path" id="dataPath">${esc(cfg.dataPath || '')}</div>
              <span class="hint">所有内容都写在这一个 JSON 里；每次保存自动留本地快照（在 data/backups，最多 12 份）。</span></div>
            <div class="divider"></div>
            <div class="set-row"><span class="set-desc">换电脑或备份时，导出这个 JSON 即可。</span><div style="display:flex;gap:6px"><button class="btn-outline" data-action="export-data">${ic('download')}导出数据</button><button class="btn-outline" data-action="import-data">${ic('upload')}导入数据</button></div></div>
            <div class="set-row"><span class="set-desc">想先看看工作台装满时的样子，可以载入示例（会覆盖当前内容）。</span><button class="btn-outline" data-action="load-sample">载入示例数据</button></div>
            <div class="set-row"><span class="set-desc">清空所有待办、项目、草稿、文案、发布记录、日历行程和工时，回到空白状态。</span><button class="btn-danger" data-action="reset-workspace">${ic('trash')}清空工作台</button></div>
            <input type="file" id="importFile" accept="application/json,.json" style="display:none">
          </div>
        </div>

        <div class="wb-card set-card">
          <h3>${ic('sparkles')}AI 接口</h3>
          <div class="set-stack">
            <div class="set-row"><span class="set-desc">用于「AI 美化」和「知夏」。</span><span class="key-state ${cfg.hasKey ? '' : 'off'}">${cfg.hasKey ? '已配置 Key' : '未配置 Key'}</span></div>
            <div class="field"><label>DeepSeek API Key</label><input class="inp" id="setApiKey" type="password" placeholder="${cfg.hasKey ? '已保存，填写新 Key 可替换' : 'sk-…'}" autocomplete="off"></div>
            <div class="form-grid">
              <div class="field"><label>模型</label><input class="inp" id="setModel" value="${esc(cfg.model || 'deepseek-chat')}" autocomplete="off"></div>
              <div class="field"><label>接口地址</label><input class="inp" id="setBaseUrl" value="${esc(cfg.baseUrl || 'https://api.deepseek.com')}" autocomplete="off"></div>
            </div>
            <span class="hint">Key 只保存在本机 <code>data/config.json</code>，不写进工作台数据，也不会跟着同步走。</span>
            <div class="set-row"><span class="set-desc">改完后立即生效，不用重启。</span><div style="display:flex;gap:6px">${cfg.hasKey ? `<button class="btn-outline" data-action="clear-ai-key">清除 Key</button>` : ''}<button class="btn-primary" data-action="save-ai">保存 AI 设置</button></div></div>
          </div>
        </div>

        <div class="wb-card set-card wide">
          <h3 style="justify-content:space-between"><span style="display:flex;align-items:center;gap:6px">${ic('folder')}多电脑同步 <span class="muted" style="font-weight:400;font-size:11.5px">· GitHub 私有仓库（方案 A）</span></span><span class="key-state ${syncStateMeta(sync).cls}" id="syncStateChip">${syncStateMeta(sync).label}</span></h3>
          <div class="set-stack">
            <div class="form-grid sync-grid">
              <div class="field"><label>仓库（用户名/仓库名）</label><input class="inp" id="setSyncRepo" value="${esc(sync.repo || '')}" placeholder="yourname/studio-workbench-data" autocomplete="off"></div>
              <div class="field"><label>分支</label><input class="inp" id="setSyncBranch" value="${esc(sync.branch || 'main')}" placeholder="main" autocomplete="off"></div>
              <div class="field"><label>远端文件路径</label><input class="inp" id="setSyncPath" value="${esc(sync.path || 'workspace.json')}" placeholder="workspace.json" autocomplete="off"></div>
            </div>
            <div class="field"><label>GitHub Fine-grained Token</label>
              <input class="inp" id="setSyncToken" type="password" placeholder="${sync.hasToken ? '已保存在本机，留空表示不修改' : 'github_pat_…'}" autocomplete="off">
              <span class="hint">只保存在本机 <code>data/config.json</code>，不会写进仓库。建议只授权这一个<b>私有仓库</b>的 <b>Contents: Read and write</b> 权限。</span>
            </div>
            <div class="set-row">
              <label class="sync-toggle"><input type="checkbox" id="setSyncEnabled" ${(sync.enabled || (!sync.hasToken && !sync.repo)) ? 'checked' : ''}><span>启用自动同步（打开先拉取，停手约 3 秒自动推送）</span></label>
              <div style="display:flex;gap:6px;align-items:center">
                ${sync.hasToken ? `<button class="btn-danger" data-action="clear-sync-token">${ic('trash')}清除 Token</button>` : ''}
                <button class="btn-outline" data-action="sync-now" ${sync.configured && !S.syncBusy ? '' : 'disabled'}>${ic('download')}立即同步</button>
                <button class="btn-primary" data-action="save-sync">保存并测试</button>
              </div>
            </div>
            <div class="sync-status-line" id="syncStatusLine">
              <i class="dot ${syncStateMeta(sync).dot}" id="syncCardDot"></i>
              <span id="syncStateMsg">${esc(sync.message || '尚未配置同步')}</span>
              <span class="muted" id="syncLastTime">${sync.lastSyncAt ? '上次同步：' + esc(fmtUpdate(sync.lastSyncAt)) : ''}</span>
            </div>
            <div class="set-desc" style="color:var(--text2);line-height:1.8">
              <b>同步范围：</b>待办、项目、草稿、文案、发布记录、日历行程、工时、报价、素材记录和知夏对话；草稿/文案/发布记录里导入的照片会跟随记录一起保存和同步。素材库上传的图片、视频和文件只保存在本机 data/uploads/assets，不会同步到另一台电脑；DeepSeek Key、GitHub Token 和窗口设置只留在本机。<br>
              <b>冲突处理：</b>每条记录按更新时间合并，删除不会被另一台电脑“复活”；拿不准的保留到 <code>data/sync-conflicts/</code>，不静默丢内容。<br>
              <b>离线与失败：</b>断网时照常写本机，恢复后自动补传；出错会在左下角提示原因并自动重试。设备：${esc(cfg.device || '')} · v${esc(cfg.appVersion || '1.1')}
            </div>
          </div>
        </div>

        <div class="wb-card set-card wide">
          <h3>${ic('file')}手机版与局域网访问</h3>
          <div class="set-stack">
            ${cfg.lanAccess
              ? ((cfg.lanUrls && cfg.lanUrls.length)
                ? `<div class="field"><label>同一 Wi-Fi 下，用手机浏览器打开</label>${cfg.lanUrls.map((u) => `<div class="lan-url-row"><div class="code-path">${esc(u)}</div><button class="btn-outline sm" data-action="copy-text" data-text="${esc(u)}">${ic('copy')}复制</button></div>`).join('')}<span class="hint">电脑上的工作台程序要保持运行，手机和电脑连接同一个 Wi-Fi；打开后就是手机版页面，和电脑共用同一份数据。</span></div>`
                : `<div class="set-desc" style="color:var(--text2);line-height:1.8">已开启局域网监听，但暂时没找到局域网 IP，请检查电脑的网络连接。</div>`)
              : `<div class="set-desc" style="color:var(--text2);line-height:1.8">现在只允许这台电脑本机打开。要让手机访问，请关闭工作台后用带 <code>--lan</code> 的方式启动（双击桌面的「一人工作室工作台（手机访问）」快捷方式）；首次启动 Windows 防火墙弹窗时选「允许专用网络」。手机和电脑要在同一个 Wi-Fi，只在可信的家里 / 工作室网络使用。</div>`}
            <div class="set-desc">手机版包含今日、日历、项目、草稿箱、文案灵感、数据分析、工时、客户报价、素材库、归档、知夏和设置；桌面端布局保持不变。</div>
          </div>
        </div>
      </div>`;
    const f = $('#importFile');
    if (f) f.addEventListener('change', handleImportFile);
    enhanceStandaloneSettings();
  }
  function enhanceStandaloneSettings() {
    if (!window.WB_STANDALONE) return;
    const view = $('#view');
    if (!view) return;
    const cards = Array.from(view.querySelectorAll('.set-card'));
    cards.forEach((card) => {
      const h3 = card.querySelector('h3');
      const title = h3 ? (h3.textContent || '') : '';
      if (title.includes('AI 接口')) { card.remove(); return; }
      if (title.includes('手机版与局域网访问')) {
        const stack = card.querySelector('.set-stack');
        if (h3) h3.innerHTML = `${ic('grid')}手机独立版`;
        if (stack) stack.innerHTML = `
          <div class="set-desc" style="color:var(--text2);line-height:1.8">
            <b>这是什么：</b>手机独立版是一个纯网页 PWA，直接读写 GitHub 私有仓库里的 <code>workspace.json</code>，不要求手机和电脑在同一个 Wi-Fi，电脑关机也能打开。可以把本页「添加到主屏幕」，用起来和 App 一样。<br>
            <b>可以做什么：</b>今日、日历、目标、项目、草稿箱、文案灵感、数据分析、工时、客户报价、归档；草稿 / 文案 / 发布记录里选的图片会压缩后跟随记录一起同步。<br>
            <b>不支持什么：</b>素材库大视频和本地文件上传（只保留路径 / 网址记录）；打开电脑本机文件；知夏和 AI 美化。这些仍然在电脑端工作台使用。<br>
            <b>存储位置：</b>Token 只保存在这台手机的浏览器里；数据缓存存在本机 IndexedDB；不经过第三方服务器。前端页面代码放在公开仓库，里面没有任何业务数据。
          </div>`;
        return;
      }
      if (title.includes('工作台与本地数据')) {
        const pathField = card.querySelector('#dataPath');
        const field = pathField ? pathField.closest('.field') : null;
        if (field) {
          const lab = field.querySelector('label'); if (lab) lab.textContent = '数据来源';
          const hint = field.querySelector('.hint'); if (hint) hint.textContent = '工作台内容保存在 GitHub 私有仓库的这个 JSON 文件里；手机每次改动先写入本机缓存，再自动推送。';
        }
        const sampleBtn = card.querySelector('[data-action="load-sample"]');
        if (sampleBtn) { const row = sampleBtn.closest('.set-row'); if (row) row.remove(); }
        const exportHint = card.querySelector('[data-action="export-data"]');
        if (exportHint) { const row = exportHint.closest('.set-row'); const desc = row && row.querySelector('.set-desc'); if (desc) desc.textContent = '备份或换手机时，导出这个 JSON 即可。'; }
        return;
      }
      if (title.includes('多电脑同步')) {
        if (h3) {
          const head = h3.querySelector('span');
          if (head) head.innerHTML = `${ic('folder')}GitHub 同步 <span class="muted" style="font-weight:400;font-size:11.5px">· 独立手机版直接连接</span>`;
        }
        const tokenInput = card.querySelector('#setSyncToken');
        if (tokenInput) {
          tokenInput.placeholder = syncTokenPlaceholder(card);
          const hint = tokenInput.parentElement && tokenInput.parentElement.querySelector('.hint');
          if (hint) hint.innerHTML = 'Token 只保存在这台手机的浏览器里，不会写进仓库。建议只授权私有仓库的 <b>Contents: Read and write</b> 权限。';
        }
        const desc = card.querySelector('.set-desc');
        if (desc) desc.innerHTML = `<b>同步范围：</b>待办（含子任务分支）、今日疑难、目标、项目、草稿、文案、发布记录、日历行程、工时、报价、素材记录和知夏对话；草稿 / 文案 / 发布记录里的照片随记录一起同步。素材库上传的大文件只存在电脑上，手机上只能看到记录。<br><b>冲突处理：</b>每条记录按更新时间合并，删除不会被另一台设备“复活”；拿不准的保留到手机本地冲突备份里，不静默丢内容。<br><b>离线与失败：</b>断网时照常写本机缓存，恢复后自动补传；同步失败会在右上角云图标显示状态。设备：${esc((S.config && S.config.device) || '手机独立版')} · v${esc((S.config && S.config.appVersion) || '1.0.0')}`;
      }
    });
  }
  function syncTokenPlaceholder(card) {
    const s = S.sync || (S.config && S.config.sync) || {};
    return s.hasToken ? '已保存在这台手机，留空表示不修改' : 'github_pat_…';
  }
  function updateSyncSettingsStatus() {
    if (S.view !== 'settings' || !$('#syncStateChip')) return;
    const sync = Object.assign({}, (S.config && S.config.sync) || {}, S.sync || {});
    const meta = syncStateMeta(sync);
    const chip = $('#syncStateChip'); chip.textContent = meta.label; chip.className = 'key-state ' + meta.cls;
    const dot = $('#syncCardDot'); if (dot) dot.className = 'dot ' + meta.dot;
    const msg = $('#syncStateMsg'); if (msg) msg.textContent = sync.message || '';
    const lt = $('#syncLastTime'); if (lt) lt.textContent = sync.lastSyncAt ? '上次同步：' + fmtUpdate(sync.lastSyncAt) : '';
    const btn = $('[data-action="sync-now"]'); if (btn) btn.disabled = !(sync.configured && !S.syncBusy);
  }
  async function saveSyncSettings() {
    if (S.syncBusy) return;
    const repo = ($('#setSyncRepo') ? $('#setSyncRepo').value.trim() : '');
    const branch = ($('#setSyncBranch') ? $('#setSyncBranch').value.trim() : '') || 'main';
    const path = ($('#setSyncPath') ? $('#setSyncPath').value.trim() : '') || 'workspace.json';
    const token = ($('#setSyncToken') ? $('#setSyncToken').value.trim() : '');
    const enabled = $('#setSyncEnabled') ? $('#setSyncEnabled').checked : true;
    const hasSavedToken = !!(S.sync && S.sync.hasToken);
    if (enabled && !repo) { toast('先填写仓库，例如 yourname/studio-workbench-data', 'err'); return; }
    if (enabled && !token && !hasSavedToken) { toast('先填写 GitHub Token', 'err'); return; }
    S.syncBusy = true;
    try {
      const body = { sync: { repo, branch, path, enabled } };
      if (token) body.sync.token = token;
      const res = await api('/api/config', { method: 'PUT', body: JSON.stringify(body) });
      S.config = Object.assign({}, S.config, res);
      S.sync = res.sync;
      if (enabled) {
        try {
          await api('/api/sync/test', { method: 'POST', body: '{}' });
        } catch (e) {
          S.syncBusy = false;
          S.sync = Object.assign({}, S.sync || {}, { state: 'error', message: e.message || '连接测试失败' });
          updateSyncSettingsStatus();
          renderSyncBadge();
          toast(e.message || '连接测试失败', 'err', 5200);
          return;
        }
        const nowRes = await api('/api/sync/now', { method: 'POST', body: '{}' });
        S.sync = nowRes;
        if (S.config) S.config.sync = nowRes;
        if (nowRes.state !== 'synced') toast(nowRes.message || '同步失败', 'err', 4800);
        else if ((nowRes.message || '').includes('公开仓库')) toast('连接成功，但仓库是公开的！请尽快改成私有仓库', 'err', 5200);
        else toast('已连接并同步：' + nowRes.message, 'ok', 3600);
      } else {
        toast('已保存，自动同步未启用', 'ok');
      }
      S.syncBusy = false;
      refreshSyncStatus();
      renderSettings();
    } catch (e) {
      S.syncBusy = false;
      toast(e.message || '保存失败', 'err', 4500);
    }
  }
  async function syncNow() {
    if (S.syncBusy) return;
    S.syncBusy = true;
    S.sync = Object.assign({}, S.sync || {}, { state: 'syncing', message: '正在同步…' });
    renderSyncBadge(); updateSyncSettingsStatus();
    try {
      const res = await api('/api/sync/now', { method: 'POST', body: '{}' });
      S.sync = res;
      if (S.config) S.config.sync = res;
      S.syncBusy = false;
      if (res.appliedAt && res.appliedAt !== S.lastAppliedAt) {
        S.pendingRemoteApply = true;
        await tryApplyRemote();
      }
      if (S.view === 'settings') updateSyncSettingsStatus();
      renderSyncBadge();
      toast(res.state === 'synced' ? '同步完成：' + res.message : (res.message || '同步失败'), res.state === 'synced' ? 'ok' : 'err', 4200);
    } catch (e) {
      S.syncBusy = false;
      S.sync = Object.assign({}, S.sync || {}, { state: 'error', message: e.message || '同步失败' });
      updateSyncSettingsStatus(); renderSyncBadge();
      toast(e.message || '同步失败', 'err');
    }
  }
  function clearSyncToken() {
    confirmDialog({
      title: '清除 GitHub Token', message: '清除后这台电脑不再同步，远端仓库里的数据不受影响。确定吗？', okText: '清除',
      onOk: async () => {
        try {
          const res = await api('/api/config', { method: 'PUT', body: JSON.stringify({ sync: { clearToken: true } }) });
          S.config = Object.assign({}, S.config, res);
          S.sync = res.sync;
          renderSettings(); renderSyncBadge();
          toast('已清除 Token，同步已停用');
        } catch (e) { toast(e.message || '操作失败', 'err'); }
      }
    });
  }
  function saveNameSetting() {
    const input = $('#setName'); if (!input) return;
    const name = input.value.trim() || '一人工作室';
    S.ws.meta.workspaceName = name;
    scheduleSave(true);
    renderChrome();
    toast('名称已保存', 'ok');
  }
  async function saveAiSettings() {
    const keyEl = $('#setApiKey'), modelEl = $('#setModel'), baseEl = $('#setBaseUrl');
    const body = { model: (modelEl ? modelEl.value.trim() : '') || 'deepseek-chat', baseUrl: (baseEl ? baseEl.value.trim() : '') || 'https://api.deepseek.com' };
    if (keyEl && keyEl.value.trim()) body.apiKey = keyEl.value.trim();
    try {
      const res = await api('/api/config', { method: 'PUT', body: JSON.stringify(body) });
      S.config = Object.assign({}, S.config, res);
      if (res.sync) S.sync = res.sync;
      renderSettings();
      toast('AI 设置已保存', 'ok');
    } catch (e) { toast(e.message || '保存失败', 'err'); }
  }
  async function clearAiKey() {
    confirmDialog({
      title: '清除 AI Key', message: '清除后「AI 美化」和「知夏」会停用，直到重新填写。确定吗？', okText: '清除',
      onOk: async () => {
        try { const res = await api('/api/config', { method: 'PUT', body: JSON.stringify({ clearKey: true }) }); S.config = Object.assign({}, S.config, res); if (res.sync) S.sync = res.sync; renderSettings(); toast('已清除 Key'); }
        catch (e) { toast(e.message || '操作失败', 'err'); }
      }
    });
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(S.ws, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `workspace-${todayISO()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('已导出 workspace JSON', 'ok');
  }
  function handleImportFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try { data = JSON.parse(String(reader.result || '')); } catch (_) { toast('这个文件不是合法的 JSON', 'err'); return; }
      if (!data || data.schema !== 1 || !Array.isArray(data.tasks) || !Array.isArray(data.projects)) { toast('这不像工作台导出的数据文件', 'err'); return; }
      confirmDialog({
        title: '导入数据', message: '导入会覆盖当前工作台里的全部内容，确定继续吗？', okText: '覆盖并导入',
        onOk() {
          S.ws = ensureWorkspace(data);
          S.selectedProjectId = null; S.selectedDocId = null; S.selectedDraftId = null;
          scheduleSave(true);
          renderSettings();
          toast('已导入', 'ok');
        }
      });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  }
  async function loadSample() {
    const doLoad = async () => {
      try {
        const sample = await api('/api/sample');
        S.ws = ensureWorkspace(sample);
        S.selectedProjectId = null; S.selectedDocId = null; S.selectedDraftId = null;
        await new Promise((resolve) => { scheduleSave(true); setTimeout(resolve, 500); });
        S.view = 'today';
        try { history.replaceState(null, '', '#/today'); } catch (_) {}
        renderView();
        toast('已载入示例数据，可在「设置」里清空', 'ok');
      } catch (e) { toast(e.message || '示例载入失败', 'err'); }
    };
    const hasData = S.ws.tasks.length || S.ws.projects.length || S.ws.goals.length || S.ws.docs.length || S.ws.drafts.length || S.ws.analytics.length || S.ws.schedules.length || (S.ws.issues || []).length;
    if (hasData) confirmDialog({ title: '载入示例数据', message: '会覆盖当前工作台里的全部内容，确定吗？', okText: '覆盖并载入', onOk: doLoad });
    else doLoad();
  }
  function resetWorkspace() {
    confirmDialog({
      title: '清空工作台', message: '待办、疑难、项目、目标、草稿、文案、发布记录、日历行程、工时、报价和素材记录都会被清空，且不能从页面撤销（本机素材文件夹里已上传的原文件会保留）。确定吗？', okText: '确认清空',
      onOk() {
        const fresh = ensureWorkspace({});
        S.ws = fresh; S.selectedProjectId = null; S.selectedDocId = null; S.selectedDraftId = null;
        scheduleSave(true);
        go('today');
        toast('工作台已清空');
      }
    });
  }

  /* ===================== 全局搜索 / 命令面板 ===================== */
  function searchEntries() {
    const entries = [];
    Object.keys(VIEW_META).filter((v) => !(window.WB_STANDALONE && v === 'zhixia')).forEach((v) => {
      entries.push({ group: '页面', icon: v === 'today' ? 'today' : v === 'calendar' ? 'calendar' : v === 'goals' ? 'target' : v === 'projects' ? 'list' : v === 'drafts' ? 'draft' : v === 'copy' ? 'file' : v === 'analytics' ? 'chart' : v === 'time' ? 'clock' : v === 'quotes' ? 'wallet' : v === 'assets' ? 'folder' : v === 'archive' ? 'archive' : v === 'zhixia' ? 'sparkles' : 'settings', title: VIEW_META[v].title, sub: '打开页面', action: () => go(v) });
    });
    sortedOpenTasks().slice(0, 30).forEach((t) => {
      const p = t.projectId ? findProject(t.projectId) : null;
      entries.push({ group: '待办', icon: 'today', title: t.title, sub: [p && p.name, dueInfo(t.dueAt).text].filter(Boolean).join(' · '), action: () => { S.ws.ui.focusTaskId = t.id; scheduleSave(); go('today'); } });
    });
    [...(S.ws.issues || [])].sort((a, b) => Number(a.done) - Number(b.done) || (parseDate(b.updatedAt) || 0) - (parseDate(a.updatedAt) || 0)).slice(0, 40).forEach((q) => {
      entries.push({ group: '疑难', icon: 'flag', title: q.title, sub: [q.done ? '已解决' : '待解决', issueDayLabel(q), q.blocker ? '卡在 ' + q.blocker : ''].filter(Boolean).join(' · '), action: () => { if (S.view !== 'today') go('today'); else { S.issueEditId = null; renderToday(); } } });
    });
    (S.ws.schedules || []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.time || '99:99').localeCompare(String(b.time || '99:99'))).slice(0, 40).forEach((s) => entries.push({ group: '行程', icon: 'calendar', title: s.title, sub: [s.date, s.time || '全天', s.done ? '已完成' : ''].filter(Boolean).join(' · '), action: () => go('calendar', { date: s.date }) }));
    S.ws.projects.filter((p) => !p.archived).slice(0, 30).forEach((p) => entries.push({ group: '项目', icon: 'list', title: p.name, sub: [p.priority ? '优先' : '', p.stage, p.nextStep].filter(Boolean).join(' · ') || '未写下一步', action: () => go('projects', { projectId: p.id }) }));
    (S.ws.goals || []).slice(0, 40).forEach((g) => {
      const lv = GOAL_LEVEL_MAP[g.level] || GOAL_LEVEL_MAP.month;
      const pi = goalPeriodInfo(g.level, g.period);
      entries.push({ group: '目标', icon: 'target', title: g.title, sub: [lv.label, pi.shortLabel, goalProgressValue(g) + '%', g.status === 'done' ? '已完成' : goalNextStep(g)].filter(Boolean).join(' · '), action: () => { S.goalLevel = g.level; S.goalPeriods[g.level] = g.period; go('goals'); } });
    });
    sortedDrafts().slice(0, 30).forEach((d) => entries.push({ group: '草稿', icon: 'draft', title: d.title || '未命名草稿', sub: excerpt(d.content, 40), action: () => { S.selectedDraftId = d.id; go('drafts', { draftId: d.id }); } }));
    sortedAnalytics().slice(0, 30).forEach((r) => entries.push({ group: '发布记录', icon: 'chart', title: r.title || '未命名作品', sub: [recPlatform(r), recAccount(r) ? '@' + recAccount(r) : '未填账号', r.publishDate || '', `播放 ${fmtMetric(r.views)}`].filter(Boolean).join(' · '), action: () => { S.analyticsFilter = 'all'; S.analyticsAccountFilter = 'all'; go('analytics'); } }));
    sortedDocs().slice(0, 30).forEach((d) => entries.push({ group: '文案', icon: 'file', title: d.title || '未命名', sub: excerpt(d.content, 40), action: () => { S.copyFilter = 'all'; S.selectedDocId = d.id; go('copy', { docId: d.id, filter: 'all' }); } }));
    S.ws.quotes.slice(0, 20).forEach((q) => entries.push({ group: '报价', icon: 'wallet', title: q.client, sub: [q.project, fmtAmount(q.amount), q.status].filter(Boolean).join(' · '), action: () => go('quotes') }));
    (S.ws.assets || []).slice(0, 30).forEach((a) => entries.push({ group: '素材', icon: a.kind === '视频' ? 'video' : a.kind === '图片' ? 'image' : 'folder', title: a.name, sub: [a.kind, a.storedName ? '本地上传' : '登记路径', a.note].filter(Boolean).join(' · '), action: () => { S.assetFilter = 'all'; go('assets'); } }));
    return entries;
  }
  function openSearch() {
    let entries = [];
    openModal(`
      <div class="cmd-input-row">${ic('search')}<input id="cmdInput" placeholder="搜索待办、疑难、目标、行程、项目、草稿、文案、发布记录、报价、素材，或跳转页面…" autocomplete="off"><kbd>Esc</kbd></div>
      <div class="cmd-results" id="cmdResults"></div>`, {
      cls: 'cmd-modal',
      onMount(modal) {
        const input = modal.querySelector('#cmdInput');
        const results = modal.querySelector('#cmdResults');
        const render = () => {
          const q = input.value.trim().toLowerCase();
          const all = searchEntries();
          const filtered = q ? all.filter((e) => (e.title + ' ' + e.sub + ' ' + e.group).toLowerCase().includes(q)) : all.filter((e) => e.group === '页面' || ['待办', '疑难', '行程', '项目', '目标', '草稿', '文案', '发布记录'].includes(e.group)).slice(0, 20);
          entries = filtered.slice(0, 40);
          if (!entries.length) { results.innerHTML = '<div class="cmd-empty">没有找到相关内容</div>'; return; }
          let html = ''; let lastGroup = '';
          entries.forEach((e, i) => {
            if (e.group !== lastGroup) { html += `<div class="cmd-section">${esc(e.group)}</div>`; lastGroup = e.group; }
            html += `<button class="cmd-item" data-idx="${i}">${ic(e.icon)}<span class="cmd-main"><b>${esc(e.title)}</b><span>${esc(e.sub || '')}</span></span></button>`;
          });
          results.innerHTML = html;
        };
        input.addEventListener('input', render);
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { const first = results.querySelector('.cmd-item'); if (first) first.click(); }
        });
        results.addEventListener('click', (e) => {
          const item = e.target.closest('.cmd-item'); if (!item) return;
          const entry = entries[Number(item.dataset.idx)]; if (!entry) return;
          closeModal();
          entry.action();
        });
        render();
        setTimeout(() => input.focus(), 20);
      }
    });
  }

  /* ===================== 全局事件 ===================== */
  async function handleAction(action, el) {
    const id = el.dataset.id || '';
    switch (action) {
      case 'toggle-add-task': { const t = $('#addTaskTitle'); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.focus({ preventScroll: true }); } break; }
      case 'add-task': addTaskFromToday(); break;
      case 'home-goal-level': if (GOAL_LEVEL_MAP[el.dataset.level]) { S.homeGoalLevel = el.dataset.level; renderToday(); } break;
      case 'nav-goals': if (GOAL_LEVEL_MAP[el.dataset.level]) { S.goalLevel = el.dataset.level; S.goalPeriods[S.goalLevel] = ''; } go('goals'); break;
      case 'new-goal': { const lv = GOAL_LEVEL_MAP[el.dataset.level] ? el.dataset.level : (GOAL_LEVEL_MAP[S.goalLevel] ? S.goalLevel : 'week'); const per = lv === S.goalLevel ? viewGoalPeriod(lv) : currentGoalPeriod(lv); openGoalModal(null, { level: lv, period: per }); break; }
      case 'edit-goal': openGoalModal(id); break;
      case 'del-goal': deleteGoal(id); break;
      case 'goal-level': if (GOAL_LEVEL_MAP[el.dataset.level]) { S.goalLevel = el.dataset.level; renderGoals(); const c = $('#content'); if (c) c.scrollTop = 0; } break;
      case 'goal-period-prev': shiftGoalView(-1); break;
      case 'goal-period-next': shiftGoalView(1); break;
      case 'goal-period-today': S.goalPeriods[S.goalLevel] = ''; renderGoals(); break;
      case 'quick-add-goal': quickAddGoal(); break;
      case 'goal-kr-toggle': toggleGoalKr(el.dataset.goal, el.dataset.kr); break;
      case 'goal-kr-inc': stepGoalKr(el.dataset.goal, el.dataset.kr, 1); break;
      case 'goal-kr-dec': stepGoalKr(el.dataset.goal, el.dataset.kr, -1); break;
      case 'toggle-task': toggleTask(id); break;
      case 'toggle-task-priority': toggleTaskPriority(id); break;
      case 'del-task': deleteTask(id); break;
      case 'focus-task': focusTask(id); break;
      case 'edit-task': openTaskEditModal(id); break;
      case 'toggle-branch': if (id) { if (S.openBranches.has(id)) S.openBranches.delete(id); else S.openBranches.add(id); renderView(); } break;
      case 'focus-add-subtask': if (id) { const wasOpen = S.openBranches.has(id); S.openBranches.add(id); if (!wasOpen) renderView(); setTimeout(() => { const inp = document.getElementById('addChildInput-' + id); if (inp) { inp.focus(); inp.scrollIntoView({ block: 'nearest' }); } }, wasOpen ? 0 : 30); } break;
      case 'focus-issue-input': { const inp = $('#qiQuickInput'); if (inp) { inp.focus(); inp.scrollIntoView({ block: 'nearest' }); } else if (S.view !== 'today') { go('today'); setTimeout(() => { const el = $('#qiQuickInput'); if (el) el.focus(); }, 80); } break; }
      case 'toggle-issue': toggleIssue(id); break;
      case 'edit-issue': startIssueEdit(id); break;
      case 'cancel-issue-edit': cancelIssueEdit(); break;
      case 'save-issue-edit': saveIssueEdit(id); break;
      case 'del-issue': deleteIssue(id); break;
      case 'convert-issue': convertIssueToTask(id); break;
      case 'toggle-issues-expand': S.issuesExpanded = !S.issuesExpanded; renderToday(); break;
      case 'toggle-project-priority': toggleProjectPriority(id); break;
      case 'add-draft-photos': { const ownerId = id || S.selectedDraftId; if (!findDraft(ownerId)) break; pickPhotos((photos) => appendPhotos('draft', ownerId, photos)); break; }
      case 'diary-set-mood': diarySetMood(el.dataset.mood || 'happy'); break;
      case 'diary-select-date': diarySelectDate(el.dataset.date, { closeModal: true }); break;
      case 'diary-month-prev': shiftDiaryMonth(-1); break;
      case 'diary-month-next': shiftDiaryMonth(1); break;
      case 'diary-add-photo': pickPhotos((photos) => { const d = diaryEnsureEntry(diarySelectedDate()); appendPhotos('diary', d.id, photos); }); break;
      case 'diary-add-luck': diaryInsertLuck(); break;
      case 'diary-save': {
        const d = diaryByDate(diarySelectedDate());
        if (!diaryHasSubstance(d)) { const ta = $('#diaryContent'); if (ta) ta.focus(); toast('先写点什么，再收进随心吧'); break; }
        renderDiary(); scheduleSave(true); toast('已收进随心', 'ok'); break;
      }
      case 'diary-delete': {
        const date = diarySelectedDate();
        if (!diaryEntries().some((d) => d.date === date)) break;
        confirmDialog({ title: '删除这篇随心', message: '这一天的日记和照片会一起删除，删除后不能恢复。', okText: '删除', onOk() { S.ws.diaries = diaryEntries().filter((d) => d.date !== date); S.diaryMoodDraft = null; scheduleSave(true); renderDiary(); toast('已删除'); } });
        break;
      }
      case 'diary-all': openDiaryAll(); break;
      case 'breathe-toggle': breatheToggle(); break;
      case 'breathe-duration': breatheSetDuration(Number(el.dataset.min)); break;
      case 'breathe-close': go(S.breatheReturn || 'today'); break;
      case 'bubble-pop': breathePopBubble(el.dataset.idx, el); break;
      case 'bubble-refresh': breatheRefreshBubbles(); break;
      case 'sound-pick': breathePickSound(el.dataset.sound); break;
      case 'action-next': breatheNextAction(); break;
      case 'add-doc-photos': { const ownerId = id || S.selectedDocId; if (!findDoc(ownerId)) break; pickPhotos((photos) => appendPhotos('doc', ownerId, photos)); break; }
      case 'view-photo': { const ph = findPhoto(el.dataset.kind, el.dataset.owner, el.dataset.photo); if (ph) openPhotoLightbox(ph); break; }
      case 'remove-photo': requestRemovePhoto(el.dataset.kind, el.dataset.owner, el.dataset.photo); break;
      case 'go-calendar-today': go('calendar', { date: todayISO() }); break;
      case 'mobile-back-projects': S.mobileProjectDetail = false; renderProjects(); break;
      case 'mobile-back-drafts': S.mobileDraftDetail = false; renderDrafts(); break;
      case 'mobile-back-copy': S.mobileCopyDetail = false; renderCopy(); break;
      case 'calendar-prev': shiftCalendarMonth(-1); break;
      case 'calendar-next': shiftCalendarMonth(1); break;
      case 'calendar-today': S.calendarDate = todayISO(); S.calendarMonth = S.calendarDate.slice(0, 7); renderCalendar(); break;
      case 'calendar-pick': { const d = el.dataset.date || todayISO(); S.calendarDate = d; S.calendarMonth = d.slice(0, 7); renderCalendar(); break; }
      case 'add-schedule': addSchedule(); break;
      case 'schedule-toggle': toggleSchedule(id); break;
      case 'edit-schedule': openScheduleEditModal(id); break;
      case 'del-schedule': deleteSchedule(id); break;
      case 'toggle-timer': if (S.ws.time.running) stopTimer(); else startTimer(); break;
      case 'start-timer': startTimer(); break;
      case 'stop-timer': stopTimer(); break;
      case 'go-time': go('time'); break;
      case 'nav-projects': go('projects'); break;
      case 'nav-copy': go('copy'); break;
      case 'open-project': if (S.view === 'projects') { S.selectedProjectId = id; S.mobileProjectDetail = true; renderProjects(); } else { go('projects', { projectId: id }); } break;
      case 'new-draft': newDraft(); break;
      case 'open-draft': openDraft(id); break;
      case 'copy-draft': copyDraft(); break;
      case 'del-draft': deleteDraft(id); break;
      case 'draft-project-filter': S.draftProjectFilter = el.dataset.project || 'all'; S.mobileDraftDetail = false; renderDrafts(); break;
      case 'draft-to-doc': transferDraftToDoc(); break;
      case 'doc-project-filter': S.docProjectFilter = el.dataset.project || 'all'; S.mobileCopyDetail = false; renderCopy(); break;
      case 'doc-to-draft': transferDocToDraft(); break;
      case 'new-analytics': openAnalyticsModal(null); break;
      case 'new-analytics-for-doc': openAnalyticsModal(null, { docId: id }); break;
      case 'edit-analytics': openAnalyticsModal(id); break;
      case 'del-analytics': deleteAnalytics(id); break;
      case 'analytics-filter': S.analyticsFilter = el.dataset.filter || 'all'; S.analyticsAccountFilter = 'all'; renderAnalytics(); break;
      case 'analytics-account-pick': S.analyticsFilter = el.dataset.platform || 'all'; S.analyticsAccountFilter = el.dataset.account || 'all'; renderAnalytics(); break;
      case 'new-project': openProjectModal(); break;
      case 'archive-project': archiveProject(id); break;
      case 'delete-project': deleteProject(id); break;
      case 'restore-project': restoreProject(id); break;
      case 'open-doc': { const doc = findDoc(id); S.selectedDocId = id; if (doc) { if (S.docProjectFilter !== 'all' && recordProjectKey(doc) !== S.docProjectFilter) S.docProjectFilter = 'all'; if (S.copyFilter !== 'all' && (doc.kind || '文案') !== S.copyFilter) S.copyFilter = 'all'; } S.mobileCopyDetail = true; if (S.view === 'copy') renderCopy(); else go('copy', { docId: id, filter: S.copyFilter }); break; }
      case 'open-copy-new': newDoc(); break;
      case 'new-doc': newDoc(); break;
      case 'quick-polish': quickPolish(); break;
      case 'copy-tab': S.copyFilter = el.dataset.filter || 'all'; renderCopy(); break;
      case 'doc-toggle-kind': { const d = findDoc(S.selectedDocId); if (!d) break; d.kind = d.kind === '灵感' ? '文案' : '灵感'; d.updatedAt = nowIso(); scheduleSave(); if (S.copyFilter !== 'all' && d.kind !== S.copyFilter) S.copyFilter = 'all'; renderCopy(); break; }
      case 'doc-polish': polishDoc(); break;
      case 'doc-history': { const d = findDoc(S.selectedDocId); if (!d || !d.history || !d.history.length) break; d.content = d.history.shift(); d.updatedAt = nowIso(); scheduleSave(true); renderCopy(); toast('已恢复上一版', 'ok'); break; }
      case 'doc-copy': { const d = findDoc(S.selectedDocId); if (d) copyText(d.content || ''); break; }
      case 'doc-delete': { const d = findDoc(S.selectedDocId); if (!d) break; const linkedN = docLinkedCount(d.id); confirmDialog({ title: '删除文案', message: `确定删除「${esc(d.title || '未命名')}」吗？${linkedN ? `已关联的 ${linkedN} 条发布记录会保留，但会解除关联。` : ''}`, okText: '删除', onOk() { S.ws.analytics.forEach((r) => { if (r.docId === d.id) r.docId = ''; }); S.ws.docs = S.ws.docs.filter((x) => x.id !== d.id); S.selectedDocId = null; S.mobileCopyDetail = false; scheduleSave(); renderCopy(); toast('已删除'); } }); break; }
      case 'add-manual-session': addManualSession(); break;
      case 'del-session': { const s = S.ws.time.sessions.find((x) => x.id === id); if (!s) break; confirmDialog({ title: '删除工时记录', message: `删除「${esc(s.title || '专注')}」这条 ${fmtHM(s.seconds)} 的记录？`, okText: '删除', onOk() { S.ws.time.sessions = S.ws.time.sessions.filter((x) => x.id !== id); scheduleSave(); renderTime(); toast('已删除记录'); } }); break; }
      case 'new-quote': newQuoteModal(); break;
      case 'del-quote': { const q = S.ws.quotes.find((x) => x.id === id); if (!q) break; confirmDialog({ title: '删除报价', message: `确定删除「${esc(q.client)}」这条报价吗？`, okText: '删除', onOk() { S.ws.quotes = S.ws.quotes.filter((x) => x.id !== id); scheduleSave(); renderQuotes(); toast('已删除'); } }); break; }
      case 'new-asset': newAssetModal(); break;
      case 'upload-asset': pickAssetFiles(); break;
      case 'asset-filter': S.assetFilter = el.dataset.filter || 'all'; renderAssets(); break;
      case 'preview-asset': { const a = S.ws.assets.find((x) => x.id === id); if (a) openAssetPreview(a); break; }
      case 'open-asset': assetLocalAction(id, 'open'); break;
      case 'reveal-asset': assetLocalAction(id, 'reveal'); break;
      case 'reveal-asset-dir': api('/api/assets/reveal-dir', { method: 'POST', body: '{}' }).then(() => toast('已打开本机素材文件夹', 'ok', 1800)).catch((e) => toast(e.message || '打开失败', 'err', 3200)); break;
      case 'copy-asset-path': { const a = S.ws.assets.find((x) => x.id === id); if (a && a.path) copyText(a.path); break; }
      case 'del-asset': {
        const a = S.ws.assets.find((x) => x.id === id); if (!a) break;
        const isUploaded = !!a.storedName;
        confirmDialog({
          title: '删除素材',
          message: `确定删除「${esc(a.name)}」吗？${isUploaded ? '保存在本机素材文件夹里的原文件也会一起删除，' : ''}删除后不能恢复。`,
          okText: '删除',
          onOk() {
            (async () => {
              let fileErr = '';
              if (isUploaded) {
                try { await api('/api/assets/file/' + encodeURIComponent(a.storedName), { method: 'DELETE' }); }
                catch (e) { fileErr = e.message || '原文件删除失败'; }
              }
              S.ws.assets = S.ws.assets.filter((x) => x.id !== id);
              scheduleSave();
              renderAssets();
              if (fileErr) toast('素材记录已删除，但本机原文件没删掉：' + fileErr, 'err', 4200);
              else toast(isUploaded ? '素材和本机原文件已删除' : '已删除');
            })();
          }
        });
        break;
      }
      case 'chat-quick': sendChat(el.dataset.text || ''); break;
      case 'chat-send': sendChat(); break;
      case 'chat-clear': confirmDialog({ title: '清空对话', message: '会清空和知夏的聊天记录，工作台数据不受影响。', okText: '清空', onOk() { S.ws.ai.messages = []; S.chatDraft = ''; scheduleSave(); renderChat(); } }); break;
      case 'save-name': saveNameSetting(); break;
      case 'copy-text': copyText(el.dataset.text || ''); break;
      case 'export-data': exportData(); break;
      case 'import-data': { const f = $('#importFile'); if (f) f.click(); break; }
      case 'load-sample': loadSample(); break;
      case 'reset-workspace': resetWorkspace(); break;
      case 'save-ai': saveAiSettings(); break;
      case 'clear-ai-key': clearAiKey(); break;
      case 'save-sync': saveSyncSettings(); break;
      case 'sync-now': syncNow(); break;
      case 'clear-sync-token': clearSyncToken(); break;
      default: break;
    }
  }

  function bindEvents() {
    document.addEventListener('click', (e) => {
      if (S.view === 'breathe') breatheAudioUnlock();
      if (e.target.classList && e.target.classList.contains('mobile-sheet-mask')) { closeMobileSheet(); return; }
      const sheetClose = e.target.closest('[data-mobile-sheet-close]');
      if (sheetClose) { closeMobileSheet(); return; }
      const sheetBtn = e.target.closest('[data-mobile-sheet]');
      if (sheetBtn) { openMobileSheet(sheetBtn.dataset.mobileSheet); return; }
      const nav = e.target.closest('[data-nav]');
      if (nav) { go(nav.dataset.nav); return; }
      const act = e.target.closest('[data-action]');
      if (act) { handleAction(act.dataset.action, act); return; }
    });
    // 弹窗遮罩 / 关闭
    $('#modalRoot').addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-mask') || e.target.closest('[data-close-modal]')) closeModal();
    });
    // 顶栏
    $('#searchBtn').addEventListener('click', openSearch);
    $('#timerPill').addEventListener('click', () => go('time'));
    $('#topSettingsBtn').addEventListener('click', () => go('settings'));
    $('#fullscreenBtn').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen();
      else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
    });
    $('#collapseBtn').addEventListener('click', () => $('#side').classList.toggle('collapsed'));
    // 输入
    document.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'docTitle') updateDocFromInput('title', t.value);
      else if (t.id === 'docContent') updateDocFromInput('content', t.value);
      else if (t.id === 'draftTitle') updateDraftFromInput('title', t.value);
      else if (t.id === 'draftContent') updateDraftFromInput('content', t.value);
      else if (t.id === 'diaryTitle') updateDiaryFromInput('title', t.value);
      else if (t.id === 'diaryContent') updateDiaryFromInput('content', t.value);
      else if (t.id === 'chatDraft') S.chatDraft = t.value;
      else if (t.id === 'breatheVolRange') breatheSetVolume(t.value);
      else if (t.matches && t.matches('input[data-goal-range]')) {
        const g = findGoal(t.dataset.goalRange); if (!g) return;
        const pct = clamp(Math.round(Number(t.value) || 0), 0, 100);
        g.progress = pct;
        const card = t.closest('.goal-card');
        if (card) {
          const pctEl = card.querySelector('.goal-pct'); if (pctEl) pctEl.textContent = pct + '%';
          const bar = card.querySelector('.goal-bar i'); if (bar) bar.style.width = pct + '%';
        }
        scheduleSave();
      }
    });
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'draftProject') {
        const d = findDraft(S.selectedDraftId); if (!d) return;
        d.projectId = t.value || ''; d.updatedAt = nowIso(); scheduleSave();
        if (S.draftProjectFilter !== 'all' && recordProjectKey(d) !== S.draftProjectFilter) S.draftProjectFilter = 'all';
        renderDrafts(); toast('已归到「' + recordProjectName(d) + '」', 'ok', 1600);
      } else if (t.id === 'docProject') {
        const d = findDoc(S.selectedDocId); if (!d) return;
        d.projectId = t.value || ''; d.updatedAt = nowIso(); scheduleSave();
        if (S.docProjectFilter !== 'all' && recordProjectKey(d) !== S.docProjectFilter) S.docProjectFilter = 'all';
        renderCopy(); toast('已归到「' + recordProjectName(d) + '」', 'ok', 1600);
      } else if (t.matches && t.matches('input[data-goal-range]')) {
        const g = findGoal(t.dataset.goalRange); if (!g) return;
        g.progress = clamp(Math.round(Number(t.value) || 0), 0, 100);
        recalcGoal(g);
        scheduleSave();
        refreshGoalViews();
      } else if (t.id === 'quickGoalLevel') {
        const hint = $('#goalQuickHint');
        if (hint) {
          const lv = GOAL_LEVEL_MAP[t.value] ? t.value : 'week';
          const per = lv === S.goalLevel ? viewGoalPeriod(lv) : currentGoalPeriod(lv);
          hint.innerHTML = `${ic('flag')}目标分年度 / 季度 / 月度 / 周 · 当前周期：${esc(goalPeriodInfo(lv, per).shortLabel)}`;
        }
      } else if (t.matches && t.matches('select[data-change="quote-status"]')) {
        const q = S.ws.quotes.find((x) => x.id === t.dataset.id); if (!q) return;
        q.status = t.value; q.updatedAt = nowIso(); scheduleSave();
      } else if (t.matches && t.matches('select[data-change="analytics-account-filter"]')) {
        const v = t.value || 'all';
        S.analyticsAccountFilter = v;
        if (v !== 'all') {
          try { S.analyticsFilter = decodeURIComponent(v.split('::')[0]) || S.analyticsFilter; } catch (_) {}
        }
        renderAnalytics();
      }
    });
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.key === 'Escape') {
        if (S.view === 'breathe' && window.matchMedia && window.matchMedia('(max-width:960px)').matches) { go(S.breatheReturn || 'today'); return; }
        if (S.mobileSheet) { closeMobileSheet(); return; }
        const lb = document.getElementById('photoLightbox');
        if (lb && lb.classList.contains('open')) { lb.classList.remove('open'); return; }
        if ($('#modalRoot').children.length) closeModal();
        else if (S.issueEditId) { S.issueEditId = null; renderToday(); }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if ($('#modalRoot').children.length) closeModal(); else openSearch(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); S.saveDirty = true; flushSave(); toast('已保存'); return; }
      if (e.key === 'Enter' && !e.isComposing) {
        if (t.id === 'addTaskTitle') { e.preventDefault(); addTaskFromToday(); }
        else if (t.classList && t.classList.contains('branch-add-input')) { e.preventDefault(); if (!addSubtask(t.dataset.parent, t.value)) t.focus(); }
        else if (t.id === 'qiQuickInput') { e.preventDefault(); addIssueQuick(); }
        else if (t.classList && t.classList.contains('qi-edit-inp')) { e.preventDefault(); saveIssueEdit(t.dataset.issue); }
        else if (t.id === 'scheduleTitle') { e.preventDefault(); addSchedule(); }
        else if (t.id === 'quickInput') { e.preventDefault(); if (e.ctrlKey || e.metaKey || e.shiftKey) quickPolish(); else quickCapture(); }
        else if (t.id === 'chatDraft' && !e.shiftKey) { e.preventDefault(); sendChat(); }
      }
    });
    // 离开输入框后，如果期间收到远端更新，再补一次刷新
    document.addEventListener('focusout', () => {
      setTimeout(() => { if (S.pendingRemoteApply) tryApplyRemote(); }, 320);
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && S.ws) { refreshSyncStatus(); checkServerVersion(); } });
    window.addEventListener('focus', () => { if (S.ws) { refreshSyncStatus(); checkServerVersion(); } });
    // 离开前尝试保存
    window.addEventListener('beforeunload', () => {
      if (S.saveDirty || S.saveInFlight) {
        try { fetch('/api/workspace', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S.ws) }); } catch (_) { /* ignore */ }
      }
    });
  }

  /* ===================== 版本更新提示 ===================== */
  let serverVersionNoticed = '';
  function showUpdateBanner(version) {
    if (document.getElementById('updateBar')) return;
    const el = document.createElement('div');
    el.id = 'updateBar'; el.className = 'update-bar';
    el.innerHTML = `<span>工作台已更新到 v${esc(version)}，当前页面还是旧版</span><button id="updateReloadBtn" type="button">立即刷新</button>`;
    document.body.appendChild(el);
    const btn = el.querySelector('#updateReloadBtn');
    if (btn) btn.addEventListener('click', () => { location.replace(location.pathname + '?v=' + Date.now() + (location.hash || '')); });
  }
  async function checkServerVersion() {
    if (window.WB_STANDALONE) return;
    if (!/^https?:$/.test(location.protocol)) return;
    try {
      const h = await api('/api/health');
      const v = h && h.version ? String(h.version) : '';
      if (v && v !== APP_BUILT) {
        serverVersionNoticed = v;
        showUpdateBanner(v);
      }
    } catch (_) { /* 独立手机版没有本地 /api/health，忽略 */ }
  }

  /* ===================== 启动 ===================== */
  async function init() {
    bindEvents();
    const standalone = !!window.WBGH;
    if (standalone) {
      document.body.classList.add('standalone');
      VIEW_META.settings.desc = '手机独立版的数据、同步与备份';
      VIEW_META.assets.desc = '记录素材路径或网址，大文件在电脑端上传';
      try { await window.WBGH.ready(); } catch (_) { /* ready 内部已处理错误，继续尝试读缓存 */ }
    }
    try {
      const [ws, cfg] = await Promise.all([api('/api/workspace'), api('/api/config')]);
      S.ws = ensureWorkspace(ws);
      S.config = cfg;
      S.sync = cfg.sync || null;
      S.lastAppliedAt = (S.sync && S.sync.appliedAt) || 0;
      const hashView = (location.hash || '').replace(/^#\/?/, '');
      if (VIEW_META[hashView] && !(standalone && hashView === 'zhixia')) S.view = hashView;
      renderView();
      renderSyncBadge();
      checkServerVersion();
    } catch (e) {
      const hint = standalone
        ? '请检查手机网络后刷新页面重试；也可以在「设置」里检查仓库、分支和 Token。'
        : '请关闭这个窗口，重新双击桌面的「一人工作室工作台」。';
      $('#view').innerHTML = `<div class="wb-card" style="padding:30px;max-width:620px;margin:60px auto"><h2 style="font-size:18px;font-weight:700;margin-bottom:8px">工作台启动失败</h2><p class="muted" style="line-height:1.8">${esc(e.message || '本地服务没有响应')}<br>${hint}</p></div>`;
      setSync('error');
    }
    // 计时器每秒刷新
    setInterval(() => { if (S.ws && S.ws.time.running) refreshTimerUI(); }, 1000);
    // 每 5 秒查一次同步状态：更新左下角状态，并在其他电脑推送后自动刷新内容
    setInterval(() => { if (!document.hidden && S.ws) { refreshSyncStatus(); checkServerVersion(); } }, 5000);
  }

  init();
})();