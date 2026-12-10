(function () {
  'use strict';

  // ── State ──────────────────────────────────────────────────────────
  let deferredInstallPrompt = null;
  let cachedAlerts = [];

  const state = {
    tab:        'next',
    nextDir:    'city',
    schedRoute: 'ward',
    schedDir:   'city',
  };

  // ── DOM ────────────────────────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const timeEl              = $('current-time');
  const nextContainer       = $('next-departures-container');
  const schedContainer      = $('schedule-list-container');
  const alertsListContainer = $('alerts-list-container');

  // ── Helpers ────────────────────────────────────────────────────────
  function pad(n) { return String(n).padStart(2, '0'); }

  function parsetime(str) {
    const [h, m] = str.split(':').map(Number);
    return { h, m, total: h * 60 + m };
  }

  function fmt12(h, m) {
    const p = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 || 12}:${pad(m)} ${p}`;
  }

  function fmtTimeStr(str) {
    const { h, m } = parsetime(str);
    return fmt12(h, m);
  }

  function inSeason(routeId) {
    const r = ROUTES[routeId];
    if (r.yearRound) return true;
    const now   = new Date();
    const year  = now.getFullYear();
    const start = new Date(year, r.seasonStart.month, r.seasonStart.day);
    const end   = new Date(year, r.seasonEnd.month,   r.seasonEnd.day, 23, 59);
    return now >= start && now <= end;
  }

  function getCountdown(timeStr) {
    const { h, m } = parsetime(timeStr);
    const now    = new Date();
    const target = new Date(now);
    target.setHours(h, m, 0, 0);
    const diffMs = target - now;
    if (diffMs <= 0) return null;
    const totalSec = Math.ceil(diffMs / 1000);
    return {
      h:        Math.floor(totalSec / 3600),
      m:        Math.floor((totalSec % 3600) / 60),
      s:        totalSec % 60,
      totalSec,
      totalMin: Math.floor(totalSec / 60),
    };
  }

  function fmtCountdown(cd) {
    if (!cd) return null;
    if (cd.totalSec <= 30) return 'Boarding';
    if (cd.h > 0)          return `${cd.h}h ${pad(cd.m)}m`;
    if (cd.m > 0)          return `${cd.m}m ${pad(cd.s)}s`;
    return `${cd.s} s`;
  }

  function cdClass(cd) {
    if (!cd || cd.totalSec <= 30) return 'board';
    if (cd.totalMin <= 2)          return 'urgent';
    if (cd.totalMin <= 10)         return 'soon';
    return 'ok';
  }

  function nextDepartures(routeId, dir, n) {
    const times = SCHEDULE[routeId]?.[dir] ?? [];
    const now   = new Date();
    const nowM  = now.getHours() * 60 + now.getMinutes();
    return times
      .map(t => ({ str: t, ...parsetime(t) }))
      .filter(t => t.total > nowM)
      .slice(0, n);
  }

  // ── Next Tab ───────────────────────────────────────────────────────
  function renderNext() {
    nextContainer.innerHTML = Object.values(ROUTES).map(route => {
      const active  = inSeason(route.id);
      const nexts   = active ? nextDepartures(route.id, state.nextDir, 4) : [];
      const badgeCls = !active ? 'seasonal' : nexts.length === 0 ? 'done' : 'open';
      const badgeTxt = !active ? 'Off-season'
                     : nexts.length === 0 ? 'Done today' : 'Open';

      let body;
      if (!active) {
        const { seasonStart: ss, seasonEnd: se } = route;
        body = `<p class="no-service-msg">Seasonal — runs ${MONTHS[ss.month]} – ${MONTHS[se.month]}.</p>`;
      } else if (nexts.length === 0) {
        body = `<p class="no-service-msg">No more departures today.</p>`;
      } else {
        const cd      = getCountdown(nexts[0].str);
        const cdTxt   = fmtCountdown(cd) ?? 'Boarding';
        const cdCls   = cdClass(cd);
        const chips   = nexts.slice(1)
          .map(n => `<span class="upcoming-chip">${fmtTimeStr(n.str)}</span>`)
          .join('');
        body = `
          <div class="departure-main">
            <span class="departure-countdown ${cdCls}" data-countdown="${route.id}">${cdTxt}</span>
            <span class="departure-time">${fmtTimeStr(nexts[0].str)}</span>
          </div>
          <div class="upcoming-times">${chips}</div>`;
      }

      return `
        <div class="route-card">
          <div class="route-card-header">
            <div class="route-card-name">
              <div class="route-dot" style="background:${route.color}"></div>
              ${route.name}
            </div>
            <span class="route-badge ${badgeCls}">${badgeTxt}</span>
          </div>
          <div class="route-card-body">${body}</div>
        </div>`;
    }).join('');
  }

  function tickNextCountdowns() {
    Object.values(ROUTES).forEach(route => {
      const el = nextContainer.querySelector(`[data-countdown="${route.id}"]`);
      if (!el) return;
      if (!inSeason(route.id)) return;

      const nexts = nextDepartures(route.id, state.nextDir, 1);
      if (!nexts.length) { el.textContent = 'Done'; el.className = 'departure-countdown'; return; }

      const cd  = getCountdown(nexts[0].str);
      const txt = fmtCountdown(cd) ?? 'Boarding';
      const cls = cdClass(cd);
      if (el.textContent !== txt) el.textContent = txt;
      el.className = `departure-countdown ${cls}`;
    });
  }

  // ── Schedule Tab ───────────────────────────────────────────────────
  function renderSchedule() {
    const route  = ROUTES[state.schedRoute];
    if (!inSeason(state.schedRoute)) {
      const { seasonStart: ss, seasonEnd: se } = route;
      schedContainer.innerHTML = `
        <div class="seasonal-notice">
          <strong>Service not available</strong>
          ${route.name} ferry operates ${MONTHS[ss.month]} – ${MONTHS[se.month]}.
        </div>`;
      return;
    }

    const times  = SCHEDULE[state.schedRoute]?.[state.schedDir] ?? [];
    const now    = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    let   nextIdx = -1;

    if (!times.length) {
      schedContainer.innerHTML = '<p class="empty-state">No times available for this selection.</p>';
      return;
    }

    const items = times.map((t, i) => {
      const { total } = parsetime(t);
      const past      = total < nowMin;
      const isNext    = !past && nextIdx === -1 && (nextIdx = i, true);
      const cd        = isNext ? getCountdown(t) : null;
      const nextLabel = isNext && cd
        ? `<span class="s-next-label">Next · ${fmtCountdown(cd)}</span>`
        : '';
      return `
        <div class="schedule-item ${past ? 'past' : ''} ${isNext ? 'is-next' : ''}" data-t="${t}">
          <span class="s-num">${i + 1}</span>
          <span class="s-time">${fmtTimeStr(t)}</span>
          ${nextLabel}
        </div>`;
    }).join('');

    schedContainer.innerHTML = `<div class="schedule-list">${items}</div>`;

    setTimeout(() => {
      const el = schedContainer.querySelector('.is-next');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }

  function tickScheduleCountdowns() {
    const el = document.querySelector('.is-next');
    if (el === null) return;

    const now    = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const t = el.dataset.t;
    const { total } = parsetime(t);
    const past      = total < nowMin;

    const cd = past ? null : getCountdown(t);

    const nextLabel = document.createElement('span');
    nextLabel.className = 's-next-label';
    nextLabel.textContent = past ? 'Departed' : `Next · ${fmtCountdown(cd)}`;
    el.lastElementChild.replaceWith(nextLabel);
  }

  // ── Alerts ─────────────────────────────────────────────────────────
  function fmtAlertTime(isoStr) {
    if (!isoStr) return '';
    const d      = new Date(isoStr);
    const diffMs = Date.now() - d;
    const diffM  = Math.floor(diffMs / 60000);
    if (diffM < 1)  return 'Just now';
    if (diffM < 60) return `${diffM}m ago`;
    const diffH = Math.floor(diffM / 60);
    if (diffH < 24) return `${diffH}h ago`;
    return d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }

  function updateAlertBadge(list) {
    const badge  = $('alerts-badge');
    const banner = $('alert-banner');
    const bannerText = $('alert-banner-text');
    if (!badge) return;
    if (!list.length) {
      badge.hidden = true;
      if (banner) banner.hidden = true;
      return;
    }
    const lastSeen   = Number(localStorage.getItem('alerts-last-seen') ?? 0);
    const unseenList = list.filter(a => new Date(a.receivedAt).getTime() > lastSeen);
    const hasUnseen  = unseenList.length > 0;
    badge.hidden      = false;
    badge.textContent = list.length > 9 ? '9+' : String(list.length);
    badge.classList.toggle('seen', !hasUnseen);
    if (banner) {
      banner.hidden = !hasUnseen;
      if (hasUnseen && bannerText) {
        bannerText.textContent = unseenList.length === 1
          ? unseenList[0].title
          : `${unseenList.length} new alerts`;
      }
    }
  }

  function renderAlerts(alerts) {
    cachedAlerts = alerts ?? [];
    updateAlertBadge(cachedAlerts);

    if (!alertsListContainer) return;
    if (!cachedAlerts.length) {
      alertsListContainer.innerHTML = '<p class="empty-state">No active alerts.</p>';
      return;
    }
    alertsListContainer.innerHTML = cachedAlerts.map(a => `
      <div class="alert-card ${a.type}">
        <div class="alert-card-header">
          <span class="alert-type-badge">${a.type}</span>
          <span class="alert-time">${fmtAlertTime(a.receivedAt)}</span>
        </div>
        <div class="alert-card-title">${a.title}</div>
        <div class="alert-card-msg">${a.message}</div>
      </div>`).join('');
  }

  async function fetchAlerts() {
    try {
      const res = await fetch('/api/alerts');
      if (!res.ok) return;
      if (state.tab === 'alerts') {
        localStorage.setItem('alerts-last-seen', String(Date.now()));
      }
      renderAlerts(await res.json());
    } catch {
      // Offline or server error — keep existing list
    }
  }

  // ── Install prompt ─────────────────────────────────────────────────
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches
        || window.navigator.standalone === true;
  }

  function updateInstallBtn() {
    const btn   = document.getElementById('install-btn');
    const label = document.getElementById('install-btn-label');
    if (!btn) return;
    if (isStandalone()) {
      btn.disabled      = true;
      label.textContent = 'Already Installed';
    } else {
      btn.disabled = !deferredInstallPrompt;
    }
  }

  async function handleInstall() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      deferredInstallPrompt = null;
      updateInstallBtn();
    }
  }

  // ── Clock ──────────────────────────────────────────────────────────
  function tickClock() {
    const n = new Date();
    timeEl.textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}`;
  }

  // ── Tab nav ────────────────────────────────────────────────────────
  function switchTab(id) {
    state.tab = id;
    document.querySelectorAll('.tab-btn').forEach(b => {
      const on = b.dataset.panel === id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('.tab-panel').forEach(p => {
      p.classList.toggle('active', p.id === `panel-${id}`);
    });
    if (id === 'schedule') renderSchedule();
    if (id === 'alerts') {
      localStorage.setItem('alerts-last-seen', String(Date.now()));
      updateAlertBadge(cachedAlerts);
    }
  }

  // ── Event wiring ───────────────────────────────────────────────────
  function wire() {
    document.querySelectorAll('.tab-btn').forEach(b =>
      b.addEventListener('click', () => switchTab(b.dataset.panel)));

    document.querySelectorAll('.dir-btn').forEach(b =>
      b.addEventListener('click', () => {
        state.nextDir = b.dataset.direction;
        document.querySelectorAll('.dir-btn').forEach(x => x.classList.toggle('active', x === b));
        renderNext();
      }));

    document.querySelectorAll('.route-tab').forEach(b =>
      b.addEventListener('click', () => {
        state.schedRoute = b.dataset.route;
        document.querySelectorAll('.route-tab').forEach(x => {
          x.classList.toggle('active', x === b);
          x.setAttribute('aria-selected', x === b);
        });
        renderSchedule();
      }));

    document.querySelectorAll('.sched-dir-btn').forEach(b =>
      b.addEventListener('click', () => {
        state.schedDir = b.dataset.dir;
        document.querySelectorAll('.sched-dir-btn').forEach(x => x.classList.toggle('active', x === b));
        renderSchedule();
      }));

    window.addEventListener('online',  () => document.body.classList.remove('is-offline'));
    window.addEventListener('offline', () => document.body.classList.add('is-offline'));
    if (!navigator.onLine) document.body.classList.add('is-offline');

    $('alert-banner')?.addEventListener('click', () => switchTab('alerts'));
    document.getElementById('install-btn')?.addEventListener('click', handleInstall);
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallBtn();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      updateInstallBtn();
    });
  }

  // ── Service Worker ─────────────────────────────────────────────────
  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  // ── Init ───────────────────────────────────────────────────────────
  function init() {
    tickClock();
    renderNext();
    fetchAlerts();
    updateInstallBtn();
    wire();
    registerSW();

    setInterval(tickClock, 10000);
    setInterval(tickNextCountdowns, 1000);
    setInterval(fetchAlerts, 60000);
    setInterval(tickScheduleCountdowns, 1000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') fetchAlerts();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
