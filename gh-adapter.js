/* WorkSpace · 手机端 GitHub 适配层
 * 把原来发给电脑本地服务的 /api/* 请求，改成直接读写 GitHub 私有仓库里的 workspace.json。
 * 数据缓存在手机 IndexedDB，Token 只存在手机浏览器 localStorage，不会写进公开仓库。
 */
(function () {
  'use strict';

  const GH_API = 'https://api.github.com';
  const CFG_KEY = 'wbgh_cfg_v1';
  const DEFAULT_REPO = 'comperw/WorkSpace';
  const DEFAULT_BRANCH = 'main';
  const DEFAULT_PATH = 'workspace.json';
  const VERSION = '1.5.0';
  const COLLECTION_KEYS = ['tasks', 'projects', 'docs', 'drafts', 'diaries', 'analytics', 'schedules', 'quotes', 'assets', 'goals', 'issues'];
  const EMPTY_BASE = {
    schema: 1, meta: {}, ui: {}, tasks: [], projects: [], docs: [], drafts: [], diaries: [], analytics: [],
    schedules: [], quotes: [], assets: [], goals: [], issues: [], time: { running: null, sessions: [] }, ai: { messages: [] }
  };

  const origFetch = window.fetch ? window.fetch.bind(window) : null;

  /* ===================== 本地存储（IndexedDB 存数据，localStorage 存配置） ===================== */
  let idbPromise = null;
  function openDB() {
    if (!('indexedDB' in window)) return Promise.reject(new Error('当前浏览器不支持 IndexedDB'));
    if (!idbPromise) {
      idbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('studio-workbench-mobile', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB 打开失败'));
      });
    }
    return idbPromise;
  }
  async function storeGet(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readonly');
        const req = tx.objectStore('kv').get(key);
        req.onsuccess = () => resolve(req.result == null ? null : req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      try {
        const raw = localStorage.getItem('wbgh_idb_' + key);
        return raw ? JSON.parse(raw) : null;
      } catch (_) { return null; }
    }
  }
  async function storeSet(key, val) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } catch (e) {
      try { localStorage.setItem('wbgh_idb_' + key, JSON.stringify(val)); }
      catch (_) { console.warn('本地缓存写入失败', e); }
    }
  }

  function defaultCfg() {
    return {
      enabled: true, repo: DEFAULT_REPO, branch: DEFAULT_BRANCH, path: DEFAULT_PATH,
      token: '', lastSha: '', lastSyncAt: '', lastRemoteCommit: ''
    };
  }
  function loadCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem(CFG_KEY) || '{}') || {};
      return {
        enabled: raw.enabled !== false,
        repo: raw.repo || DEFAULT_REPO,
        branch: raw.branch || DEFAULT_BRANCH,
        path: raw.path || DEFAULT_PATH,
        token: raw.token || '',
        lastSha: raw.lastSha || '',
        lastSyncAt: raw.lastSyncAt || '',
        lastRemoteCommit: raw.lastRemoteCommit || ''
      };
    } catch (_) { return defaultCfg(); }
  }
  let cfg = loadCfg();
  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { console.warn('保存配置失败', e); }
  }
  function isConfigured(c) {
    const x = c || cfg;
    return !!(x.enabled && String(x.repo || '').trim() && String(x.token || '').trim() && String(x.branch || '').trim() && String(x.path || '').trim());
  }

  let cache = null;      // { ws, savedAt }
  let base = null;       // { ws, sha, commit, syncedAt }
  let status = { state: 'synced', message: '' };
  let appliedAt = Date.now();
  function bumpAppliedAt() { appliedAt = Math.max(Date.now(), appliedAt + 1); return appliedAt; }
  let conflictsCount = 0;
  let syncInFlight = null;
  let pushTimer = null;
  let lastPollAt = 0;
  let pollTimer = null;
  let lastPullAttempt = 0;

  /* ===================== 工具 ===================== */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function canonical(v) {
    if (v === undefined) return 'null';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    const keys = Object.keys(v).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function nowIso() { return new Date().toISOString(); }
  function todayLocal() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  function normalizeWorkspace(input) {
    if (!input || typeof input !== 'object' || input.schema !== 1) throw new Error('这不是工作台数据文件（schema 不是 1）');
    const ws = clone(input);
    ws.meta = Object.assign({ workspaceName: '一人工作室' }, ws.meta || {});
    ws.ui = Object.assign({ focusTaskId: null }, ws.ui || {});
    ws.time = Object.assign({ running: null, sessions: [] }, ws.time || {});
    if (!Array.isArray(ws.time.sessions)) ws.time.sessions = [];
    if (ws.time.running === undefined) ws.time.running = null;
    ws.ai = Object.assign({ messages: [] }, ws.ai || {});
    if (!Array.isArray(ws.ai.messages)) ws.ai.messages = [];
    ['tasks', 'projects', 'docs', 'drafts', 'diaries', 'analytics', 'schedules', 'quotes', 'assets', 'goals', 'issues'].forEach((k) => {
      if (!Array.isArray(ws[k])) ws[k] = [];
    });
    ws.projects.forEach((p) => { if (p && typeof p === 'object') p.priority = !!p.priority; });
    // 待办：一层子任务，子任务继承父项项目与截止日期，父项跟随子项自动完成
    const cleanTasks = [];
    ws.tasks.forEach((t) => {
      if (!t || typeof t !== 'object') return;
      t.priority = !!t.priority;
      t.projectId = String(t.projectId || '');
      t.dueAt = String(t.dueAt || '');
      t.done = !!t.done;
      t.completedAt = t.done ? String(t.completedAt || '') : '';
      t.parentId = String(t.parentId || '').trim();
      t.sourceIssueId = String(t.sourceIssueId || '').trim();
      cleanTasks.push(t);
    });
    const byTaskId = new Map();
    cleanTasks.forEach((t) => { if (t.id) byTaskId.set(String(t.id), t); });
    cleanTasks.forEach((t) => {
      const pid = t.parentId || '';
      if (!pid) return;
      const parent = byTaskId.get(pid);
      if (!parent || parent === t || parent.parentId) t.parentId = '';
    });
    const kidsByParent = new Map();
    cleanTasks.forEach((t) => {
      const pid = t.parentId || '';
      if (!pid) return;
      const parent = byTaskId.get(pid);
      t.projectId = String(parent.projectId || '');
      t.dueAt = String(parent.dueAt || '');
      t.priority = false;
      if (!kidsByParent.has(pid)) kidsByParent.set(pid, []);
      kidsByParent.get(pid).push(t);
    });
    kidsByParent.forEach((kids, pid) => {
      const parent = byTaskId.get(pid);
      const allDone = kids.length > 0 && kids.every((k) => k.done);
      if (allDone && !parent.done) {
        parent.done = true;
        parent.completedAt = parent.completedAt || nowIso();
      } else if (!allDone && parent.done) {
        parent.done = false;
        parent.completedAt = '';
      }
    });
    ws.tasks = cleanTasks;
    // 今日疑难：去空标题、补日期与完成时间、保留转待办关联
    const todayStr = todayLocal();
    ws.issues = ws.issues.filter((q) => q && typeof q === 'object' && String(q.title || '').trim()).map((q) => {
      const done = !!q.done;
      const createdAt = String(q.createdAt || nowIso());
      const updatedAt = String(q.updatedAt || createdAt);
      const completedAt = done ? String(q.completedAt || updatedAt) : '';
      return Object.assign({}, q, {
        id: String(q.id || uid('iss')),
        title: String(q.title || '').trim(),
        blocker: String(q.blocker || '').trim(),
        nextStep: String(q.nextStep || '').trim(),
        done,
        date: String(q.date || '').slice(0, 10) || todayStr,
        createdAt,
        updatedAt,
        completedAt,
        convertedTaskId: String(q.convertedTaskId || '').trim()
      });
    });
    ['docs', 'drafts', 'analytics'].forEach((k) => {
      ws[k].forEach((rec) => { if (rec && typeof rec === 'object' && !Array.isArray(rec.photos)) rec.photos = []; });
    });
    // 随心（日记本）：与电脑端同规则，按日期保存心情、正文和照片
    const cleanDiaries = [];
    ws.diaries.forEach((d) => {
      if (!d || typeof d !== 'object') return;
      const date = String(d.date || '').trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      const title = String(d.title || '').trim();
      const content = String(d.content || '');
      const photos = (Array.isArray(d.photos) ? d.photos : []).filter((ph) => ph && typeof ph === 'object' && ph.data).map((ph) => ({
        id: String(ph.id || uid('ph')),
        name: String(ph.name || '照片'),
        data: ph.data,
        width: Number(ph.width) || 0,
        height: Number(ph.height) || 0,
        createdAt: String(ph.createdAt || nowIso())
      }));
      if (!title && !content.trim() && !photos.length) return;
      const created = String(d.createdAt || nowIso());
      cleanDiaries.push({
        id: String(d.id || uid('dr')),
        date,
        title,
        content,
        mood: ['happy', 'calm', 'tired', 'joy'].includes(d.mood) ? d.mood : 'happy',
        photos,
        createdAt: created,
        updatedAt: String(d.updatedAt || created)
      });
    });
    ws.diaries = cleanDiaries;
    ws.analytics.forEach((rec) => {
      if (rec && typeof rec === 'object') {
        const a = rec.account;
        rec.account = typeof a === 'string' ? a.trim() : (a == null ? '' : String(a).trim());
      }
    });
    const cleanSchedules = [];
    ws.schedules.forEach((sc) => {
      if (!sc || typeof sc !== 'object') return;
      sc.id = String(sc.id || uid('sc'));
      sc.date = String(sc.date || '').slice(0, 10);
      sc.time = String(sc.time || '').slice(0, 5);
      sc.title = String(sc.title || '').trim();
      sc.done = !!sc.done;
      if (sc.date && sc.title) cleanSchedules.push(sc);
    });
    ws.schedules = cleanSchedules;
    return ws;
  }

  function semantic(ws) {
    const w = ws || {};
    const meta = w.meta || {};
    return canonical({
      name: meta.workspaceName || '',
      focus: (w.ui || {}).focusTaskId,
      tasks: w.tasks || [],
      projects: w.projects || [],
      docs: w.docs || [],
      drafts: w.drafts || [],
      diaries: w.diaries || [],
      analytics: w.analytics || [],
      schedules: w.schedules || [],
      quotes: w.quotes || [],
      assets: w.assets || [],
      goals: w.goals || [],
      issues: w.issues || [],
      running: (w.time || {}).running,
      sessions: (w.time || {}).sessions || [],
      messages: (w.ai || {}).messages || []
    });
  }

  /* ===================== 三方合并（与电脑端 server.py 同样的规则） ===================== */
  function recTime(rec) {
    if (!rec || typeof rec !== 'object') return '';
    const keys = ['updatedAt', 'endedAt', 'completedAt', 'createdAt', 'startedAt', 'ts'];
    for (const k of keys) {
      const v = rec[k];
      if (typeof v === 'string' && v) return v;
    }
    return '';
  }
  function mergeRecord(b, l, r, label, conflicts) {
    const cb = canonical(b), cl = canonical(l), cr = canonical(r);
    if (cl === cb) return clone(r);
    if (cr === cb) return clone(l);
    if (cl === cr) return clone(l);
    if (l == null && r == null) return null;
    if (l == null) {
      conflicts.push({ field: label, reason: 'deleted_locally_but_changed_remotely', kept: 'remote' });
      return clone(r);
    }
    if (r == null) {
      conflicts.push({ field: label, reason: 'deleted_remotely_but_changed_locally', kept: 'local' });
      return clone(l);
    }
    const tl = recTime(l), tr = recTime(r);
    if (tr > tl) {
      conflicts.push({ field: label, reason: 'both_changed', kept: 'remote' });
      return clone(r);
    }
    conflicts.push({ field: label, reason: 'both_changed', kept: 'local' });
    return clone(l);
  }
  function mergeList(field, bList, lList, rList, conflicts) {
    const bmap = new Map(), lmap = new Map(), rmap = new Map();
    (bList || []).forEach((x) => { if (x && x.id) bmap.set(x.id, x); });
    (lList || []).forEach((x) => { if (x && x.id) lmap.set(x.id, x); });
    (rList || []).forEach((x) => { if (x && x.id) rmap.set(x.id, x); });
    const out = [], seen = new Set();
    [...(lList || []), ...(rList || [])].forEach((rec) => {
      if (!rec || typeof rec !== 'object') return;
      const rid = rec.id;
      if (!rid || seen.has(rid)) return;
      seen.add(rid);
      const merged = mergeRecord(bmap.get(rid), lmap.get(rid), rmap.get(rid), field + '/' + rid, conflicts);
      if (merged !== null) out.push(merged);
    });
    return out;
  }
  function pickScalar(b, l, r, label, conflicts) {
    const cb = canonical(b), cl = canonical(l), cr = canonical(r);
    if (cl === cb) return clone(r);
    if (cr === cb) return clone(l);
    if (cl === cr) return clone(l);
    conflicts.push({ field: label, reason: 'both_changed', kept: 'local' });
    return clone(l);
  }
  function mergeMessages(bList, lList, rList) {
    if (canonical(lList) === canonical(bList)) return clone(rList);
    if (canonical(rList) === canonical(bList)) return clone(lList);
    if (canonical(lList) === canonical(rList)) return clone(lList);
    const seen = new Set(), out = [];
    [...(lList || []), ...(rList || [])].forEach((m) => {
      if (!m || typeof m !== 'object') return;
      const key = String(m.ts || '') + '\u0001' + String(m.role || '') + '\u0001' + String(m.content || '').slice(0, 240);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(clone(m));
    });
    out.sort((a, b) => String(a.ts || '').localeCompare(String(b.ts || '')));
    return out.slice(-40);
  }
  function mergeWorkspaces(baseWs, localWs, remoteWs) {
    const conflicts = [];
    const b = (baseWs && baseWs.schema === 1) ? normalizeWorkspace(baseWs) : clone(EMPTY_BASE);
    const local = normalizeWorkspace(localWs);
    const remote = normalizeWorkspace(remoteWs);
    const bm = b.meta || {}, lm = local.meta || {}, rm = remote.meta || {};
    const merged = clone(local);
    merged.meta = clone(lm);
    const nameB = bm.workspaceName || '';
    const nameL = lm.workspaceName || '一人工作室';
    const nameR = rm.workspaceName || '一人工作室';
    if (!Object.keys(bm).length) {
      merged.meta.workspaceName = (nameL === '' || nameL === '一人工作室') ? nameR : nameL;
    } else {
      merged.meta.workspaceName = pickScalar(nameB, nameL, nameR, 'meta.workspaceName', conflicts);
    }
    COLLECTION_KEYS.forEach((field) => {
      merged[field] = mergeList(field, b[field] || [], local[field] || [], remote[field] || [], conflicts);
    });
    const ltime = local.time || {}, rtime = remote.time || {}, btime = b.time || {};
    merged.time = clone(ltime);
    merged.time.sessions = mergeList('time.sessions', btime.sessions || [], ltime.sessions || [], rtime.sessions || [], conflicts);
    merged.time.running = mergeRecord(btime.running, ltime.running, rtime.running, 'time.running', conflicts);
    const lui = local.ui || {}, rui = remote.ui || {}, bui = b.ui || {};
    merged.ui = clone(lui);
    if (!Object.keys(bui).length) {
      merged.ui.focusTaskId = lui.focusTaskId ? lui.focusTaskId : (rui.focusTaskId || null);
    } else {
      merged.ui.focusTaskId = pickScalar(bui.focusTaskId, lui.focusTaskId, rui.focusTaskId, 'ui.focusTaskId', conflicts);
    }
    const lmgs = (local.ai || {}).messages || [], rmgs = (remote.ai || {}).messages || [], bmgs = (b.ai || {}).messages || [];
    merged.ai = clone(local.ai || {});
    merged.ai.messages = mergeMessages(bmgs, lmgs, rmgs);
    return { merged: normalizeWorkspace(merged), conflicts };
  }

  /* ===================== GitHub API ===================== */
  function ghError(statusCode, message) {
    const e = new Error(message);
    e.status = statusCode;
    return e;
  }
  function parseRepo(value) {
    let s = String(value || '').trim();
    s = s.replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/^\/+|\/+$/g, '');
    if (/\.git$/i.test(s)) s = s.slice(0, -4);
    const parts = s.split('/').filter(Boolean);
    if (parts.length !== 2 || !parts.every((p) => /^[A-Za-z0-9_.-]+$/.test(p))) {
      throw ghError(400, '仓库格式应为「用户名/仓库名」，例如 comperw/WorkSpace');
    }
    return parts[0] + '/' + parts[1];
  }
  function syncPaths(c) {
    const repo = parseRepo(c.repo);
    const branch = String(c.branch || 'main').trim() || 'main';
    const path = String(c.path || 'workspace.json').trim().replace(/^\/+|\/+$/g, '') || 'workspace.json';
    return { repo, branch, path };
  }
  function encPath(path) { return path.split('/').map((p) => encodeURIComponent(p)).join('/'); }
  function bytesToB64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  function b64ToBytes(b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function ghRequest(c, method, apiPath, payload, opts = {}) {
    const token = String((c || cfg).token || '').trim();
    if (!token) throw ghError(401, '还没填写 GitHub Token');
    if (origFetch == null) throw ghError(0, '当前浏览器不支持 fetch');
    const headers = {
      Authorization: 'Bearer ' + token,
      Accept: opts.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    let body;
    if (payload !== undefined && payload !== null) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      body = JSON.stringify(payload);
    }
    let resp;
    try {
      resp = await origFetch(GH_API + apiPath, { method, headers, body, cache: 'no-store' });
    } catch (_) {
      throw ghError(0, '连不上 GitHub，请检查手机网络');
    }
    if (!resp.ok) {
      let raw = '';
      try { raw = await resp.text(); } catch (_) { /* ignore */ }
      let detail = '';
      try { detail = String((JSON.parse(raw) || {}).message || ''); } catch (_) { /* ignore */ }
      if (resp.status === 401) {
        throw ghError(401, 'GitHub Token 无效或已过期，请重新填写');
      } else if (resp.status === 403) {
        if (/rate limit/i.test(raw)) throw ghError(403, 'GitHub API 调用次数达上限，稍后再试');
        throw ghError(403, 'Token 没有这个仓库的读写权限（需要 Contents: Read and write）');
      } else if (resp.status === 404) {
        throw ghError(404, '找不到仓库、分支或文件，请检查仓库名、分支和文件路径');
      } else if (resp.status === 409 || resp.status === 422) {
        throw ghError(resp.status, 'GitHub 上的文件刚被其他设备改动，稍后重试');
      } else if (resp.status >= 500) {
        throw ghError(resp.status, 'GitHub 服务暂时不可用，稍后会自动重试');
      }
      throw ghError(resp.status, 'GitHub 返回错误（HTTP ' + resp.status + '）' + (detail ? '：' + detail.slice(0, 100) : ''));
    }
    if (opts.raw) return new Uint8Array(await resp.arrayBuffer());
    const text = await resp.text();
    return text ? JSON.parse(text) : {};
  }

  async function ghGetFile(c) {
    const { repo, branch, path } = syncPaths(c || cfg);
    const api = '/repos/' + repo + '/contents/' + encPath(path) + '?ref=' + encodeURIComponent(branch);
    let data;
    try {
      data = await ghRequest(c, 'GET', api);
    } catch (e) {
      if (e.status !== 404) throw e;
      // 确认是文件不存在，还是仓库/分支写错
      await ghRequest(c, 'GET', '/repos/' + repo);
      try {
        await ghRequest(c, 'GET', '/repos/' + repo + '/branches/' + encodeURIComponent(branch));
      } catch (be) {
        if (be.status === 404) throw ghError(404, '仓库里没有分支「' + branch + '」，请检查分支名');
        throw be;
      }
      return null;
    }
    if (!data || data.type !== 'file') throw ghError(0, '仓库里的「' + path + '」不是文件，请换一个路径');
    let bytes;
    if (data.encoding === 'base64' && typeof data.content === 'string' && data.content.trim()) {
      bytes = b64ToBytes(data.content);
    } else if (typeof data.size === 'number' && data.size > 0) {
      bytes = await ghRequest(c, 'GET', api, null, { raw: true });
    } else {
      throw ghError(0, '远端文件内容为空或格式不受支持');
    }
    let ws;
    try {
      ws = JSON.parse(new TextDecoder('utf-8').decode(bytes));
    } catch (_) {
      throw ghError(0, '远端文件不是合法的 JSON，已停止同步');
    }
    if (!ws || ws.schema !== 1) throw ghError(0, '远端文件不是工作台数据（schema 不是 1），已停止同步');
    return { sha: data.sha || '', workspace: normalizeWorkspace(ws) };
  }

  async function ghGetLatestCommit(c) {
    const { repo, branch, path } = syncPaths(c || cfg);
    const api = '/repos/' + repo + '/commits?path=' + encodeURIComponent(path) + '&sha=' + encodeURIComponent(branch) + '&per_page=1';
    const arr = await ghRequest(c, 'GET', api);
    return Array.isArray(arr) && arr[0] ? String(arr[0].sha || '') : '';
  }

  async function ghPutFile(c, ws, sha) {
    const { repo, branch, path } = syncPaths(c || cfg);
    const content = bytesToB64(new TextEncoder().encode(JSON.stringify(ws, null, 2)));
    const payload = {
      message: 'workbench mobile sync ' + new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      content,
      branch
    };
    if (sha) payload.sha = sha;
    try {
      const data = await ghRequest(c, 'PUT', '/repos/' + repo + '/contents/' + encPath(path), payload);
      return {
        sha: String((data.content || {}).sha || ''),
        commit: String((data.commit || {}).sha || '')
      };
    } catch (e) {
      if (e.status === 422 || e.status === 409) throw ghError(e.status, 'GitHub 上的文件刚被其他设备改动');
      throw e;
    }
  }

  async function validateRemote(c) {
    const { repo, branch, path } = syncPaths(c);
    const info = await ghRequest(c, 'GET', '/repos/' + repo);
    if (info && info.private === false) {
      throw ghError(400, '这个仓库是公开仓库，工作台数据必须放在私有仓库里');
    }
    await ghRequest(c, 'GET', '/repos/' + repo + '/branches/' + encodeURIComponent(branch));
    const remote = await ghGetFile(c);
    if (!remote) throw ghError(404, '仓库里没有找到「' + path + '」，请检查文件路径');
    return remote;
  }

  /* ===================== 同步状态 ===================== */
  function syncStateMeta(s) {
    if (!s || !s.configured) return { label: '未连接', dot: 'gray', cls: '' };
    switch (s.state) {
      case 'synced': return { label: '已同步', dot: 'green', cls: '' };
      case 'syncing': return { label: '同步中', dot: 'blue', cls: 'info' };
      case 'pending': return { label: '待同步', dot: 'amber', cls: 'warn' };
      case 'offline': return { label: '离线', dot: 'amber', cls: 'warn' };
      case 'error': return { label: '同步出错', dot: 'red', cls: 'err' };
      default: return { label: '已同步', dot: 'green', cls: '' };
    }
  }
  function publicSync() {
    const configured = isConfigured(cfg);
    return {
      enabled: !!cfg.enabled,
      repo: cfg.repo || '',
      branch: cfg.branch || 'main',
      path: cfg.path || 'workspace.json',
      hasToken: !!String(cfg.token || '').trim(),
      configured,
      state: configured ? status.state : 'disabled',
      message: configured ? status.message : '尚未连接 GitHub 仓库',
      lastSyncAt: cfg.lastSyncAt || '',
      appliedAt: appliedAt,
      conflicts: conflictsCount
    };
  }
  function setState(state, message) {
    status = { state, message: message || '' };
    updateUi();
  }
  function fmtSyncTime(v) {
    if (!v) return '';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (d.toDateString() === now.toDateString()) return '今天 ' + hm;
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + hm;
  }

  async function saveCache(ws) {
    cache = ws ? { ws: clone(ws), savedAt: Date.now() } : null;
    if (cache) await storeSet('cache', cache);
  }
  async function saveBase(ws, sha, commit) {
    base = ws ? { ws: clone(ws), sha: sha || '', commit: commit || '', syncedAt: Date.now() } : null;
    if (base) await storeSet('base', base);
  }
  async function saveConflictBackup(localWs, remoteWs, conflicts) {
    if (!conflicts || !conflicts.length) return;
    const list = (await storeGet('conflicts')) || [];
    list.unshift({ at: nowIso(), conflicts: conflicts.slice(0, 30), local: localWs || null, remote: remoteWs || null });
    while (list.length > 5) list.pop();
    await storeSet('conflicts', list);
    conflictsCount = conflicts.length;
  }
  function isOfflineErr(e) {
    return !e || e.status === 0 || e.status >= 500 || (typeof navigator !== 'undefined' && navigator.onLine === false);
  }
  function hasLocalChanges() {
    if (!cache || !cache.ws) return false;
    if (!base || !base.ws) return true;
    return semantic(cache.ws) !== semantic(base.ws);
  }

  async function syncNow(opts = {}) {
    if (syncInFlight) return syncInFlight;
    if (!isConfigured()) {
      setState('disabled', '尚未连接 GitHub 仓库');
      return publicSync();
    }
    clearTimeout(pushTimer); pushTimer = null;
    syncInFlight = (async () => {
      setState('syncing', opts.silent ? status.message || '正在同步…' : '正在同步…');
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const localWs = cache && cache.ws ? cache.ws : null;
          let preCommit = '';
          try { preCommit = await ghGetLatestCommit(cfg); } catch (_) { /* 非关键 */ }
          const remote = await ghGetFile(cfg);
          if (!remote) {
            if (!localWs) throw ghError(404, '仓库里没有找到「' + cfg.path + '」，请检查文件路径');
            const res = await ghPutFile(cfg, localWs, null);
            await saveBase(localWs, res.sha, res.commit);
            cfg.lastSha = res.sha; cfg.lastRemoteCommit = res.commit; cfg.lastSyncAt = nowIso(); saveCfg();
            lastPollAt = Date.now();
            setState('synced', '已推送到 GitHub');
            return publicSync();
          }
          const b = base && base.ws ? base : null;
          const remoteChanged = !b || b.sha !== remote.sha;
          let merged, conflicts = [];
          if (b && !remoteChanged) {
            // 远端没变：如果本地有改动就用本地，没有就用远端最新
            merged = localWs || remote.workspace;
          } else if (b && remoteChanged) {
            const out = mergeWorkspaces(b.ws, localWs || remote.workspace, remote.workspace);
            merged = out.merged; conflicts = out.conflicts;
          } else if (!b && localWs) {
            const out = mergeWorkspaces(null, localWs, remote.workspace);
            merged = out.merged; conflicts = out.conflicts;
          } else {
            merged = remote.workspace;
          }
          const localChanged = !localWs || semantic(merged) !== semantic(localWs);
          const needPush = semantic(merged) !== semantic(remote.workspace);
          let newSha = remote.sha, newCommit = (b && b.commit) || '';
          if (needPush) {
            let res;
            try {
              res = await ghPutFile(cfg, merged, remote.sha);
            } catch (pe) {
              if ((pe.status === 409 || pe.status === 422) && attempt < 2) {
                await sleep(600 * (attempt + 1));
                continue;
              }
              throw pe;
            }
            newSha = res.sha || newSha; newCommit = res.commit || newCommit;
          } else if (remoteChanged || !newCommit) {
            newCommit = preCommit || newCommit;
            if (!newCommit) { try { newCommit = await ghGetLatestCommit(cfg); } catch (_) { /* 非关键 */ } }
          }
          await saveCache(merged);
          await saveBase(merged, newSha, newCommit);
          if (conflicts.length) await saveConflictBackup(localWs, remote.workspace, conflicts);
          else conflictsCount = 0;
          cfg.lastSha = newSha; cfg.lastRemoteCommit = newCommit; cfg.lastSyncAt = nowIso(); saveCfg();
          lastPollAt = Date.now();
          if (localChanged) bumpAppliedAt();
          let msg;
          if (conflicts.length) msg = '已合并并同步 · ' + conflicts.length + ' 条冲突已备份';
          else if (needPush && localChanged) msg = '已合并并同步';
          else if (needPush) msg = '已推送到 GitHub';
          else if (localChanged) msg = '已拉取其他设备的更新';
          else msg = '已是最新';
          setState('synced', msg);
          return publicSync();
        } catch (e) {
          if ((e.status === 409 || e.status === 422) && attempt < 2) {
            await sleep(600 * (attempt + 1));
            continue;
          }
          const state = isOfflineErr(e) ? 'offline' : 'error';
          setState(state, e.message || '同步失败');
          return publicSync();
        }
      }
      setState('error', '同步冲突，请稍后再试');
      return publicSync();
    })();
    try { return await syncInFlight; }
    finally {
      syncInFlight = null;
      if (hasLocalChanges()) schedulePush(4000);
    }
  }

  function schedulePush(delay) {
    if (!isConfigured()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = null; syncNow({ silent: true }).catch(() => {}); }, typeof delay === 'number' ? delay : 3000);
  }

  async function pollRemote(force) {
    if (!isConfigured() || !cache || !cache.ws) return;
    if (syncInFlight) return;
    const now = Date.now();
    if (!force && now - lastPollAt < 12000) return;
    lastPollAt = now;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (hasLocalChanges() || status.state !== 'synced') setState('offline', '手机当前离线，改动先保存在本机');
      return;
    }
    if (hasLocalChanges()) { schedulePush(500); return; }
    try {
      const latest = await ghGetLatestCommit(cfg);
      if (!latest) return;
      if (!base || !base.commit) {
        // 没有 commit 记录时，拉一次完整数据确认
        if (!lastPullAttempt || now - lastPullAttempt > 60000) { lastPullAttempt = now; await syncNow({ silent: true }); }
        return;
      }
      if (latest !== base.commit) {
        lastPullAttempt = now;
        await syncNow({ silent: true });
      } else if (status.state !== 'synced') {
        setState('synced', '已是最新');
      }
    } catch (e) {
      if (isOfflineErr(e)) setState('offline', '连不上 GitHub，稍后会自动重试');
      else setState('error', e.message || '同步失败');
    }
  }

  /* ===================== 首次设置界面 ===================== */
  function ensureSetupRoot() {
    let root = document.getElementById('ghSetupRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'ghSetupRoot';
      document.body.appendChild(root);
    }
    return root;
  }
  function showSetup(errorMsg) {
    return new Promise((resolve) => {
      const root = ensureSetupRoot();
      const existing = String(cfg.token || '').trim();
      root.innerHTML = `<div class="gh-setup-mask">
        <div class="gh-setup-card">
          <div class="gh-setup-brand"><div class="logo"><svg viewBox="0 0 24 24"><path d="M5 16.5 12 5l7 11.5"/><path d="M8.5 17h7"/></svg></div><div><b>WorkSpace</b><span>手机端</span></div></div>
          <h2>连接你的 GitHub 仓库</h2>
          <p class="gh-setup-lead">手机直接读写私有仓库里的工作台数据，不用和电脑连同一个 Wi-Fi，电脑关机也能用。</p>
          <div class="gh-setup-steps">
            <span>1. 数据存在私有仓库</span><span>2. Token 只存这台手机</span><span>3. 改完自动同步</span>
          </div>
          <form id="ghSetupForm" novalidate>
            <label class="gh-field"><span>仓库（用户名/仓库名）</span><input id="ghSetupRepo" type="text" value="${escapeHtml(cfg.repo || DEFAULT_REPO)}" placeholder="comperw/WorkSpace" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
            <div class="gh-field-row">
              <label class="gh-field"><span>分支</span><input id="ghSetupBranch" type="text" value="${escapeHtml(cfg.branch || DEFAULT_BRANCH)}" placeholder="main" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
              <label class="gh-field"><span>文件路径</span><input id="ghSetupPath" type="text" value="${escapeHtml(cfg.path || DEFAULT_PATH)}" placeholder="workspace.json" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
            </div>
            <label class="gh-field"><span>GitHub Token${existing ? '（已保存在这台手机，留空表示不改）' : ''}</span><input id="ghSetupToken" type="password" placeholder="${existing ? '已保存，留空不修改' : 'github_pat_…'}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
            <div class="gh-setup-hint">建议新建一个 Fine-grained Token，只授权私有仓库 <b>WorkSpace</b> 的 <b>Contents: Read and write</b>。Token 只保存在这台手机的浏览器里，不会上传到任何服务器。<a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">去 GitHub 创建 Token</a></div>
            <div class="gh-setup-error" id="ghSetupError" ${errorMsg ? '' : 'hidden'}>${escapeHtml(errorMsg || '')}</div>
            <button type="submit" class="btn-primary gh-setup-submit" id="ghSetupSubmit">${existing ? '重新连接' : '连接并加载工作台'}</button>
          </form>
          <p class="gh-setup-foot">你的工作台数据只存在私有仓库和这台手机本地；前端页面代码是公开的，但不包含任何数据或 Token。</p>
        </div>
      </div>`;
      const form = root.querySelector('#ghSetupForm');
      const err = root.querySelector('#ghSetupError');
      const submit = root.querySelector('#ghSetupSubmit');
      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (submit.disabled) return;
        const repo = form.querySelector('#ghSetupRepo').value.trim();
        const branch = form.querySelector('#ghSetupBranch').value.trim() || 'main';
        const path = form.querySelector('#ghSetupPath').value.trim() || 'workspace.json';
        const tokenInput = form.querySelector('#ghSetupToken').value.trim();
        const token = tokenInput || existing;
        err.hidden = true;
        if (!repo) { showErr('先填仓库，例如 comperw/WorkSpace'); return; }
        if (!token) { showErr('还要填 GitHub Token，点上面的链接可以去创建'); return; }
        const candidate = Object.assign({}, cfg, { enabled: true, repo, branch, path, token });
        submit.disabled = true; submit.textContent = '正在连接 GitHub…';
        try {
          const sameTarget = cfg.repo === candidate.repo && cfg.branch === candidate.branch && cfg.path === candidate.path;
          await validateRemote(candidate);
          cfg = candidate;
          saveCfg();
          if (!sameTarget) {
            cache = null; base = null;
            await storeSet('cache', null); await storeSet('base', null);
          }
          // 重新拉一次，拿最新基线并完成合并
          await bootPullWith(candidate);
          root.innerHTML = '';
          resolve();
        } catch (e) {
          showErr(e.message || '连接失败，请检查仓库和 Token');
          submit.disabled = false; submit.textContent = existing ? '重新连接' : '连接并加载工作台';
        }
        function showErr(msg) { err.textContent = msg; err.hidden = false; }
      });
    });
  }
  function escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ===================== 启动拉取 ===================== */
  async function bootPullWith(c) {
    setState('syncing', '正在从 GitHub 读取工作台…');
    try {
      let latestCommit = '';
      try { latestCommit = await ghGetLatestCommit(c); } catch (_) { /* 非关键 */ }
      const remote = await ghGetFile(c);
      if (!remote) {
        if (cache && cache.ws) {
          const res = await ghPutFile(c, cache.ws, null);
          await saveBase(cache.ws, res.sha, res.commit);
          c.lastSha = res.sha; c.lastRemoteCommit = res.commit; c.lastSyncAt = nowIso(); saveCfg();
          lastPollAt = Date.now();
          if (status.state === 'syncing') setState('synced', '已推送到 GitHub');
          return true;
        }
        throw ghError(404, '仓库里没有找到「' + c.path + '」，请检查文件路径');
      }
      if (cache && cache.ws) {
        const localBefore = cache.ws;
        const out = mergeWorkspaces(base && base.ws ? base.ws : null, localBefore, remote.workspace);
        const merged = out.merged;
        const needPush = semantic(merged) !== semantic(remote.workspace);
        const localChanged = semantic(merged) !== semantic(localBefore);
        if (needPush) {
          const res = await ghPutFile(c, merged, remote.sha);
          await saveCache(merged);
          await saveBase(merged, res.sha, res.commit);
          c.lastSha = res.sha; c.lastRemoteCommit = res.commit || latestCommit; c.lastSyncAt = nowIso(); saveCfg();
          if (out.conflicts.length) await saveConflictBackup(localBefore, remote.workspace, out.conflicts);
          lastPollAt = Date.now();
          if (localChanged) bumpAppliedAt();
          setState('synced', out.conflicts.length ? '已合并并同步 · ' + out.conflicts.length + ' 条冲突已备份' : '已合并并同步');
        } else {
          await saveCache(merged);
          await saveBase(remote.workspace, remote.sha, latestCommit);
          c.lastSha = remote.sha; c.lastRemoteCommit = latestCommit; c.lastSyncAt = nowIso(); saveCfg();
          if (out.conflicts.length) await saveConflictBackup(localBefore, remote.workspace, out.conflicts);
          lastPollAt = Date.now();
          if (localChanged) bumpAppliedAt();
          setState('synced', out.conflicts.length ? '已合并 · ' + out.conflicts.length + ' 条冲突已备份' : (localChanged ? '已拉取其他设备的更新' : '已是最新'));
        }
      } else {
        await saveCache(remote.workspace);
        await saveBase(remote.workspace, remote.sha, latestCommit);
        c.lastSha = remote.sha; c.lastRemoteCommit = latestCommit; c.lastSyncAt = nowIso(); saveCfg();
        lastPollAt = Date.now();
        setState('synced', '已从 GitHub 加载');
      }
      return true;
    } catch (e) {
      if (isOfflineErr(e)) setState('offline', e.message || '连不上 GitHub');
      else setState('error', e.message || '同步失败');
      throw e;
    }
  }

  /* ===================== API 路由（拦截前端 /api/*） ===================== */
  function jsonResponse(data, status) {
    return new Response(JSON.stringify(data == null ? {} : data), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
  function apiError(status, message) {
    return jsonResponse({ error: 'api_error', message }, status);
  }
  function publicConfig() {
    const s = publicSync();
    return {
      dataPath: 'GitHub · ' + s.repo + ' · ' + s.path,
      hasKey: false,
      model: '',
      baseUrl: '',
      device: '手机独立版',
      appVersion: VERSION,
      standalone: true,
      sync: s,
      lanAccess: false,
      lanUrls: []
    };
  }

  async function handleApi(path, init) {
    const method = String((init && init.method) || 'GET').toUpperCase();
    const cleanPath = path.split('?')[0];
    let body = null;
    if (init && typeof init.body === 'string' && init.body) {
      try { body = JSON.parse(init.body); } catch (_) { body = null; }
    }
    if (cleanPath === '/api/health') {
      return jsonResponse({ ok: true, version: VERSION, device: '手机独立版', standalone: true });
    }
    if (cleanPath === '/api/workspace') {
      if (method === 'GET') {
        if (!cache || !cache.ws) return apiError(503, '工作台数据还没加载，请稍候重试');
        return jsonResponse(cache.ws);
      }
      if (method === 'PUT') {
        if (!body || body.schema !== 1) return apiError(400, '工作台数据格式不正确');
        await saveCache(body);
        if (isConfigured()) {
          setState('pending', '已保存到本机，准备同步到 GitHub');
          schedulePush(2200);
        }
        return jsonResponse({ ok: true });
      }
    }
    if (cleanPath === '/api/config') {
      if (method === 'GET') return jsonResponse(publicConfig());
      if (method === 'PUT') {
        const syncBody = body && body.sync;
        if (syncBody) {
          if (syncBody.clearToken) cfg.token = '';
          if (syncBody.token) cfg.token = String(syncBody.token).trim();
          let targetChanged = false;
          if (typeof syncBody.repo === 'string' && syncBody.repo.trim() !== cfg.repo) { cfg.repo = syncBody.repo.trim(); targetChanged = true; }
          if (typeof syncBody.branch === 'string' && syncBody.branch.trim() && syncBody.branch.trim() !== cfg.branch) { cfg.branch = syncBody.branch.trim(); targetChanged = true; }
          if (typeof syncBody.path === 'string' && syncBody.path.trim() && syncBody.path.trim() !== cfg.path) { cfg.path = syncBody.path.trim(); targetChanged = true; }
          if (typeof syncBody.enabled === 'boolean') cfg.enabled = syncBody.enabled;
          if (targetChanged) {
            cache = null; base = null;
            await storeSet('cache', null); await storeSet('base', null);
            cfg.lastSha = ''; cfg.lastRemoteCommit = '';
            bumpAppliedAt(); conflictsCount = 0;
          }
          saveCfg();
          if (!cfg.token || !cfg.enabled) setState('disabled', cfg.enabled ? '未填写 Token' : '同步已停用');
        }
        // 独立版不支持 AI 接口和本机 Key，忽略 AI 相关字段
        return jsonResponse(publicConfig());
      }
    }
    if (cleanPath === '/api/sync/status') {
      // 每 5 秒会来问一次；真正访问 GitHub 做轻量检查最多约 15 秒一次
      if (isConfigured() && cache && cache.ws) {
        if (navigator.onLine === false) {
          if (hasLocalChanges()) setState('offline', '手机当前离线，改动先保存在本机');
        } else {
          pollRemote(false).catch(() => {});
        }
      }
      return jsonResponse(publicSync());
    }
    if (cleanPath === '/api/sync/test') {
      if (!String(cfg.token || '').trim()) return apiError(400, '先填写 GitHub Token');
      if (!String(cfg.repo || '').trim()) return apiError(400, '先填写仓库，例如 comperw/WorkSpace');
      try {
        await validateRemote(cfg);
        return jsonResponse({ ok: true, message: '连接成功' });
      } catch (e) {
        return apiError(e.status && e.status >= 400 && e.status < 500 ? e.status : 502, e.message || '连接测试失败');
      }
    }
    if (cleanPath === '/api/sync/now') {
      const res = await syncNow({ silent: false });
      return jsonResponse(res);
    }
    if (cleanPath === '/api/sample') {
      return apiError(422, '手机独立版不提供示例数据，避免覆盖真实工作台');
    }
    if (cleanPath === '/api/ai/chat' || cleanPath === '/api/ai/polish') {
      return apiError(422, '手机独立版暂不支持 AI 美化和知夏，请在电脑端工作台使用');
    }
    if (cleanPath === '/api/assets/upload') {
      return apiError(422, '手机独立版不上传大文件到 GitHub，请在电脑端素材库上传；这里可以点「添加素材」记录路径或网址');
    }
    if (cleanPath === '/api/assets/open' || cleanPath === '/api/assets/reveal' || cleanPath === '/api/assets/reveal-dir') {
      return apiError(422, '手机独立版不能打开电脑上的本地文件');
    }
    if (cleanPath.startsWith('/api/assets/file/')) {
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#F5F7FA"/><text x="80" y="54" text-anchor="middle" font-size="12" fill="#94A3B8">本机素材 · 需在电脑查看</text></svg>', { status: 200, headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
    }
    return apiError(404, '手机独立版没有这个接口：' + cleanPath);
  }

  if (origFetch) {
    window.fetch = function (input, init) {
      let url = '';
      if (typeof input === 'string') url = input;
      else if (input && typeof input.url === 'string') url = input.url;
      let path = '';
      try {
        const u = new URL(url, location.href);
        if (u.origin === location.origin) path = u.pathname;
      } catch (_) { /* ignore */ }
      if (path === '/api' || path.startsWith('/api/')) {
        return handleApi(path + (url.includes('?') ? url.slice(url.indexOf('?')) : ''), init || {});
      }
      return origFetch(input, init);
    };
  }

  /* ===================== 界面增强（状态按钮 / 同步弹层） ===================== */
  function mountSyncButton() {
    const tbRight = document.querySelector('.tb-right');
    if (!tbRight || document.getElementById('ghSyncBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'ghSyncBtn';
    btn.className = 'gh-sync-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'GitHub 同步状态');
    btn.innerHTML = '<svg class="ic"><use href="#i-cloud"/></svg><i class="gh-dot gray"></i>';
    btn.addEventListener('click', openSyncSheet);
    const search = tbRight.querySelector('.search-pill');
    if (search) tbRight.insertBefore(btn, search); else tbRight.prepend(btn);
    updateUi();
  }
  function updateUi() {
    const btn = document.getElementById('ghSyncBtn');
    if (btn) {
      const s = publicSync();
      const m = syncStateMeta(s);
      const dot = btn.querySelector('.gh-dot');
      if (dot) dot.className = 'gh-dot ' + m.dot;
      btn.title = 'GitHub 同步：' + m.label;
      btn.classList.toggle('is-busy', s.state === 'syncing');
    }
    const sheet = document.getElementById('ghSyncSheet');
    if (sheet) renderSyncSheetContent(sheet);
  }
  function openSyncSheet() {
    let root = document.getElementById('ghSyncSheetRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'ghSyncSheetRoot';
      document.body.appendChild(root);
    }
    if (document.getElementById('ghSyncSheet')) { closeSyncSheet(); return; }
    root.innerHTML = '<div class="gh-sheet-mask"><div class="gh-sheet" id="ghSyncSheet" role="dialog" aria-modal="true" aria-label="GitHub 同步"></div></div>';
    root.querySelector('.gh-sheet-mask').addEventListener('click', (e) => { if (e.target.classList.contains('gh-sheet-mask')) closeSyncSheet(); });
    renderSyncSheetContent(root.querySelector('#ghSyncSheet'));
  }
  function closeSyncSheet() {
    const root = document.getElementById('ghSyncSheetRoot');
    if (root) root.innerHTML = '';
  }
  function renderSyncSheetContent(el) {
    if (!el) return;
    const s = publicSync();
    const m = syncStateMeta(s);
    const repoShort = s.repo || '未配置仓库';
    const lastTxt = s.lastSyncAt ? '上次同步：' + fmtSyncTime(s.lastSyncAt) : '';
    const msg = s.message || '';
    el.innerHTML = `<div class="sheet-grab"></div>
      <div class="sheet-head"><h3>GitHub 同步</h3><span class="sheet-sub">${escapeHtml(repoShort)}</span><button class="sheet-close" id="ghSheetClose" aria-label="关闭"><svg class="ic"><use href="#i-x"/></svg></button></div>
      <div class="gh-sync-status"><i class="gh-dot ${m.dot}"></i><div><b>${escapeHtml(m.label)}</b><span>${escapeHtml(msg)}</span>${lastTxt ? `<em>${escapeHtml(lastTxt)}</em>` : ''}</div></div>
      <div class="gh-sync-actions">
        <button class="btn-primary" id="ghSheetNow" ${s.state === 'syncing' ? 'disabled' : ''}>${s.state === 'syncing' ? '正在同步…' : '立即同步'}</button>
        <button class="btn-outline" id="ghSheetSettings">打开同步设置</button>
      </div>
      <p class="gh-sheet-note">数据直接读写 GitHub 私有仓库里「${escapeHtml(s.path)}」。修改后约 2 秒自动推送；其它设备改动会在打开或切回本页时自动合并。</p>`;
    el.querySelector('#ghSheetClose').addEventListener('click', closeSyncSheet);
    el.querySelector('#ghSheetNow').addEventListener('click', async () => {
      const btn = document.getElementById('ghSheetNow');
      if (btn) { btn.disabled = true; btn.textContent = '正在同步…'; }
      await syncNow({ silent: false }).catch(() => {});
      renderSyncSheetContent(el);
    });
    el.querySelector('#ghSheetSettings').addEventListener('click', () => {
      closeSyncSheet();
      const target = Array.from(document.querySelectorAll('[data-nav="settings"], [data-tab="settings"]'))[0];
      if (target) target.click();
      else { location.hash = '#settings'; }
    });
  }

  function mountSetupStyles() { /* styles live in standalone.css */ }

  async function ready() {
    document.body.classList.add('standalone');
    if (!('indexedDB' in window)) console.warn('IndexedDB 不可用，将回退 localStorage');
    try {
      const savedCache = await storeGet('cache');
      if (savedCache && savedCache.ws) cache = savedCache;
      const savedBase = await storeGet('base');
      if (savedBase && savedBase.ws) base = savedBase;
    } catch (_) { /* ignore */ }
    if (!isConfigured(cfg)) {
      await showSetup();
    } else {
      try {
        await bootPullWith(cfg);
      } catch (e) {
        if (cache && cache.ws) {
          // 有缓存：允许离线打开
          if (status.state !== 'offline' && status.state !== 'error') setState(isOfflineErr(e) ? 'offline' : 'error', e.message || '连不上 GitHub');
        } else {
          await showSetup(e.message || '连接 GitHub 失败');
        }
      }
    }
    mountSyncButton();
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => { if (!document.hidden) pollRemote(false).catch(() => {}); }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isConfigured()) {
        if (hasLocalChanges()) schedulePush(500);
        else pollRemote(false).catch(() => {});
      }
    });
    window.addEventListener('online', () => { if (isConfigured()) { if (hasLocalChanges()) schedulePush(300); else pollRemote(true).catch(() => {}); } });
    window.addEventListener('offline', () => { if (isConfigured() && hasLocalChanges()) setState('offline', '手机离线，改动先保存在本机'); });
    return true;
  }

  window.WB_STANDALONE = true;
  window.WBGH = {
    version: VERSION,
    ready,
    syncNow: () => syncNow({ silent: false }),
    status: publicSync,
    resetSetup: () => showSetup(),
    _debug: {
      get cfg() { return Object.assign({}, cfg, { token: cfg.token ? '***' : '' }); },
      get cache() { return cache; },
      get base() { return base; },
      get status() { return publicSync(); },
      mergeWorkspaces
    }
  };

  if ('serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();