import { createExperiment, keyName, rate } from "./experiment.mjs";
import { sleeve, peaks, draw } from "./graphics.mjs";

const $ = (id) => document.getElementById(id);
const film = document.querySelector("video");
// Make the entire poster a single tap target. Restore native transport
// controls immediately on playback and keep them available on failure.
const startFilm = $("startFilm");
film.controls = false;
startFilm.hidden = false;
startFilm.onclick = async () => {
  startFilm.hidden = true;
  film.controls = true;
  film.focus({ preventScroll: true });
  try {
    await film.play();
  } catch {
    // Browser controls and the adjacent MP4 link still work independently.
    film.controls = true;
  }
};
film.addEventListener("play", () => {
  startFilm.hidden = true;
  film.controls = true;
});
const canvas = document.querySelector("canvas");
const run = createExperiment();
const play = $("play");
const fader = $("mix");
const presets = [...document.querySelectorAll("[data-gain]")];
$("artA").innerHTML = sleeve(0);
$("artB").innerHTML = sleeve(1).replaceAll("sky", "moon");
let runId = 0, ctx, source, started, frame, data, envelope, update;
function paint() {
  const elapsed = source ? Math.max(0, ctx.currentTime - started) : 0;
  draw(canvas, envelope, elapsed / 9);
  [...$("readings").children].forEach((el, i) =>
    el.classList.toggle("current", !!source && i === Math.floor(elapsed / 3)));
}
function stop() {
  runId++;
  cancelAnimationFrame(frame);
  if (source) {
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
  }
  play.textContent = "▶ Play mix";
  paint();
}
function animate() {
  paint();
  if (source) frame = requestAnimationFrame(animate);
}
function refresh() {
  const percent = Number(fader.value);
  data = run(percent);
  const { samples, windows, locked } = data;
  envelope = peaks(samples);
  const message = locked
    ? "The next press plays " + keyName(locked).split(" ")[0] + " on pad A. All three readings agree on the same key."
    : percent === 50
      ? "In the middle section both detectors hear D major. F and F♯ compete, so the musical rules flag a weak fit. Neither track is in D major."
      : windows.some(w => w.strong && !w.reading.agrees)
        ? "The musical rules alone would accept a reading the trained model questions. The streak breaks, and the pads wait."
        : "The three readings lack a consistent, strong match. Move toward a solo track to hear a clearer key.";
  $("outcome").textContent = locked ? keyName(locked) + " · Ready" : "Pads paused";
  $("reason").textContent = message;
  $("gainA").textContent = "A  /  " + (100 - percent) + "%";
  $("gainB").textContent = "B  /  " + percent + "%";
  fader.setAttribute("aria-valuetext", (100 - percent) + "% Night Shift, " + percent + "% Paper Moon");
  for (const button of presets)
    button.setAttribute("aria-pressed", String(+button.dataset.gain === percent));
  const rows = windows.map(({reading, strong, matched}, i) => {
    const row = document.createElement("div");
    row.className = "trace";
    const cell = (text, note, style) => {
      const item = document.createElement("span");
      item.textContent = text;
      if (note) {
        const sub = document.createElement("small");
        sub.textContent = note;
        item.append(sub);
      }
      if (style) item.className = style;
      row.append(item);
    };
    cell(3*i + "–" + (3*i+3) + "s");
    cell(keyName(reading), strong ? "Strong" : "Weak");
    cell(keyName(reading?.model), reading?.model?.accepted ? "Strong" : "Weak");
    cell(matched ? "✓ Match" : "Wait", "", matched ? "yes" : "no");
    return row;
  });
  $("readings").replaceChildren(...rows);
  paint();
}
function adjust() {
  stop();
  cancelAnimationFrame(update);
  update = requestAnimationFrame(refresh);
}
fader.oninput = adjust;
for (const button of presets) button.onclick = () => {
  fader.value = button.dataset.gain;
  adjust();
};
play.onclick = async () => {
  if (source) return stop();
  film.pause();
  cancelAnimationFrame(update);
  refresh();
  const id = ++runId;
  try {
    ctx ??= new AudioContext();
    await ctx.resume();
    if (id !== runId) return;
    const buffer = ctx.createBuffer(1, data.samples.length, rate);
    buffer.copyToChannel(data.samples, 0);
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = stop;
    started = ctx.currentTime;
    source.start();
    play.textContent = "■ Stop mix";
    animate();
  } catch {
    stop();
    $("outcome").textContent = "Audio unavailable";
  }
};
refresh();
film.addEventListener("play", stop);
window.addEventListener("resize", paint);
window.addEventListener("pagehide", stop);
window.addEventListener("keydown", e => { if (e.key === "Escape") stop(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
