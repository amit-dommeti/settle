import {
  Voices,
  shortcuts,
  scaleLabels,
  degreeFor,
  scaleNote,
} from "./mapping.mjs";

export function performanceControls(engine, getKey, notify) {
  const $ = (id) => document.getElementById(id);
  const voices = new Voices(),
    held = new Map(),
    pads = [];
  let guiding = false,
    guidedPad = null,
    guidedLabel;
  let octave = 0,
    preset = 0,
    access,
    input,
    output;
  function ready() {
    return engine.unlock(+$("volume").value / 100);
  }
  function draw() {
    pads.forEach((pad, i) => {
      const key = getKey();
      const name =
        guidedPad === i ? guidedLabel : key ? scaleLabels(key)[i] : "–";
      pad.querySelector("strong").textContent = name;
      pad.setAttribute(
        "aria-label",
        "Play " + name + " (" + shortcuts[i] + ")",
      );
      pad.classList.toggle(
        "active",
        guidedPad === i || [...held.values()].includes(i),
      );
      pad.setAttribute("aria-disabled", String(!key));
    });
    $("oct").textContent = "Oct " + (octave > 0 ? "+" : "") + octave;
    $("up").disabled = octave === 2;
    $("down").disabled = octave === -2;
    $("route").textContent = guiding
      ? "Built-in synth"
      : output
        ? output.name + " · Ch " + (preset + 1)
        : "Built-in synth";
  }
  function silence() {
    voices.silence();
    held.clear();
    draw();
  }
  function end(id) {
    voices.end(id);
    held.delete(id);
    draw();
  }
  function press(id, degree, velocity = 100) {
    const key = getKey();
    if (guiding || !key || degree === null || held.has(id)) return;
    const note = scaleNote(key, degree, octave - (preset === 1 ? 2 : 0));
    if (note === null) return;
    const device = output,
      channel = preset;
    if (!device) ready().catch(() => notify("Enable browser audio to play."));
    held.set(id, degree);
    try {
      voices.start(id, channel, note, velocity, (n, v) => {
        if (!device) return engine.voice(n, v, channel);
        device.send([0x90 + channel, n, v]);
        return () => {
          if (device.state === "connected") device.send([0x80 + channel, n, 0]);
        };
      });
    } catch {
      held.delete(id);
      notify("Check the audio or MIDI connection.");
    }
    draw();
  }
  shortcuts.forEach((letter, i) => {
    const pad = document.createElement("button");
    pad.className = "pad";
    pad.innerHTML = "<kbd>" + letter + "</kbd><strong></strong>";
    pad.onpointerdown = (e) => {
      if (e.button !== 0) return;
      pad.setPointerCapture(e.pointerId);
      press("p" + e.pointerId, i);
    };
    pad.onlostpointercapture = (e) => end("p" + e.pointerId);
    pad.onclick = (e) => {
      if (e.detail === 0) {
        press("a" + i, i);
        setTimeout(() => end("a" + i), 270);
      }
    };
    pads.push(pad);
    $("pads").append(pad);
  });
  $("down").onclick = () => {
    octave--;
    draw();
  };
  $("up").onclick = () => {
    octave++;
    draw();
  };
  [...$("voices").children].forEach(
    (b, i) =>
      (b.onclick = () => {
        preset = i;
        for (const child of $("voices").children)
          child.setAttribute("aria-pressed", String(child === b));
        draw();
      }),
  );
  window.addEventListener("keydown", (e) => {
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.repeat ||
      document.querySelector("dialog[open]")
    )
      return;
    const i = shortcuts.indexOf(e.key.toUpperCase());
    if (i >= 0) press(e.code, i);
  });
  window.addEventListener("keyup", (e) => {
    if (held.has(e.code)) end(e.code);
  });
  window.addEventListener("blur", silence);
  function route() {
    silence();
    if (input) input.onmidimessage = null;
    input = access.inputs.get($("input").value);
    output = access.outputs.get($("output").value);
    if (input && output && input.name === output.name) {
      output = null;
      $("output").value = "";
      $("midiInfo").textContent =
        "Use separate input and output ports to prevent feedback.";
    } else
      $("midiInfo").textContent = input
        ? "Play white keys starting at middle C."
        : "Tap a pad or use the computer keyboard.";
    if (input)
      input.onmidimessage = ({ data: [command, note, v] }) => {
        const kind = command & 240,
          id = "m" + (command & 15) + ":" + note;
        if (kind === 144 && v > 0) press(id, degreeFor(note), v);
        else if (kind === 128 || kind === 144) end(id);
        else if (kind === 176 && (note === 123 || note === 120)) silence();
      };
    draw();
  }
  function refresh() {
    for (const [id, list, defaultName] of [
      ["input", access.inputs, "Computer keyboard"],
      ["output", access.outputs, "Built-in synth"],
    ]) {
      const select = $(id),
        last = select.value;
      select.replaceChildren(new Option(defaultName, ""));
      for (const port of list.values())
        if (port.state === "connected")
          select.add(new Option(port.name, port.id));
      if (list.get(last)?.state === "connected") select.value = last;
      select.onchange = route;
    }
    route();
  }
  $("connect").onclick = async () => {
    if (!navigator.requestMIDIAccess) {
      $("midiInfo").textContent =
        "Web MIDI unavailable. Try desktop Chrome over HTTPS or localhost.";
      return;
    }
    try {
      await ready();
      access = await navigator.requestMIDIAccess();
      $("portList").hidden = false;
      $("connect").hidden = true;
      const known = () =>
        [...access.inputs.values(), ...access.outputs.values()]
          .map((p) => p.type + p.id + p.state)
          .join("|");
      let signature = known();
      access.onstatechange = () => {
        if (signature !== known()) {
          signature = known();
          refresh();
        }
      };
      refresh();
    } catch {
      $("midiInfo").textContent =
        "MIDI access unavailable. Check browser permissions or use the built-in synth.";
    }
  };
  draw();
  function guide(enabled, degree = null, label) {
    if (enabled && !guiding) silence();
    guiding = enabled;
    guidedPad = degree;
    guidedLabel = label;
    $("pads").inert = enabled;
    draw();
  }
  return { draw, silence, ready, guide };
}
