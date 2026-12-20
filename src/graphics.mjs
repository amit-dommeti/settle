const icons = {
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.01"/>',
  cable:
    '<circle cx="12" cy="12" r="9"/><path d="M7 12v.2m2-4v.2m3-1.5v.2m3 1v.2m2 3.9v.2M10 20v-3h4v3"/>',
  stop: '<rect x="4" y="4" rx="3" width="16" height="16" fill="currentColor" stroke="none"/>',
  wave: '<path d="M2 11v2m4-6v10m4-14v18m4-13v8m4-11v14m4-9v4"/>',
  play: '<path d="M7 4v16l13-8Z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  mix: '<path d="M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3"/>',
  volume: '<path d="M3 9v6h4l5 4V5L7 9zm13 0q3 3 0 6m3-9q6 6 0 12"/>',
  pitch: '<path d="M3 12a9 9 0 0 1 18 0v7h-4v-7h4M3 12v7h4v-7Z"/>',
  sliders:
    '<path d="M3 7h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  piano:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M9 18V6m6 12V6M9 6v7m6-7v7"/><path d="M9 6v7m6-7v7" stroke-width="3"/>',
};
export function icon(name, size = 19) {
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[name] +
    "</svg>"
  );
}
export function sleeve(index) {
  const palette =
    index === 0
      ? ["#ff9367", "#ff4424", "#371334", "#111018"]
      : index === 1
        ? ["#c1f6ef", "#8599ff", "#372775", "#100926"]
        : ["#f6fd98", "#7bb994", "#173646", "#1d0729"];
  const [a, b, c, d] = palette;
  let paths = "";
  for (let i = 0; i < 26; i++) {
    const y = 106 + i * 3.4;
    paths +=
      '<path d="M-10 ' +
      y +
      " Q 45 " +
      (y - 11 - i * 2.6) +
      " 100 " +
      (y - 45) +
      "T225 " +
      (y - 4) +
      '" stroke="' +
      (i < 13 ? c : d) +
      '" fill="none" stroke-width="3"/>';
  }
  return (
    '<svg viewBox="0 0 200 200"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="' +
    a +
    '"/><stop offset=".65" stop-color="' +
    b +
    '"/><stop offset="1" stop-color="' +
    d +
    '"/></linearGradient></defs><rect width="200" height="200" fill="url(#sky)"/><circle cx="130" cy="66" r="39" fill="#ffe8af"/>' +
    paths +
    '<path d="M0 165Q52 93 98 132T200 102V200H0" fill="' +
    d +
    '"/><path d="M0 150 Q65 90 136 140T220 150" fill="none" stroke="' +
    a +
    '" stroke-width="1.5"/></svg>'
  );
}

// Cache the peak envelope. Drawing the playhead shouldn't rescan a full recording.
export function peaks(samples, bins = 190) {
  const result = new Float32Array(bins);
  let max = 0.001;
  for (let i = 0; i < samples.length; i++) {
    const j = Math.floor((i * bins) / samples.length);
    const v = Math.abs(samples[i]);
    if (v > result[j]) result[j] = v;
    if (v > max) max = v;
  }
  return result.map((v) => v / max);
}
export function draw(canvas, values, position) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2);
  if (
    canvas.width !== Math.floor(w * dpr) ||
    canvas.height !== Math.floor(h * dpr)
  ) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const c = canvas.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const count = Math.min(values.length, Math.floor(w / 3));
  for (let i = 0; i < count; i++) {
    const v = values[Math.floor((i * values.length) / count)];
    const b = Math.max(2, v * (h - 3));
    c.fillStyle = i / count <= position ? "#ff8055" : "#77737c";
    c.fillRect((i * w) / count, (h - b) / 2, w / count - 1.05, b);
  }
  c.fillStyle = "#ffd0bc";
  c.fillRect(position * w, 0, 2, h);
}
