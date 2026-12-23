// Mikrofondan gelen sesi 512 örneklik (16 kHz'de 32 ms) parçalara böler.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new Float32Array(512);
    this.filled = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this.chunk[this.filled++] = input[i];
      if (this.filled === this.chunk.length) {
        this.port.postMessage(this.chunk, [this.chunk.buffer]);
        this.chunk = new Float32Array(512);
        this.filled = 0;
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
