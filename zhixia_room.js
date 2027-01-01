/* ===== 知夏的小房间 · 动态作息（纯前端，无外部依赖）=====
 * 状态来源：当前时间（作息表）+ 工作台行为（专注计时 / 待办变化）+ 随机小动作
 * 调试：地址加 ?zxclock=23:40 预览某个时刻；?zxact=cat 固定预览某个状态
 * 控制台：ZhixiaRoom.setClock('08:45') / clearClock() / setAct('work') / refresh()
 */
(function () {
  'use strict';
  if (window.ZhixiaRoom) return;

  var ASSET = 'assets/zhixia/states/';
  var DATA = window.ZXR_DATA || {};
  var LAYERS = ['work', 'empty', 'nap', 'bedphone', 'bedsleep', 'stretch', 'cat'];

  var META = {
    work:     { layer: 'work',     label: '在写代码',     bubbleAt: [57, 31], pool: 'work' },
    focus:    { layer: 'work',     label: '一起专注中',   bubbleAt: [57, 31], pool: 'focus' },
    nap:      { layer: 'nap',      label: '午睡中',       bubbleAt: [55, 40], pool: 'nap' },
    bedphone: { layer: 'bedphone', label: '刷会儿手机',   bubbleAt: [23, 33], pool: 'bedphone' },
    bedsleep: { layer: 'bedsleep', label: '睡着了',       bubbleAt: [23, 33], pool: 'sleep' },
    stretch:  { layer: 'stretch',  label: '伸个懒腰',     bubbleAt: [57, 27], pool: 'stretch' },
    cat:      { layer: 'cat',      label: '在撸猫',       bubbleAt: [71, 43], pool: 'cat' },
    out:      { layer: 'empty',    label: '出门吃饭啦',   bubbleAt: null,     pool: '' },
    shower:   { layer: 'empty',    label: '洗澡中',       bubbleAt: null,     pool: '' }
  };

  function T(h, m) { return h * 60 + (m || 0); }

  // 工作日作息（周一到周五）
  var WEEKDAY = [
    { from: T(0, 0),   to: T(0, 40),  act: 'bedphone' },
    { from: T(0, 40),  to: T(7, 40),  act: 'bedsleep' },
    { from: T(7, 40),  to: T(8, 10),  act: 'bedphone', label: '赖床刷手机' },
    { from: T(8, 10),  to: T(8, 40),  act: 'stretch',  label: '起床伸个懒腰' },
    { from: T(8, 40),  to: T(11, 50), act: 'work' },
    { from: T(11, 50), to: T(13, 40), act: 'nap',      label: '午睡' },
    { from: T(13, 40), to: T(14, 0),  act: 'stretch',  label: '睡醒伸个懒腰' },
    { from: T(14, 0),  to: T(17, 30), act: 'work' },
    { from: T(17, 30), to: T(19, 0),  act: 'out',      label: '出门吃饭啦 · 19:00 回' },
    { from: T(19, 0),  to: T(22, 30), act: 'work' },
    { from: T(22, 30), to: T(23, 20), act: 'shower',   label: '洗澡中 · 马上回来' },
    { from: T(23, 20), to: T(24, 0),  act: 'bedphone' }
  ];

  // 周末作息（周六、周日，整体晚起一小时）
  var WEEKEND = [
    { from: T(0, 0),   to: T(1, 0),   act: 'bedphone' },
    { from: T(1, 0),   to: T(8, 40),  act: 'bedsleep' },
    { from: T(8, 40),  to: T(9, 20),  act: 'bedphone', label: '赖床刷手机' },
    { from: T(9, 20),  to: T(9, 50),  act: 'stretch',  label: '起床伸个懒腰' },
    { from: T(9, 50),  to: T(12, 0),  act: 'work' },
    { from: T(12, 0),  to: T(14, 0),  act: 'nap',      label: '午睡' },
    { from: T(14, 0),  to: T(14, 20), act: 'stretch',  label: '睡醒伸个懒腰' },
    { from: T(14, 20), to: T(18, 0),  act: 'work' },
    { from: T(18, 0),  to: T(19, 30), act: 'out',      label: '出门吃饭啦 · 19:30 回' },
    { from: T(19, 30), to: T(23, 0),  act: 'work' },
    { from: T(23, 0),  to: T(23, 50), act: 'shower',   label: '洗澡中 · 马上回来' },
    { from: T(23, 50), to: T(24, 0),  act: 'bedphone' }
  ];

  var POOL = {
    work: ['这个 bug 好烦', '等我跑完这遍', '你也在忙呀', '先喝口水', '这行写得不错', '别催，在敲了', '嗯…又报错了', '拉个分支先'],
    focus: ['来，一起专注', '计时开始，我陪你', '专心点哦', '我也戴上耳机了'],
    nap: ['眯十分钟…', '吃完就困', '午安，别吵我', '就睡一小会儿'],
    bedphone: ['刷五分钟就睡', '这个好好笑', '再看最后一集', '手机真好玩'],
    sleep: [],
    stretch: ['伸个懒腰——', '啊，活过来了', '脖子好酸', '歇会儿眼睛'],
    cat: ['咪咪今天好乖', '别睡啦陪我玩', '猫比代码可爱', '揉揉小猫咪'],
    done: ['划掉一个！', '可以啊', '又干掉一件', '这波稳', '漂亮，继续'],
    clear: ['全清啦！去撸猫', '今天真行', '搞定，奖励自己', '效率可以呀'],
    added: ['又来一件？', '加油加油', '记下了，去做吧'],
    late: ['速速去睡觉', '我先睡啦，你也早点', '一点半了喂']
  };

  var S = {
    el: null, root: null, stage: null, layers: {}, bubbleEl: null, statusEl: null,
    cur: null,
    focus: false, prevDone: null, prevOpen: null, prevTotal: null,
    transient: null, transientTimer: 0, bubbleTimer: 0,
    nextBreak: 0, nextChat: 0, nextIdle: 0, lastActive: Date.now(), lastAddToast: 0,
    late1Done: false, late2Done: false, lastDay: -1,
    clockMin: null, forceAct: null, tickTimer: 0
  };

  function nowMs() { return Date.now(); }

  function curDate() {
    var d = new Date();
    if (S.clockMin != null) {
      return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(S.clockMin / 60), S.clockMin % 60, 0);
    }
    return d;
  }

  function baseFor(d) {
    if (S.forceAct && META[S.forceAct]) return { act: S.forceAct, label: META[S.forceAct].label };
    var day = d.getDay();
    var list = (day === 0 || day === 6) ? WEEKEND : WEEKDAY;
    var mins = d.getHours() * 60 + d.getMinutes();
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (mins >= e.from && mins < e.to) return { act: e.act, label: e.label || META[e.act].label };
    }
    return { act: 'work', label: META.work.label };
  }

  function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function buildTemplate() {
    var html = '<div class="zxr" data-act="work"><div class="zxr-stage">';
    LAYERS.forEach(function (n) {
      var src = DATA[n] || (ASSET + n + '.webp');
      html += '<img class="zxr-layer" data-layer="' + n + '" src="' + src + '" alt="" draggable="false">';
    });
    html += '<div class="zxr-sun"></div><div class="zxr-tint"></div><div class="zxr-glow"></div>';
    html += '<div class="zxr-steam"><i></i><i></i><i></i></div><div class="zxr-lights">';
    var dots = [[4.2, 17.8], [6.8, 21.2], [9.6, 23.4], [12.6, 23.6], [15.6, 21.8], [18.4, 19.2], [21.4, 16.8]];
    dots.forEach(function (p, i) {
      html += '<i style="left:' + p[0] + '%;top:' + p[1] + '%;animation-delay:' + (i * 0.37).toFixed(2) + 's"></i>';
    });
    html += '</div><div class="zxr-zzz"><span>z</span><span>z</span><span>z</span></div>';
    html += '<div class="zxr-bubble"></div><div class="zxr-status"><i></i><span></span></div>';
    html += '</div></div>';
    return html;
  }

  function applyState(act, label, instant) {
    if (!S.root) return;
    var meta = META[act] || META.work;
    if (S.root.getAttribute('data-act') !== act) S.root.setAttribute('data-act', act);
    var layer = meta.layer;
    Object.keys(S.layers).forEach(function (n) {
      var img = S.layers[n];
      var on = (n === layer);
      if (instant) img.style.transition = 'none';
      if (on !== img.classList.contains('on')) img.classList.toggle('on', on);
      if (instant) { void img.offsetWidth; img.style.transition = ''; }
    });
    var text = label || meta.label;
    if (S.statusEl && S.statusEl.textContent !== text) S.statusEl.textContent = text;
    if (meta.bubbleAt && S.bubbleEl) {
      S.bubbleEl.style.left = meta.bubbleAt[0] + '%';
      S.bubbleEl.style.top = meta.bubbleAt[1] + '%';
    }
    S.cur = { act: act, label: text };
  }

  function showBubble(text, ms) {
    if (!S.bubbleEl || !text) return;
    S.bubbleEl.textContent = text;
    S.bubbleEl.classList.add('on');
    clearTimeout(S.bubbleTimer);
    S.bubbleTimer = setTimeout(function () {
      if (S.bubbleEl) S.bubbleEl.classList.remove('on');
    }, ms || 4200);
  }

  function pushTransient(act, sec, opts) {
    opts = opts || {};
    if (!META[act]) return;
    var label = opts.label || META[act].label;
    S.transient = { act: act, label: label, until: nowMs() + sec * 1000 };
    applyState(act, label);
    if (opts.bubble) showBubble(opts.bubble);
    clearTimeout(S.transientTimer);
    S.transientTimer = setTimeout(tick, sec * 1000 + 80);
  }

  function readFocus() {
    var el = document.querySelector('.today-timer-card .run-state');
    return !!(el && el.textContent.indexOf('进行中') >= 0);
  }

  function readTodos() {
    var card = document.querySelector('.today-todo-card');
    if (!card) return null;
    var rows = card.querySelectorAll('.todo-row');
    var done = card.querySelectorAll('.todo-row.done').length;
    return { total: rows.length, done: done, open: rows.length - done };
  }

  function tick() {
    if (!S.root) return;
    var t = nowMs();
    var d = curDate();
    var mins = d.getHours() * 60 + d.getMinutes();
    var base = baseFor(d);
    var focus = readFocus();

    // 跨天重置深夜提醒
    var dayKey = d.getDate();
    if (dayKey !== S.lastDay) { S.lastDay = dayKey; if (mins < 120) { S.late1Done = false; S.late2Done = false; } }

    // 专注计时：开始 / 结束
    if (focus !== S.focus) {
      if (focus) {
        if (base.act !== 'out' && base.act !== 'shower' && base.act !== 'bedsleep') {
          var fl = base.act === 'bedphone' ? '放下手机陪你专注' : '一起专注中';
          S.transient = null;
          applyState('focus', fl);
          showBubble(rand(POOL.focus));
        } else if (base.act === 'bedsleep') {
          S.transient = null;
          applyState('focus', '被拉起来陪你专注');
          showBubble('唔…陪你一会儿');
        }
      } else if (S.focus) {
        if (S.cur && (S.cur.act === 'focus')) {
          pushTransient('stretch', 9, { bubble: rand(POOL.stretch) });
        }
      }
      S.focus = focus;
    }

    // 待办变化：划掉一条 / 全清 / 新增
    var td = readTodos();
    if (td) {
      if (S.prevDone != null && td.done > S.prevDone) {
        if (!(S.transient && t < S.transient.until)) pushTransient('stretch', 7, { bubble: rand(POOL.done) });
        if (td.open === 0 && S.prevOpen > 0) {
          setTimeout(function () { pushTransient('cat', 22, { bubble: rand(POOL.clear) }); }, 7400);
        }
      } else if (S.prevTotal != null && td.total > S.prevTotal && td.done === S.prevDone) {
        if (t > S.lastAddToast + 6000) { S.lastAddToast = t; showBubble(rand(POOL.added), 3200); }
      }
      S.prevDone = td.done; S.prevOpen = td.open; S.prevTotal = td.total;
    }

    // 计算当前应显示的状态
    var act, label;
    if (S.transient && t < S.transient.until) {
      act = S.transient.act; label = S.transient.label;
    } else {
      S.transient = null;
      if (focus && base.act !== 'out' && base.act !== 'shower') {
        act = 'focus';
        label = base.act === 'bedsleep' ? '被拉起来陪你专注' : (base.act === 'bedphone' ? '放下手机陪你专注' : '一起专注中');
      } else {
        act = base.act; label = base.label;
      }
      // 写代码时段偶尔起身：伸懒腰 / 撸猫
      if (!focus && base.act === 'work' && t > S.nextBreak) {
        S.nextBreak = t + (170 + Math.random() * 190) * 1000;
        if (Math.random() < 0.8) {
          var pick = Math.random() < 0.55 ? 'stretch' : 'cat';
          var dur = pick === 'cat' ? 20 + Math.random() * 8 : 11 + Math.random() * 5;
          pushTransient(pick, dur, { bubble: Math.random() < 0.75 ? rand(POOL[pick]) : '' });
          return;
        }
      }
      // 长时间没人理：自己摸鱼
      if (t - S.lastActive > 40 * 60 * 1000 && base.act === 'work' && !focus && t > S.nextIdle) {
        S.nextIdle = t + 45 * 60 * 1000;
        pushTransient(Math.random() < 0.5 ? 'cat' : 'stretch', 45, { label: '摸会儿鱼', bubble: '摸会儿鱼先…' });
        return;
      }
    }

    if (!S.cur || S.cur.act !== act || S.cur.label !== label) applyState(act, label);

    // 偶尔自言自语
    if (t > S.nextChat) {
      S.nextChat = t + (150 + Math.random() * 150) * 1000;
      var pool = POOL[(META[act] || {}).pool || ''];
      if (pool && pool.length && S.bubbleEl && !S.bubbleEl.classList.contains('on')) showBubble(rand(pool));
    }

    // 深夜提醒（00:50 一次，01:30 后一次）
    if (!S.late1Done && mins >= 50 && mins < 60 && (focus || act === 'work')) {
      S.late1Done = true; showBubble('快睡吧，我困了');
    }
    if (!S.late2Done && mins >= 90 && mins < 180 && (focus || act === 'work' || act === 'focus')) {
      S.late2Done = true; showBubble('我先睡啦，你也早点');
    }
  }

  function mount(el) {
    if (!el) return;
    S.el = el;
    var fresh = !el.querySelector('.zxr');
    if (fresh) el.innerHTML = buildTemplate();
    S.root = el.querySelector('.zxr');
    S.stage = el.querySelector('.zxr-stage');
    S.layers = {};
    Array.prototype.forEach.call(el.querySelectorAll('.zxr-layer'), function (img) {
      S.layers[img.getAttribute('data-layer')] = img;
    });
    S.bubbleEl = el.querySelector('.zxr-bubble');
    S.statusEl = el.querySelector('.zxr-status span');
    var tintEl = el.querySelector('.zxr-tint');
    if (tintEl && DATA.empty) { var mu = 'url("' + DATA.empty + '")'; tintEl.style.webkitMaskImage = mu; tintEl.style.maskImage = mu; }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      S.root.classList.add('no-anim');
    }
    if (fresh) {
      // 首帧直接亮起当前作息对应的图层，避免淡入闪烁
      S.cur = null;
      var first = baseFor(curDate());
      applyState(first.act, first.label, true);
    }
    if (!S.tickTimer) {
      S.tickTimer = setInterval(tick, 12000);
      ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) {
        window.addEventListener(ev, function () { S.lastActive = nowMs(); }, { passive: true });
      });
      S.lastActive = nowMs();
      S.nextBreak = nowMs() + 110000;
      S.nextChat = nowMs() + 150000;
    }
    tick();
  }

  // 调试参数
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('zxclock')) {
      var parts = String(q.get('zxclock')).split(':');
      S.clockMin = ((parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0)) % 1440;
    }
    if (q.get('zxact') && META[q.get('zxact')]) S.forceAct = q.get('zxact');
  } catch (e) {}

  window.ZhixiaRoom = {
    mount: mount,
    refresh: tick,
    state: function () { return S.cur; },
    setClock: function (str) {
      var p = String(str).split(':');
      S.clockMin = ((parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0)) % 1440;
      tick();
    },
    clearClock: function () { S.clockMin = null; tick(); },
    setAct: function (a) { S.forceAct = (a && META[a]) ? a : null; S.transient = null; tick(); }
  };
})();
