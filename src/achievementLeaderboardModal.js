import {
  getLeaderboardState,
  setCommanderCallsign,
  subscribeLeaderboardUpdates,
  disconnectRealtimeLeaderboard,
} from './achievementsAndLeaderboard.js';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showAchievementLeaderboardModal({
  initialTab = 'personal',
  playSfx,
  onCallsignUpdated,
} = {}) {
  document.querySelectorAll('.lb-backdrop').forEach((el) => el._cleanup?.());

  const backdrop = document.createElement('div');
  backdrop.className = 'lb-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Achievements and Live Commanders Leaderboard');

  const modal = document.createElement('div');
  modal.className = 'lb-modal';
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  let activeTab = initialTab;
  let closed = false;
  let unsubscribe = null;
  let latestState = getLeaderboardState();

  const render = (boardState = latestState) => {
    latestState = boardState;
    const { profile, badges, rows, mode, modeLabel, hasRemotePeers } = boardState;
    const liveCount = rows.filter((r) => r.isLive).length;
    const unlockedCount = badges.filter((b) => b.unlocked).length;

    modal.innerHTML = `
      <span class="lb-corner tl"></span>
      <span class="lb-corner tr"></span>
      <span class="lb-corner bl"></span>
      <span class="lb-corner br"></span>
      <button type="button" class="lb-close" id="lb-close" aria-label="Close">×</button>

      <header class="lb-header">
        <div>
          <h2>🏆 COMMANDER ACHIEVEMENTS &amp; LIVE LEADERBOARD</h2>
        </div>
        <span class="lb-sync-pill ${mode === 'supabase-live' ? 'live' : 'local'}">
          ${mode === 'supabase-live' ? '<span class="lb-dot"></span>' : '◈'}
          ${escapeHtml(modeLabel)} · ${liveCount} LIVE NOW
        </span>
      </header>

      <nav class="lb-tabs" role="tablist">
        <button type="button" class="lb-tab ${activeTab === 'personal' ? 'active' : ''}" data-tab="personal">
          🏅 MY PERSONAL BEST &amp; ACHIEVEMENTS (${unlockedCount}/${badges.length})
        </button>
        <button type="button" class="lb-tab ${activeTab === 'live' ? 'active' : ''}" data-tab="live">
          🏆 LIVE COMMANDERS LEADERBOARD (${rows.length})
        </button>
      </nav>

      <div class="lb-body">
        ${
          activeTab === 'personal'
            ? `
          <div class="lb-callsign-bar">
            <div class="lb-callsign-form">
              <label for="lb-callsign-input">CALLSIGN</label>
              <input id="lb-callsign-input" class="lb-callsign-input" maxlength="20" value="${escapeHtml(profile.callsign)}" />
              <button type="button" class="lb-callsign-save" id="lb-callsign-save">SAVE CALLSIGN</button>
            </div>
            ${
              profile.lastRunWasRecord
                ? '<span class="lb-record-badge">★ NEW PERSONAL RECORD!</span>'
                : `<span class="lb-sync-pill local">LOCAL ID: ${escapeHtml(profile.playerId)}</span>`
            }
          </div>

          <section class="lb-pb-grid">
            <div class="lb-pb-card">
              <small>ALL-TIME BEST SCORE</small>
              <strong>${profile.bestScore || 0}</strong>
            </div>
            <div class="lb-pb-card">
              <small>HIGHEST CITIZEN SAFETY</small>
              <strong class="good">${profile.bestSafetyPct || 0}%</strong>
            </div>
            <div class="lb-pb-card">
              <small>BEST INTEL RANK</small>
              <strong>${escapeHtml(profile.bestRank || '—')}</strong>
            </div>
            <div class="lb-pb-card">
              <small>FASTEST INTEL AI</small>
              <strong class="cyan">${profile.fastestInferenceMs !== null ? `${profile.fastestInferenceMs} ms` : '—'}</strong>
            </div>
          </section>

          <section class="lb-badges-grid">
            ${badges
              .map(
                (b) => `
              <article class="lb-badge-card ${b.unlocked ? 'unlocked' : ''}">
                <div class="lb-badge-ico">${b.icon}</div>
                <div class="lb-badge-info">
                  <div class="lb-badge-title">
                    <strong>${escapeHtml(b.title)}</strong>
                    <span class="lb-badge-state ${b.unlocked ? 'ok' : 'lock'}">${b.unlocked ? 'UNLOCKED ✓' : 'IN PROGRESS'}</span>
                  </div>
                  <p>${escapeHtml(b.desc)}</p>
                  <div class="lb-prog-wrap">
                    <div class="lb-prog-bar"><i style="width:${b.pct}%"></i></div>
                    <span>${b.current}/${b.target}</span>
                  </div>
                </div>
              </article>`
              )
              .join('')}
          </section>`
            : `
          <div class="lb-table-wrap">
            <table class="lb-table">
              <thead>
                <tr>
                  <th>RANK</th>
                  <th>COMMANDER</th>
                  <th>SCORE</th>
                  <th>SAFETY %</th>
                  <th>INTEL ENGINE</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                ${rows
                  .map((r, idx) => {
                    const rankNum = idx + 1;
                    const rankCls = rankNum === 1 ? 'r1' : rankNum === 2 ? 'r2' : rankNum === 3 ? 'r3' : '';
                    return `
                    <tr class="${r.isSelf ? 'is-self' : ''}">
                      <td><span class="lb-rank-badge ${rankCls}">#${rankNum}</span></td>
                      <td>
                        <b>${escapeHtml(r.callsign)}</b>
                        ${r.isSelf ? '<span class="lb-you-pill">YOU</span>' : ''}
                        ${r.isLive ? '<span class="lb-live-pill"><span class="lb-dot"></span>LIVE NOW</span>' : ''}
                      </td>
                      <td><b>${r.score}</b> <small>(${escapeHtml(r.rank || '—')})</small></td>
                      <td><b>${r.citizenSafety}%</b></td>
                      <td><span class="lb-engine-tag">${escapeHtml(r.engine)}</span></td>
                      <td>${escapeHtml(r.status)}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
          ${
            !hasRemotePeers
              ? '<div class="lb-callsign-bar" style="justify-content:center;text-align:center;font:600 10.5px/1.4 \'DM Mono\',monospace;color:#7dd3fc">NO LIVE PEERS CONNECTED YET · SHOWING YOUR REAL LOCAL RECORDS ONLY</div>'
              : ''
          }`
        }
      </div>

      <footer class="lb-mascot-footer">
        <img class="lb-mascot-img" src="/assets/mascot-commander-wide.jpg" alt="Commander Cyborg" />
        <div class="lb-mascot-msg">
          <strong>COMMANDER CYBORG:</strong>
          ${
            activeTab === 'personal'
              ? '“Every disaster wave and Intel AI Hub deployed pushes your Resilience Score higher. Beat your Personal Best 3 times to unlock UNBREAKABLE CITY!”'
              : '“Check how your on-device Intel AI defenses rank against concurrent commanders! Keep Citizen Safety above 90% to claim S-Rank supremacy!”'
          }
        </div>
      </footer>
    `;

    modal.querySelector('#lb-close')?.addEventListener('click', () => {
      playSfx?.('click');
      closeModal();
    });

    modal.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx?.('click');
        activeTab = btn.dataset.tab;
        render(latestState);
      });
    });

    modal.querySelector('#lb-callsign-save')?.addEventListener('click', () => {
      const val = modal.querySelector('#lb-callsign-input')?.value || '';
      const updated = setCommanderCallsign(val);
      playSfx?.('purchase');
      onCallsignUpdated?.(updated.callsign);
      render(getLeaderboardState());
    });
  };

  const closeModal = () => {
    if (closed) return;
    closed = true;
    unsubscribe?.();
    unsubscribe = null;
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  };

  backdrop._cleanup = closeModal;

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      playSfx?.('click');
      closeModal();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      playSfx?.('click');
      closeModal();
    }
  });

  unsubscribe = subscribeLeaderboardUpdates((nextState) => {
    if (closed) return;
    // Do not interrupt user while typing inside callsign input
    const activeEl = document.activeElement;
    if (activeEl && activeEl.id === 'lb-callsign-input') {
      latestState = nextState;
      return;
    }
    render(nextState);
  });

  window.addEventListener(
    'beforeunload',
    () => {
      disconnectRealtimeLeaderboard();
    },
    { once: true }
  );

  return closeModal;
}
