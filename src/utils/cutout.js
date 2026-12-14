export function applyMask(imgData, w, h, {
  mode = 'auto',
  keyHex = '#00b140',
  tolerance = 46,
  feather = 22,
  despill = 28,
}) {
  const data = imgData.data;
  const parseHex = (value) => {
    const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#00b140';
    return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
  };

  if (mode === 'chroma') {
    const [kr, kg, kb] = parseHex(keyHex);
    const maxTol = tolerance + feather;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const dist = Math.sqrt((r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2);
      if (dist <= tolerance) {
        data[i + 3] = 0;
      } else if (dist <= maxTol) {
        const ratio = (dist - tolerance) / Math.max(1, feather);
        data[i + 3] = Math.round(data[i + 3] * ratio);
        if (despill > 0) {
          const factor = (1 - ratio) * (despill / 100);
          data[i] = Math.max(0, Math.round(r - (kr - 128) * factor * 0.35));
          data[i + 1] = Math.max(0, Math.round(g - (kg - 128) * factor * 0.35));
          data[i + 2] = Math.max(0, Math.round(b - (kb - 128) * factor * 0.35));
        }
      }
    }
    return { imgData, w, h };
  }

  // Auto Border Flood-Fill (or global border-palette removal for 'studio')
  const samples = [];
  const stepX = Math.max(1, Math.floor(w / 12));
  const stepY = Math.max(1, Math.floor(h / 12));
  for (let x = 0; x < w; x += stepX) {
    samples.push((0 * w + x) * 4, ((h - 1) * w + x) * 4);
  }
  for (let y = 0; y < h; y += stepY) {
    samples.push((y * w + 0) * 4, (y * w + (w - 1)) * 4);
  }
  // Identical border colors need only one distance check per pixel.
  const unique = new Map();
  for (const idx of samples) {
    if (!data[idx + 3]) continue;
    const key = (data[idx] << 16) | (data[idx + 1] << 8) | data[idx + 2];
    unique.set(key, idx);
  }
  if (!unique.size) return { imgData, w, h };
  const refColors = [...unique.values()].map((idx) => [data[idx], data[idx + 1], data[idx + 2]]);
  const avgBg = refColors.reduce(
    (acc, c) => [acc[0] + c[0] / refColors.length, acc[1] + c[1] / refColors.length, acc[2] + c[2] / refColors.length],
    [0, 0, 0]
  );

  const minDistToBg = (r, g, b) => {
    let best = Infinity;
    for (let i = 0; i < refColors.length; i++) {
      const dr = r - refColors[i][0];
      const dg = g - refColors[i][1];
      const db = b - refColors[i][2];
      const d = dr * dr + dg * dg + db * db;
      if (d <= tolerance * tolerance) return 0;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };

  const maxTol = tolerance + feather;
  if (mode === 'global') {
    for (let i = 0; i < data.length; i += 4) {
      const d = minDistToBg(data[i], data[i + 1], data[i + 2]);
      if (d <= tolerance) data[i + 3] = 0;
      else if (d <= maxTol) data[i + 3] = Math.round(data[i + 3] * ((d - tolerance) / Math.max(1, feather)));
    }
    return { imgData, w, h };
  }

  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    const i = pos * 4;
    if (minDistToBg(data[i], data[i + 1], data[i + 2]) <= maxTol) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    bgMask[pos] = 1;
    const x = pos % w;
    const y = (pos - x) / w;
    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x < w - 1 ? pos + 1 : -1,
      y > 0 ? pos - w : -1,
      y < h - 1 ? pos + w : -1,
    ];
    for (let n = 0; n < 4; n++) {
      const np = neighbors[n];
      if (np < 0 || visited[np]) continue;
      const ni = np * 4;
      if (minDistToBg(data[ni], data[ni + 1], data[ni + 2]) <= maxTol) {
        visited[np] = 1;
        queue[tail++] = np;
      }
    }
  }

  for (let pos = 0; pos < w * h; pos++) {
    if (!bgMask[pos]) continue;
    const i = pos * 4;
    const d = minDistToBg(data[i], data[i + 1], data[i + 2]);
    if (d <= tolerance) {
      data[i + 3] = 0;
    } else {
      const ratio = Math.min(1, Math.max(0, (d - tolerance) / Math.max(1, feather)));
      data[i + 3] = Math.round(data[i + 3] * ratio);
      if (despill > 0) {
        const pull = (1 - ratio) * (despill / 100) * 0.4;
        data[i] = Math.max(0, Math.min(255, Math.round(data[i] - (avgBg[0] - 128) * pull)));
        data[i + 1] = Math.max(0, Math.min(255, Math.round(data[i + 1] - (avgBg[1] - 128) * pull)));
        data[i + 2] = Math.max(0, Math.min(255, Math.round(data[i + 2] - (avgBg[2] - 128) * pull)));
      }
    }
  }

  return { imgData, w, h };
}
