export class NatureAudio {
  async start() {
    if (!this.context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      this.context = new Context();
      const buffer = this.context.createBuffer(1, this.context.sampleRate * 4, this.context.sampleRate);
      const samples = buffer.getChannelData(0); let last = 0;
      for (let i = 0; i < samples.length; i++) { last = (last + (Math.random() * 2 - 1) * .02) / 1.02; samples[i] = last * 3.5; }
      this.noise = this.context.createBufferSource(); this.noise.buffer = buffer; this.noise.loop = true;
      const filter = this.context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 650;
      this.volume = this.context.createGain(); this.volume.gain.value = .12;
      this.noise.connect(filter); filter.connect(this.volume); this.volume.connect(this.context.destination); this.noise.start();
      this.timer = setInterval(() => { if (this.context.state === 'running' && !document.hidden) this.chirp(); }, 6500);
    }
    await this.context.resume(); return true;
  }
  chirp() {
    for (let i = 0; i < 3; i++) {
      const oscillator = this.context.createOscillator(), gain = this.context.createGain(), start = this.context.currentTime + i * .16;
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(1800 + i * 180, start); oscillator.frequency.exponentialRampToValueAtTime(2900 - i * 120, start + .09);
      gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(.009, start + .025); gain.gain.exponentialRampToValueAtTime(.0001, start + .15);
      oscillator.connect(gain); gain.connect(this.context.destination); oscillator.start(start); oscillator.stop(start + .16);
    }
  }
  stop() { return this.context?.suspend(); }
}
