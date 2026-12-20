import { analyze, KeyGate } from "./analysis.mjs";
import { loops, makeLoop } from "./fixtures.mjs";
import { camelot, names, scaleNote, scaleLabels } from "./mapping.mjs";
import { icon, sleeve, peaks, draw } from "./graphics.mjs";
import { Engine } from "./audio.mjs";
import { performanceControls } from "./performance.mjs";

const $ = (id) => document.getElementById(id);
const gate = new KeyGate(),
  engine = new Engine();
const canvas = document.querySelector("canvas"),
  seek = $("seek").querySelector("input");
const clock = (t) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const keyName = (k) => (k ? scaleLabels(k)[0] + " " + k.mode : "—");
let track,
  last,
  fixed,
  offset = 0,
  envelope,
  transition = false,
  stopMic,
  timer,
  epoch = 0,
  tick,
  alertTimer;
function notify(message) {
  clearTimeout(alertTimer);
  $("notice").textContent = message;
  $("notice").hidden = false;
  alertTimer = setTimeout(() => ($("notice").hidden = true), 5000);
}
const key = () =>
  fixed || (gate.state === "locked" && !transition ? gate.locked : null);
const player = performanceControls(engine, key, notify);
for (const el of document.querySelectorAll("[data-icon]"))
  el.innerHTML = icon(el.dataset.icon);
