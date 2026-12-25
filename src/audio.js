export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastHitTime = 0;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freq, duration, type = 'triangle', gainPeak = 0.08, endFreq = null) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playBuild() {
    this.playTone(150, 0.14, 'triangle', 0.12, 85);
    setTimeout(() => this.playTone(240, 0.09, 'sine', 0.06, 180), 55);
  }

  playTrain() {
    this.playTone(520, 0.1, 'sine', 0.07, 660);
    setTimeout(() => this.playTone(784, 0.16, 'triangle', 0.06), 70);
  }

  playHit() {
    const now = performance.now();
    if (now - this.lastHitTime < 140) return;
    this.lastHitTime = now;
    this.playTone(210, 0.06, 'sawtooth', 0.04, 110);
  }

  playHorn() {
    this.playTone(196, 0.42, 'sawtooth', 0.045, 220);
    setTimeout(() => this.playTone(294, 0.5, 'triangle', 0.055), 80);
  }
}
