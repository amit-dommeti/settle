// Send a rolling three-second window once per second. Leave output silent.
class WindowReader extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(3 * sampleRate);
    this.offset = 0;
  }
  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    // A disconnected bus may send zero channels while the context runs.
    // Preserve time so pre-dropout notes cannot keep the old key playable.
    const frames = input?.length || outputs?.[0]?.[0]?.length || 0;
    for (let i = 0; i < frames; i++) {
      const sample = input?.[i] ?? 0;
      this.buffer[this.offset++] = sample;
      if (this.offset === this.buffer.length) {
        this.port.postMessage(this.buffer);
        this.buffer.copyWithin(0, sampleRate);
        this.offset -= sampleRate;
      }
    }
    return true;
  }
}
registerProcessor("window-reader", WindowReader);