names.forEach((note, i) => {
  $("root").add(new Option(note, i));
  const div = document.createElement("div");
  div.innerHTML = "<i></i><span>" + note + "</span>";
  $("chroma").append(div);
});
const demoCache = [];
function demoTrack(index) {
  return (demoCache[index] ??= {
    index,
    name: loops[index].name,
    data: makeLoop(index),
    rate: 22050,
  });
}
function render() {
  const k = fixed || gate.locked;
  $("key").textContent = keyName(k);
  $("wheel").textContent = k ? camelot(k) : "";
  const ready = !!key();
  $("status").textContent = fixed
    ? "Manual hold"
    : ready
      ? "Key locked"
      : transition
        ? "Mix in progress"
        : gate.pending
          ? "Checking " + keyName(gate.pending)
          : "Listening";
  const count = ready ? 3 : gate.count;
  [...$("indicator").children].forEach((el, i) =>
    el.classList.toggle("on", i < count),
  );
  $("hint").textContent = fixed
    ? "The pads stay in this key until you return to detection."
    : ready
      ? "Three readings agree. The pads are ready to play."
      : transition
        ? "New notes wait while the two loops overlap."
        : gate.pending
          ? gate.count + " of 3 readings agree. Waiting for the next window."
          : "Waiting for a clear chord. You can also set the key by ear.";
  [...$("chroma").children].forEach((el, i) => {
    el.firstChild.style.height =
      Math.max(3, Math.round((last?.chroma[i] || 0) * 76)) + "%";
    el.firstChild.classList.toggle("root", i === k?.root);
    const label = k
      ? scaleLabels(k).find((_, d) => scaleNote(k, d) % 12 === i)
      : null;
    el.lastChild.textContent = label || names[i];
  });
  $("tip").textContent = ready
    ? "Tap a pad or use A S D F G H J K on your keyboard."
    : "Pads paused. Held notes keep their original pitch.";
  $("play").setAttribute(
    "aria-label",
    stopMic ? "Disconnect input" : engine.track ? "Pause" : "Play",
  );
  $("play").innerHTML = icon(
    stopMic ? "stop" : engine.track ? "pause" : "play",
    26,
  );
  $("play").disabled = !track && !stopMic;
  $("mix").disabled = transition;
  $("mixLabel").textContent = transition
    ? "Mixing…"
    : track?.index >= 0
      ? "Mix to " + loops[1 - track.index].name
      : "Load demo loop";
  $("trackInfo").textContent = stopMic
    ? "Analysis only · No monitoring"
    : track?.index >= 0
      ? loops[track.index].bpm + " BPM  ·  4 bars"
      : track
        ? "Local audio  ·  Looping"
        : "";
  for (const el of $("sources").children)
    el.setAttribute(
      "aria-pressed",
      String(el.id === (stopMic ? "live" : track?.index < 0 ? "file" : "demo")),
    );
  player.draw();
}
function read(buffer, rate) {
  last = analyze(buffer, rate);
  gate.push(last);
  render();
}
function reset() {
  epoch++;
  clearTimeout(timer);
  clearInterval(tick);
  transition = false;
  if (stopMic) {
    stopMic();
    stopMic = null;
  }
  gate.reset();
  last = null;
}
function display() {
  const duration = track ? track.data.length / track.rate : 0;
  const time = engine.track ? engine.position() : offset;
  const pos = duration ? time / duration : 1;
  draw(canvas, envelope, pos);
  seek.value = 1000 * pos;
  seek.disabled = !track;
  seek.setAttribute("aria-valuetext", clock(time));
  $("elapsed").textContent = stopMic ? "LIVE" : clock(time);
  $("total").textContent = duration ? clock(duration) : "";
}
let frame;
function frames() {
  cancelAnimationFrame(frame);
  display();
  if (engine.track) frame = requestAnimationFrame(frames);
}
function scanWindow(seconds) {
  const start = Math.floor(
    Math.min(seconds * track.rate, track.data.length - 3 * track.rate),
  );
  read(track.data.subarray(start, start + 3 * track.rate), track.rate);
}
function rescanFile() {
  clearInterval(tick);
  if (!engine.track || track.index !== -1) return;
  tick = setInterval(() => {
    const end = Math.floor(engine.position() * track.rate);
    if (end >= track.rate * 3)
      read(track.data.subarray(end - 3 * track.rate, end), track.rate);
  }, 1000);
}
function loadTrack(next, mix = false) {
  const wasPlaying = !!engine.track;
  reset();
  track = next;
  offset = 0;
  envelope = peaks(track.data);
  $("title").textContent = track.name;
  $("art").innerHTML = sleeve(track.index);
  $("type").textContent =
    track.index >= 0 ? "DEMO LOOP 0" + (track.index + 1) : "LOCAL FILE";
  if (mix) {
    transition = true;
    engine.play(track, 0, wasPlaying ? 1.5 : 0);
    // Score real windows of the incoming loop only after the fade ends.
    // During the live-input path, the detector sees the whole mix instead.
    let windowIndex = 0;
    const advance = () => {
      transition = false;
      scanWindow(windowIndex++ * 3);
      if (windowIndex < 3) timer = setTimeout(advance, 700);
    };
    timer = setTimeout(advance, wasPlaying ? 1500 : 450);
    if (!wasPlaying) frames();
  } else {
    engine.stop();
    for (const start of [0, 3, 6]) scanWindow(start);
  }
  render();
  display();
}
function stop() {
  epoch++;
  player.silence();
  engine.stop();
  if (transition || stopMic || (!gate.locked && track?.index >= 0))
    loadTrack(track || demoTrack(0));
  else {
    clearInterval(tick);
    offset = 0;
    render();
    display();
  }
}
$("panic").onclick = stop;
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.querySelector("dialog[open]")) stop();
});
window.addEventListener("pagehide", stop);
window.addEventListener("resize", display);
$("volume").oninput = (e) => engine.level(+e.target.value / 100);
$("play").onclick = async () => {
  if (stopMic) {
    stop();
    return;
  }
  if (engine.track) {
    offset = engine.position();
    engine.stop();
    clearInterval(tick);
  } else {
    try {
      await player.ready();
      engine.play(track, offset);
      frames();
      rescanFile();
    } catch {
      notify("Playback unavailable. Check your audio output.");
    }
  }
  render();
};
seek.oninput = () => {
  if (!track) return;
  offset = ((+seek.value / 1000) * (track.data.length - 1)) / track.rate;
  if (engine.track) engine.play(track, offset);
  if (track.index < 0) {
    gate.reset();
    const from = Math.max(
      0,
      Math.min(offset, track.data.length / track.rate - 9),
    );
    for (const t of [0, 3, 6]) scanWindow(from + t);
  }
  display();
};
$("mix").onclick = async () => {
  try {
    await player.ready();
    loadTrack(demoTrack(track?.index === 0 ? 1 : 0), true);
  } catch {
    notify("Start browser audio and try again.");
  }
};
$("demo").onclick = () => loadTrack(demoTrack(0));
$("file").onclick = () => $("picker").click();
$("picker").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const request = ++epoch;
  try {
    await player.ready();
    const next = await engine.decode(file);
    if (request === epoch) loadTrack(next);
  } catch (err) {
    notify(
      err.message.startsWith("Choose")
        ? err.message
        : "Cannot decode this file. Try a WAV or MP3.",
    );
  }
};
$("guide").onclick = () => $("help").showModal();
$("midi").onclick = () => $("ports").showModal();
$("adjust").onclick = () => {
  const current = fixed || gate.locked || gate.pending;
  $("root").value = current?.root ?? 0;
  $("mode").value = current?.mode ?? "minor";
  $("tune").showModal();
};
$("pin").onclick = () => {
  fixed = { root: +$("root").value, mode: $("mode").value };
  $("tune").close();
  render();
};
$("auto").onclick = () => {
  fixed = null;
  $("tune").close();
  render();
};
async function devices() {
  const choices = $("devices"),
    selected = choices.value;
  choices.replaceChildren(new Option("System default", ""));
  const list = await navigator.mediaDevices.enumerateDevices();
  for (const d of list)
    if (d.kind === "audioinput" && d.deviceId && d.deviceId !== "default")
      choices.add(new Option(d.label || "Input " + choices.length, d.deviceId));
  if (list.some((d) => d.deviceId === selected)) choices.value = selected;
}
$("live").onclick = async () => {
  $("capture").showModal();
  $("micState").textContent = "";
  try {
    await devices();
  } catch {
    $("micState").textContent =
      "Live input needs a compatible browser over HTTPS or localhost.";
  }
};
$("listen").onclick = async () => {
  let stream;
  $("listen").disabled = true;
  const request = ++epoch;
  try {
    await player.ready();
    await engine.prepareMonitor();
    const device = $("devices").value;
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        ...(device ? { deviceId: { exact: device } } : {}),
        echoCancellation: false,
        autoGainControl: false,
        noiseSuppression: false,
      },
    });
    if (request !== epoch || !$("capture").open) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const deviceTrack = stream.getAudioTracks()[0];
    const disconnect = engine.watch(stream, (data, rate) => {
      if (stopMic !== disconnect) return;
      envelope = peaks(data);
      read(data, rate);
      display();
    });
    reset();
    engine.stop();
    track = null;
    offset = 0;
    stopMic = disconnect;
    deviceTrack.onended = () => {
      if (stopMic === disconnect) {
        stop();
        notify("Input disconnected. Returned to the demo.");
      }
    };
    envelope = new Float32Array(190);
    $("art").innerHTML = sleeve(-1);
    $("title").textContent = deviceTrack.label || "Audio input";
    $("type").textContent = "LIVE INPUT";
    $("capture").close();
    render();
    display();
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    $("micState").textContent =
      "Input unavailable. Check device permissions or open a local recording.";
  } finally {
    $("listen").disabled = false;
  }
};
loadTrack(demoTrack(0));
if ("requestIdleCallback" in window) requestIdleCallback(() => demoTrack(1));
