const STORAGE_KEY = 'aftershock-city-blueprints-v1';
const MAX_BLUEPRINTS = 20;

function safeSlug(text) {
  return (
    String(text || 'city-blueprint')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'city-blueprint'
  );
}

function writeBlueprintsList(list) {
  const capped = list.slice(0, MAX_BLUEPRINTS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(capped));
    return { ok: true, list: capped };
  } catch (err) {
    // Gracefully strip older thumbnails first, then current thumbnail if localStorage quota is tight
    const trimmed = capped.map((item, idx) =>
      idx > 2 && item.thumbnail ? { ...item, thumbnail: '' } : item
    );
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return { ok: true, list: trimmed, trimmedThumbnails: true };
    } catch {
      const noThumbs = capped.map((item) => ({ ...item, thumbnail: '' }));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(noThumbs));
        return { ok: true, list: noThumbs, trimmedThumbnails: true };
      } catch (finalErr) {
        return { ok: false, error: finalErr?.message || 'Storage quota exceeded' };
      }
    }
  }
}

export function listCityBlueprints() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((b) => b && b.id && b.layout) : [];
  } catch {
    return [];
  }
}

export function saveCityBlueprint({
  name,
  city,
  commander,
  outcome = 'IN-PROGRESS',
  stats = {},
  summaryCounts = {},
  thumbnail = '',
  layout,
}) {
  if (!layout || !Array.isArray(layout.buildings)) {
    return { ok: false, error: 'Missing city layout data' };
  }
  const existing = listCityBlueprints();
  const slotNum = existing.length + 1;
  const cleanCity = String(city || 'Solara Bay').trim();
  const tag =
    outcome === 'VICTORY' ? 'Victory City' : outcome === 'DEFEAT' ? 'Aftershock Snapshot' : `Day ${stats.day || 1}`;
  const resolvedName = String(name || '').trim() || `${cleanCity} · ${tag} #${slotNum}`;

  const entry = {
    id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: resolvedName,
    city: cleanCity,
    commander: String(commander || 'Commander').trim(),
    createdAt: new Date().toISOString(),
    outcome,
    stats: {
      buildingsCount: Number(stats.buildingsCount ?? layout.buildings.length),
      safetyPct: Math.round(stats.safetyPct ?? 0),
      resilienceScore: Math.round(stats.resilienceScore ?? 0),
      cityValue: Math.round(stats.cityValue ?? 0),
      population: Math.round(stats.population ?? 0),
      intelCount: Number(stats.intelCount ?? 0),
      day: Number(stats.day ?? 1),
    },
    summaryCounts: {
      homes: Number(summaryCounts.homes ?? 0),
      roads: Number(summaryCounts.roads ?? 0),
      defense: Number(summaryCounts.defense ?? 0),
      utilities: Number(summaryCounts.utilities ?? 0),
      hubs: Number(summaryCounts.hubs ?? 0),
    },
    thumbnail: typeof thumbnail === 'string' ? thumbnail : '',
    layout,
  };

  const next = [entry, ...existing].slice(0, MAX_BLUEPRINTS);
  const res = writeBlueprintsList(next);
  if (!res.ok) return res;
  return { ok: true, blueprint: entry, total: res.list.length, trimmedThumbnails: res.trimmedThumbnails };
}

export function renameCityBlueprint(id, newName) {
  const clean = String(newName || '').trim();
  if (!clean) return { ok: false };
  const existing = listCityBlueprints();
  const next = existing.map((bp) => (bp.id === id ? { ...bp, name: clean.slice(0, 64) } : bp));
  return writeBlueprintsList(next);
}

export function deleteCityBlueprint(id) {
  const existing = listCityBlueprints();
  const next = existing.filter((bp) => bp.id !== id);
  return writeBlueprintsList(next);
}

export function exportBlueprintJson(blueprint) {
  if (!blueprint) return false;
  try {
    const payload = JSON.stringify(blueprint, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeSlug(blueprint.name)}.aftershock.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    return true;
  } catch {
    return false;
  }
}

export function captureCanvasThumbnail(sourceCanvas, renderBeforeCapture) {
  if (!sourceCanvas) return '';
  try {
    renderBeforeCapture?.();
    const w = 360;
    const h = 202;
    const thumb = document.createElement('canvas');
    thumb.width = w;
    thumb.height = h;
    const ctx = thumb.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(sourceCanvas, 0, 0, w, h);
    return thumb.toDataURL('image/jpeg', 0.78);
  } catch {
    return '';
  }
}

export function captureCanvasPngDataUrl(sourceCanvas, renderBeforeCapture) {
  if (!sourceCanvas) return '';
  try {
    renderBeforeCapture?.();
    return sourceCanvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function downloadDataUrlAsPng(dataUrl, filename = 'aftershock-city.png') {
  if (!dataUrl) return false;
  try {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${safeSlug(filename.replace(/\.png$/i, ''))}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return true;
  } catch {
    return false;
  }
}

export function getMaxBlueprintSlots() {
  return MAX_BLUEPRINTS;
}
