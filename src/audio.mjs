// Playback and the monitor bus stay separate. The key detector never sees
// locally synthesized pad notes unless the user loops back the system mix.
export class Engine {
  async unlock(level) {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const limiter = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.gain.value = level;
      this.master.connect(limiter).connect(this.ctx.destination);
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
  }
  level(value) {
    if (this.master)
      this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.015);
  }
  voice(note, velocity, preset) {
    const ctx = this.ctx,
      t = ctx.currentTime;
    const hz = 440 * 2 ** ((note - 69) / 12);
    const gain = ctx.createGain(),
      low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = [3000, 520, 2400][preset];
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime((velocity / 127) * 0.25, t + 0.009);
    gain.gain.setTargetAtTime(
      preset === 2 ? 0 : (0.055 * velocity) / 127,
      t + 0.01,
      [0.42, 0.22, 0.12][preset],
    );
    gain.connect(low).connect(this.master);
    const nodes = [1, preset === 0 ? 2 : 1.004].map((ratio, i) => {
      const osc = ctx.createOscillator(),
        amp = ctx.createGain();
      osc.type = i === 0 ? "sine" : preset === 2 ? "sawtooth" : "triangle";
      osc.frequency.value = hz * ratio;
      amp.gain.value = i === 0 ? 0.75 : 0.25;
      osc.connect(amp).connect(gain);
      osc.start(t);
      return osc;
    });
    return () => {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.028);
      nodes.forEach((o) => o.stop(ctx.currentTime + 0.18));
    };
  }
  play(track, offset = 0, fade = 0) {
    this.stop(fade);
    const ctx = this.ctx;
    const source = ctx.createBufferSource(),
      level = ctx.createGain();
    const buffer = ctx.createBuffer(1, track.data.length, track.rate);
    buffer.copyToChannel(track.data, 0);
    source.buffer = buffer;
    source.loop = true;
    level.gain.value = fade ? 0 : 0.75;
    if (fade) level.gain.linearRampToValueAtTime(0.75, ctx.currentTime + fade);
    source.connect(level).connect(this.master);
    source.start(0, offset);
    this.started = ctx.currentTime - offset;
    this.track = { source, level, duration: buffer.duration };
  }
  position() {
    return this.track
      ? (this.ctx.currentTime - this.started) % this.track.duration
      : 0;
  }
  stop(fade = 0) {
    if (this.track) {
      const { source, level } = this.track;
      const t = this.ctx.currentTime;
      level.gain.cancelScheduledValues(t);
      level.gain.linearRampToValueAtTime(0, t + fade + 0.008);
      source.stop(t + fade + 0.01);
      this.fading?.stop();
      this.fading = fade ? source : null;
      this.track = null;
    } else if (this.fading) {
      this.fading.stop();
      this.fading = null;
    }
  }
  async decode(file) {
    if (file.size > 60 * 1024 ** 2)
      throw Error("Choose a file smaller than 60 MB.");
    const buffer = await this.ctx.decodeAudioData(await file.arrayBuffer());
    if (buffer.duration < 9 || buffer.duration > 600)
      throw Error("Choose a track between 9 seconds and 10 minutes.");
    const data = new Float32Array(buffer.length);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const track = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i++)
        data[i] += track[i] / buffer.numberOfChannels;
    }
    return { data, name: file.name, rate: buffer.sampleRate, index: -1 };
  }
  async prepareMonitor() {
    if (!this.worklet)
      this.worklet = this.ctx.audioWorklet.addModule(
        new URL("./monitor.mjs?v=2", import.meta.url),
      );
    await this.worklet;
  }
  watch(stream, read) {
    const input = this.ctx.createMediaStreamSource(stream);
    const monitor = new AudioWorkletNode(this.ctx, "window-reader", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    monitor.port.onmessage = ({ data }) => read(data, this.ctx.sampleRate);
    input.connect(monitor).connect(this.ctx.destination);
    return () => {
      monitor.port.onmessage = null;
      monitor.disconnect();
      input.disconnect();
      stream.getTracks().forEach((track) => track.stop());
    };
  }
}
