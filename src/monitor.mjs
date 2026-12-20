// Send a rolling three-second window once per second. Leave output silent.
class WindowReader extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Float32Array(3 * sampleRate);
    this.offset = 0;
  }
  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (const sample of input) {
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
