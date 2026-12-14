import {
  listCityBlueprints,
  deleteCityBlueprint,
  renameCityBlueprint,
  exportBlueprintJson,
  downloadDataUrlAsPng,
  getMaxBlueprintSlots,
} from './cityBlueprintStorage.js';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function convertDataUrlToPngAndDownload(dataUrl, filename) {
  if (!dataUrl) return false;
  if (dataUrl.startsWith('data:image/png')) {
    return downloadDataUrlAsPng(dataUrl, filename);
  }
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 360;
      c.height = img.naturalHeight || 202;
      const ctx = c.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      downloadDataUrlAsPng(c.toDataURL('image/png'), filename);
    } catch {
      downloadDataUrlAsPng(dataUrl, filename);
    }
  };
  img.src = dataUrl;
  return true;
}

export function showSavedCitiesGalleryModal({
  defaultName = '',
  playSfx,
  onSaveCurrentBlueprint,
  onSaveCurrentSnapshotPng,
  onLoadBlueprint,
  onToast,
}) {
  document.querySelectorAll('.bp-backdrop').forEach((el) => el.remove());

  const backdrop = document.createElement('div');
  backdrop.className = 'bp-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Saved Cities and Blueprint Gallery');

  const modal = document.createElement('div');
  modal.className = 'bp-modal';
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  let closed = false;

  const closeGallery = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      playSfx?.('click');
      closeGallery();
    }
  };
  window.addEventListener('keydown', onKeyDown);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      playSfx?.('click');
      closeGallery();
    }
  });

  const render = () => {
    const items = listCityBlueprints();
    const maxSlots = getMaxBlueprintSlots();

    modal.innerHTML = `
      <span class="bp-corner tl"></span>
      <span class="bp-corner tr"></span>
      <span class="bp-corner bl"></span>
      <span class="bp-corner br"></span>
      <button type="button" class="bp-close" id="bp-close" aria-label="Close">×</button>

      <header class="bp-head">
        <div class="bp-head-title">
          <h2>SAVED CITIES // BLUEPRINT GALLERY</h2>
          <small>100% LOCAL &amp; OFFLINE ARCHIVE · ${items.length} / ${maxSlots} SLOTS USED</small>
        </div>
        <div class="bp-save-strip">
          <input
            type="text"
            id="bp-custom-name"
            class="bp-name-input"
            maxlength="60"
            placeholder="Blueprint name (optional)"
            value="${escapeHtml(defaultName)}"
          />
          <button type="button" class="bp-save-now-btn" id="bp-save-now">+ SAVE CURRENT CITY</button>
          <button type="button" class="bp-png-now-btn" id="bp-png-now">🖼 SAVE SNAPSHOT PNG</button>
        </div>
      </header>

      <section class="bp-mascot-strip">
        <img class="bp-mascot-img" src="/assets/mascot-commander-wide.jpg" alt="Commander Cyborg" />
        <div class="bp-mascot-text">
          <strong>COMMANDER CYBORG:</strong>
          “Great architects preserve their finest cities! Save your layouts locally on your Intel PC, download PNG snapshots for your gallery, or reload any blueprint cleanly into Sandbox.”
        </div>
      </section>

      <section class="bp-grid" id="bp-grid">
        ${
          items.length
            ? items
                .map((bp) => {
                  const tagCls =
                    bp.outcome === 'VICTORY'
                      ? 'victory'
                      : bp.outcome === 'DEFEAT'
                        ? 'defeat'
                        : 'in-progress';
                  const st = bp.stats || {};
                  const cnt = bp.summaryCounts || {};
                  return `
                <article class="bp-card" data-bp-id="${escapeHtml(bp.id)}">
                  <div class="bp-thumb-wrap">
                    ${
                      bp.thumbnail
                        ? `<img src="${bp.thumbnail}" alt="${escapeHtml(bp.name)}" />`
                        : `<div class="bp-thumb-placeholder">◈ ${escapeHtml(bp.city)}<br>${st.buildingsCount || 0} STRUCTURES</div>`
                    }
                    <span class="bp-outcome-tag ${tagCls}">${escapeHtml(bp.outcome || 'SAVED')}</span>
                  </div>
                  <div class="bp-card-head">
                    <h3>${escapeHtml(bp.name)}</h3>
                    <button type="button" class="bp-rename-btn" data-rename="${escapeHtml(bp.id)}" title="Rename blueprint">✎</button>
                  </div>
                  <div class="bp-meta">
                    ${escapeHtml(bp.city)} · ${formatDate(bp.createdAt)} · Value ₹${Number(st.cityValue || 0).toLocaleString('en-IN')}
                  </div>
                  <div class="bp-chips">
                    <span class="bp-chip">🏗 ${st.buildingsCount || 0} Built</span>
                    <span class="bp-chip">🛡 Safety ${st.safetyPct ?? 0}%</span>
                    <span class="bp-chip">⚡ Res ${st.resilienceScore ?? 0}</span>
                    <span class="bp-chip">🛣 ${cnt.roads || 0} · 🧱 ${cnt.defense || 0} · ⚙️ ${cnt.utilities || 0}</span>
                  </div>
                  <div class="bp-card-actions">
                    <button type="button" class="bp-btn-load" data-load="${escapeHtml(bp.id)}">LOAD INTO SANDBOX / REBUILD</button>
                    <button type="button" class="bp-btn-sub" data-png="${escapeHtml(bp.id)}">SAVE IMAGE (PNG)</button>
                    <button type="button" class="bp-btn-sub" data-json="${escapeHtml(bp.id)}">EXPORT JSON</button>
                    <button type="button" class="bp-btn-del" data-del="${escapeHtml(bp.id)}">DELETE BLUEPRINT</button>
                  </div>
                </article>`;
                })
                .join('')
            : `<div class="bp-empty">No saved city blueprints yet.<br>Click <b>+ SAVE CURRENT CITY</b> above or <b>SAVE CITY BLUEPRINT</b> after any mission!</div>`
        }
      </section>
    `;

    modal.querySelector('#bp-close')?.addEventListener('click', () => {
      playSfx?.('click');
      closeGallery();
    });

    modal.querySelector('#bp-save-now')?.addEventListener('click', () => {
      const input = modal.querySelector('#bp-custom-name');
      const customName = input?.value?.trim() || '';
      const saved = onSaveCurrentBlueprint?.(customName);
      if (saved?.ok) {
        playSfx?.('purchase');
        if (input) input.value = '';
        render();
      } else {
        playSfx?.('error');
        onToast?.(saved?.error || 'Could not save blueprint');
      }
    });

    modal.querySelector('#bp-png-now')?.addEventListener('click', () => {
      playSfx?.('camera');
      const ok = onSaveCurrentSnapshotPng?.();
      if (!ok) onToast?.('Could not capture snapshot PNG');
    });

    modal.querySelectorAll('[data-load]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bp = listCityBlueprints().find((x) => x.id === btn.dataset.load);
        if (!bp) return;
        playSfx?.('purchase');
        closeGallery();
        onLoadBlueprint?.(bp);
      });
    });

    modal.querySelectorAll('[data-png]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bp = listCityBlueprints().find((x) => x.id === btn.dataset.png);
        if (!bp) return;
        playSfx?.('click');
        if (bp.thumbnail) {
          convertDataUrlToPngAndDownload(bp.thumbnail, `${bp.name}.png`);
          onToast?.(`🖼 Saved "${bp.name}.png" to your PC downloads!`);
        } else {
          const ok = onSaveCurrentSnapshotPng?.(bp.name);
          if (!ok) onToast?.('No image snapshot stored for this older blueprint');
        }
      });
    });

    modal.querySelectorAll('[data-json]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bp = listCityBlueprints().find((x) => x.id === btn.dataset.json);
        if (!bp) return;
        playSfx?.('click');
        if (exportBlueprintJson(bp)) {
          onToast?.(`📄 Exported "${bp.name}" JSON blueprint!`);
        }
      });
    });

    modal.querySelectorAll('[data-rename]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bp = listCityBlueprints().find((x) => x.id === btn.dataset.rename);
        if (!bp) return;
        const nextName = window.prompt('Rename saved blueprint:', bp.name);
        if (nextName && nextName.trim()) {
          renameCityBlueprint(bp.id, nextName);
          playSfx?.('click');
          render();
        }
      });
    });

    modal.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deleteCityBlueprint(btn.dataset.del);
        playSfx?.('remove');
        render();
      });
    });
  };

  render();
  return closeGallery;
}
