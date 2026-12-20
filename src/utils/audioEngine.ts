/**
 * Web Audio API Engine for MultiScroll
 * Synthesizes subtle UI audio feedback, dynamic soundscapes, gaming SFX & cinema chords
 * without requiring external sound files.
 */

import type { SoundTrackType } from '../types/feed';

export type UiSoundKind =
  | 'tab'
  | 'modalOpen'
  | 'modalClose'
  | 'toggle'
  | 'confirm'
  | 'swipe';

export type SfxSoundType =
  | 'coin'
  | 'levelup'
  | 'headshot'
  | 'wasted'
  | 'laser'
  | 'projector'
  | 'chime'
  | 'pop'
  | 'powerup'
  | 'whoosh'
  | 'glitch'
  | 'bell';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private currentTrackNode: { stop: () => void } | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.7;
  private lastUiAt: Record<string, number> = {};

  private initCtx() {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      this.ctx = null;
    }
  }

  public resumeContext() {
    this.initCtx();
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted && this.currentTrackNode) {
      this.stopCurrentTrack();
    }
  }

  public getMuted() {
    return this.isMuted;
  }

  public setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
  }

  public stopCurrentTrack() {
    if (this.currentTrackNode) {
      try {
        this.currentTrackNode.stop();
      } catch {
        // ignore already stopped
      }
      this.currentTrackNode = null;
    }
  }

  // Subtle non-intrusive UI feedback for tabs, modal open/close, toggles and swipes
  public playUiSound(kind: UiSoundKind) {
    if (this.isMuted) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prevMs = this.lastUiAt[kind] || 0;
    if (nowMs - prevMs < 35) return;
    this.lastUiAt[kind] = nowMs;

    this.initCtx();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const vol = this.volume;

    switch (kind) {
      case 'tab': {
        // Soft crystalline tap (gentle 2-step warm sine)
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(680, t + 0.042);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol * 0.11, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.06);
        break;
      }
      case 'modalOpen': {
        // Gentle rising harmonic breath (392Hz -> 587Hz)
        const freqs = [392.0, 587.33];
        freqs.forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const start = t + idx * 0.032;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.06, start + 0.075);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(vol * (idx === 0 ? 0.09 : 0.075), start + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.095);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(start);
          osc.stop(start + 0.1);
        });
        break;
      }
      case 'modalClose': {
        // Soft downward settle (523Hz -> 349Hz)
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, t);
        osc.frequency.exponentialRampToValueAtTime(349.23, t + 0.075);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol * 0.095, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.09);
        break;
      }
      case 'toggle': {
        // Tactile warm triangle micro-tick
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(460, t);
        osc.frequency.exponentialRampToValueAtTime(620, t + 0.032);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol * 0.09, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.042);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.045);
        break;
      }
      case 'confirm': {
        // Subtle two-note confirmation bell (587Hz + 880Hz)
        [587.33, 880.0].forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const start = t + idx * 0.045;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(vol * 0.11, start + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.12);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(start);
          osc.stop(start + 0.13);
        });
        break;
      }
      case 'swipe': {
        // Feather-light airy brush
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280, t);
        osc.frequency.exponentialRampToValueAtTime(410, t + 0.045);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol * 0.065, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.05);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.055);
        break;
      }
    }
  }

  // Camera Shutter Snap
  public playShutterSound() {
    if (this.isMuted) return;
    this.initCtx();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.08);

    gain.gain.setValueAtTime(this.volume * 0.6, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.1);

    // Click secondary snap
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(2400, t + 0.04);
    clickGain.gain.setValueAtTime(this.volume * 0.4, t + 0.04);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    clickOsc.connect(clickGain);
    clickGain.connect(this.ctx.destination);
    clickOsc.start(t + 0.04);
    clickOsc.stop(t + 0.1);
  }

  // Like Heart Bubble Sound
  public playLikeSound() {
    if (this.isMuted) return;
    this.initCtx();
    if (!this.ctx) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.12);

    gain.gain.setValueAtTime(this.volume * 0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.15);
  }

  // Play Soundboard SFX
  public playSFX(sfxType: SfxSoundType) {
    if (this.isMuted) return;
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    switch (sfxType) {
      case 'coin': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(987.77, t); // B5
        osc.frequency.setValueAtTime(1318.51, t + 0.08); // E6
        gain.gain.setValueAtTime(this.volume * 0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.35);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.4);
        break;
      }
      case 'levelup': {
        const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const start = t + idx * 0.08;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(this.volume * 0.4, start);
          gain.gain.exponentialRampToValueAtTime(0.01, start + 0.2);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(start);
          osc.stop(start + 0.25);
        });
        break;
      }
      case 'headshot': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(260, t);
        osc.frequency.exponentialRampToValueAtTime(40, t + 0.15);
        gain.gain.setValueAtTime(this.volume * 0.8, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.2);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.22);
        break;
      }
      case 'wasted': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, t);
        osc.frequency.exponentialRampToValueAtTime(45, t + 1.2);
        gain.gain.setValueAtTime(this.volume * 0.7, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 1.4);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 1.5);
        break;
      }
      case 'laser': {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1800, t);
        osc.frequency.exponentialRampToValueAtTime(200, t + 0.2);
        gain.gain.setValueAtTime(this.volume * 0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
        break;
      }
      case 'projector': {
        for (let i = 0; i < 4; i++) {
          const clickTime = t + i * 0.09;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(600 + (i % 2) * 200, clickTime);
          gain.gain.setValueAtTime(this.volume * 0.3, clickTime);
          gain.gain.exponentialRampToValueAtTime(0.01, clickTime + 0.04);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(clickTime);
          osc.stop(clickTime + 0.05);
        }
        break;
      }
      case 'chime': {
        // Crystalline harmonic triad chime (E5 - G#5 - B5 - E6)
        const chord = [659.25, 830.61, 987.77, 1318.51];
        chord.forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const start = t + idx * 0.055;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(this.volume * 0.28, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(start);
          osc.stop(start + 0.48);
        });
        break;
      }
      case 'pop': {
        // Tactile warm bubble pop
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, t);
        osc.frequency.exponentialRampToValueAtTime(760, t + 0.065);
        gain.gain.setValueAtTime(this.volume * 0.36, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.09);
        break;
      }
      case 'powerup': {
        // Fast arcade rising arpeggio + octave sparkle
        const steps = [329.63, 440.0, 554.37, 659.25, 880.0, 1108.73];
        steps.forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const start = t + idx * 0.045;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(this.volume * 0.32, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(start);
          osc.stop(start + 0.15);
        });
        break;
      }
      case 'whoosh': {
        // Cinematic air sweep using filtered noise + low sine swell
        const bufSize = Math.floor(this.ctx.sampleRate * 0.28);
        const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufSize) * Math.PI);
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = noiseBuf;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(2.5, t);
        filter.frequency.setValueAtTime(260, t);
        filter.frequency.exponentialRampToValueAtTime(2200, t + 0.18);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(this.volume * 0.45, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start(t);
        noise.stop(t + 0.29);
        break;
      }
      case 'glitch': {
        // Cyber digital stutter pulse
        const glitchFreqs = [920, 310, 1480, 440, 1860];
        glitchFreqs.forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const start = t + idx * 0.032;
          osc.type = idx % 2 === 0 ? 'square' : 'sawtooth';
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(this.volume * 0.22, start);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.028);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(start);
          osc.stop(start + 0.03);
        });
        break;
      }
      case 'bell': {
        // Warm studio resonant bell (fundamental + fifth overtone)
        [440, 880, 1318.51].forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(this.volume * (idx === 0 ? 0.35 : 0.14 / idx), t);
          gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.75 - idx * 0.15);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(t);
          osc.stop(t + 0.8);
        });
        break;
      }
    }
  }

  // Play continuous ambient / music loop for active feed item
  public playTrack(soundType: SoundTrackType) {
    if (this.isMuted) return;
    this.stopCurrentTrack();
    this.initCtx();
    if (!this.ctx) return;

    let isRunning = true;
    const intervalIds: number[] = [];
    const activeNodes: (AudioNode & { stop?: () => void })[] = [];

    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(this.volume * 0.35, this.ctx.currentTime);
    masterGain.connect(this.ctx.destination);

    if (soundType === 'cyberpunk') {
      // 128 BPM Synthwave bassline + lead arpeggio
      const bassNotes = [65.41, 65.41, 77.78, 65.41, 87.31, 77.78, 65.41, 98.0];
      const leadNotes = [261.63, 329.63, 392.0, 523.25, 493.88, 392.0, 329.63, 293.66];
      let step = 0;
      const beatInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassNotes[step % bassNotes.length], now);
        g.gain.setValueAtTime(0.25, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.2);

        if (step % 2 === 0) {
          const leadOsc = this.ctx.createOscillator();
          const leadGain = this.ctx.createGain();
          leadOsc.type = 'sine';
          leadOsc.frequency.setValueAtTime(leadNotes[(step / 2) % leadNotes.length], now);
          leadGain.gain.setValueAtTime(0.12, now);
          leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
          leadOsc.connect(leadGain);
          leadGain.connect(masterGain);
          leadOsc.start(now);
          leadOsc.stop(now + 0.38);
        }

        step++;
      }, 234);
      intervalIds.push(beatInterval);
    } else if (soundType === 'disco') {
      // French Touch Disco Funk Groove
      const discoBass = [82.41, 82.41, 110.0, 98.0, 82.41, 123.47, 110.0, 98.0];
      let dStep = 0;
      const discoInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bOsc.type = 'triangle';
        bOsc.frequency.setValueAtTime(discoBass[dStep % discoBass.length], now);
        bGain.gain.setValueAtTime(0.3, now);
        bGain.gain.exponentialRampToValueAtTime(0.01, now + 0.19);
        bOsc.connect(bGain);
        bGain.connect(masterGain);
        bOsc.start(now);
        bOsc.stop(now + 0.2);

        const hhOsc = this.ctx.createOscillator();
        const hhGain = this.ctx.createGain();
        hhOsc.type = 'square';
        hhOsc.frequency.setValueAtTime(dStep % 2 === 1 ? 6000 : 3500, now);
        hhGain.gain.setValueAtTime(dStep % 2 === 1 ? 0.05 : 0.02, now);
        hhGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        hhOsc.connect(hhGain);
        hhGain.connect(masterGain);
        hhOsc.start(now);
        hhOsc.stop(now + 0.06);

        dStep++;
      }, 190);
      intervalIds.push(discoInterval);
    } else if (soundType === 'trap') {
      // 140 BPM 808 Sub-Bass + Crisp Hi-Hat Rolls + Dark Pluck
      const subNotes = [55.0, 55.0, 0, 55.0, 65.41, 0, 49.0, 61.74];
      const pluckNotes = [220.0, 261.63, 246.94, 329.63];
      let tStep = 0;
      const trapInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        const sub = subNotes[tStep % subNotes.length];
        if (sub > 0) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(sub * 1.4, now);
          osc.frequency.exponentialRampToValueAtTime(sub, now + 0.06);
          g.gain.setValueAtTime(0.38, now);
          g.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(now);
          osc.stop(now + 0.32);
        }
        // Hi-hat tick
        const hat = this.ctx.createOscillator();
        const hatG = this.ctx.createGain();
        hat.type = 'square';
        hat.frequency.setValueAtTime(tStep % 4 === 3 ? 7200 : 5200, now);
        hatG.gain.setValueAtTime(tStep % 4 === 3 ? 0.06 : 0.025, now);
        hatG.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        hat.connect(hatG);
        hatG.connect(masterGain);
        hat.start(now);
        hat.stop(now + 0.045);

        if (tStep % 2 === 0) {
          const pOsc = this.ctx.createOscillator();
          const pGain = this.ctx.createGain();
          pOsc.type = 'triangle';
          pOsc.frequency.setValueAtTime(pluckNotes[(tStep / 2) % pluckNotes.length], now);
          pGain.gain.setValueAtTime(0.11, now);
          pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          pOsc.connect(pGain);
          pGain.connect(masterGain);
          pOsc.start(now);
          pOsc.stop(now + 0.18);
        }
        tStep++;
      }, 214);
      intervalIds.push(trapInterval);
    } else if (soundType === 'afrobeat') {
      // Warm 108 BPM Log-Drum + Syncopated Kalimba Plucks
      const logPattern = [110, 0, 146.83, 110, 0, 130.81, 164.81, 0];
      const kalimba = [329.63, 392.0, 440.0, 523.25, 440.0, 392.0];
      let aStep = 0;
      const afroInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        const freq = logPattern[aStep % logPattern.length];
        if (freq > 0) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq * 1.5, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 0.14);
          g.gain.setValueAtTime(0.32, now);
          g.gain.exponentialRampToValueAtTime(0.005, now + 0.22);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(now);
          osc.stop(now + 0.24);
        }
        const kOsc = this.ctx.createOscillator();
        const kG = this.ctx.createGain();
        kOsc.type = 'triangle';
        kOsc.frequency.setValueAtTime(kalimba[aStep % kalimba.length], now);
        kG.gain.setValueAtTime(aStep % 2 === 0 ? 0.12 : 0.06, now);
        kG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        kOsc.connect(kG);
        kG.connect(masterGain);
        kOsc.start(now);
        kOsc.stop(now + 0.2);
        aStep++;
      }, 275);
      intervalIds.push(afroInterval);
    } else if (soundType === 'phonk') {
      // Drift Phonk Cowbell + Punchy Bass
      const cowbellNotes = [587.33, 587.33, 698.46, 587.33, 783.99, 698.46, 523.25, 587.33];
      let pStep = 0;
      const phonkInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        // Drift cowbell metallic tone
        const cOsc = this.ctx.createOscillator();
        const cG = this.ctx.createGain();
        cOsc.type = 'square';
        cOsc.frequency.setValueAtTime(cowbellNotes[pStep % cowbellNotes.length], now);
        cG.gain.setValueAtTime(0.11, now);
        cG.gain.exponentialRampToValueAtTime(0.002, now + 0.13);
        cOsc.connect(cG);
        cG.connect(masterGain);
        cOsc.start(now);
        cOsc.stop(now + 0.14);

        if (pStep % 2 === 0) {
          const bOsc = this.ctx.createOscillator();
          const bG = this.ctx.createGain();
          bOsc.type = 'sawtooth';
          bOsc.frequency.setValueAtTime(pStep % 4 === 0 ? 55.0 : 49.0, now);
          bG.gain.setValueAtTime(0.28, now);
          bG.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
          bOsc.connect(bG);
          bG.connect(masterGain);
          bOsc.start(now);
          bOsc.stop(now + 0.22);
        }
        pStep++;
      }, 218);
      intervalIds.push(phonkInterval);
    } else if (soundType === 'jazz') {
      // Smooth Rhodes 7th Chords + Walking Bassline
      const chords = [
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 392.0], // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 349.23], // G7
      ];
      const bassWalk = [130.81, 146.83, 164.81, 196.0, 110.0, 123.47, 130.81, 98.0];
      let jStep = 0;
      const jazzInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        const bOsc = this.ctx.createOscillator();
        const bG = this.ctx.createGain();
        bOsc.type = 'triangle';
        bOsc.frequency.setValueAtTime(bassWalk[jStep % bassWalk.length], now);
        bG.gain.setValueAtTime(0.22, now);
        bG.gain.exponentialRampToValueAtTime(0.01, now + 0.34);
        bOsc.connect(bG);
        bG.connect(masterGain);
        bOsc.start(now);
        bOsc.stop(now + 0.36);

        if (jStep % 4 === 0) {
          const chord = chords[Math.floor(jStep / 4) % chords.length];
          chord.forEach((f) => {
            if (!this.ctx) return;
            const cOsc = this.ctx.createOscillator();
            const cG = this.ctx.createGain();
            cOsc.type = 'sine';
            cOsc.frequency.setValueAtTime(f, now);
            cG.gain.setValueAtTime(0.001, now);
            cG.gain.linearRampToValueAtTime(0.075, now + 0.05);
            cG.gain.exponentialRampToValueAtTime(0.005, now + 1.35);
            cOsc.connect(cG);
            cG.connect(masterGain);
            cOsc.start(now);
            cOsc.stop(now + 1.4);
          });
        }
        jStep++;
      }, 360);
      intervalIds.push(jazzInterval);
    } else if (soundType === 'orchestral') {
      // Lush Epic Strings & Warm Harmonic Progression
      const progression = [
        [130.81, 196.0, 261.63, 392.0],
        [110.0, 164.81, 220.0, 329.63],
        [174.61, 220.0, 261.63, 349.23],
        [146.83, 196.0, 246.94, 392.0],
      ];
      let oIdx = 0;
      const playProgressionChord = () => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        const freqs = progression[oIdx % progression.length];
        freqs.forEach((freq) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.09, now + 0.35);
          g.gain.exponentialRampToValueAtTime(0.01, now + 1.85);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(now);
          osc.stop(now + 1.9);
        });
        oIdx++;
      };
      playProgressionChord();
      const orchInterval = window.setInterval(playProgressionChord, 1900);
      intervalIds.push(orchInterval);
    } else if (soundType === 'electro') {
      // 126 BPM Pumping House Bass + Bright Arp
      const houseBass = [65.41, 65.41, 77.78, 98.0, 65.41, 87.31, 77.78, 98.0];
      const houseLead = [523.25, 392.0, 659.25, 587.33];
      let eStep = 0;
      const electroInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        const bOsc = this.ctx.createOscillator();
        const bG = this.ctx.createGain();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(houseBass[eStep % houseBass.length], now);
        bG.gain.setValueAtTime(0.24, now);
        bG.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
        bOsc.connect(bG);
        bG.connect(masterGain);
        bOsc.start(now);
        bOsc.stop(now + 0.2);

        if (eStep % 2 === 1) {
          const lOsc = this.ctx.createOscillator();
          const lG = this.ctx.createGain();
          lOsc.type = 'triangle';
          lOsc.frequency.setValueAtTime(houseLead[((eStep - 1) / 2) % houseLead.length], now);
          lG.gain.setValueAtTime(0.11, now);
          lG.gain.exponentialRampToValueAtTime(0.002, now + 0.2);
          lOsc.connect(lG);
          lG.connect(masterGain);
          lOsc.start(now);
          lOsc.stop(now + 0.22);
        }
        eStep++;
      }, 238);
      intervalIds.push(electroInterval);
    } else if (soundType === 'lofi') {
      const lofiChords = [174.61, 220.0, 261.63, 329.63]; // Fmaj7
      lofiChords.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        g.gain.setValueAtTime(0.08, this.ctx.currentTime);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        activeNodes.push(osc);
      });
    } else if (soundType === 'cinematic') {
      const chords = [130.81, 196.0, 261.63, 392.0];
      chords.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        g.gain.setValueAtTime(0.09, this.ctx.currentTime);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        activeNodes.push(osc);
      });
    } else if (soundType === 'chiptune') {
      const arpNotes = [440, 554.37, 659.25, 880];
      let arpStep = 0;
      const arpInterval = window.setInterval(() => {
        if (!isRunning || !this.ctx || this.isMuted) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(arpNotes[arpStep % arpNotes.length], now);
        g.gain.setValueAtTime(0.12, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.13);
        arpStep++;
      }, 140);
      intervalIds.push(arpInterval);
    } else if (soundType === 'noir') {
      const noirNotes = [73.42, 110.0, 164.81];
      noirNotes.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        g.gain.setValueAtTime(0.12, this.ctx.currentTime);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        activeNodes.push(osc);
      });
    } else {
      // Ambient / synth chord
      const pad = [146.83, 220.0, 329.63];
      pad.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        g.gain.setValueAtTime(0.1, this.ctx.currentTime);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        activeNodes.push(osc);
      });
    }

    this.currentTrackNode = {
      stop: () => {
        isRunning = false;
        intervalIds.forEach((id) => clearInterval(id));
        activeNodes.forEach((node) => {
          try {
            if (node.stop) node.stop();
          } catch {
            // ignore
          }
        });
        try {
          masterGain.disconnect();
        } catch {
          // ignore
        }
      },
    };
  }
}

export const sound = new AudioEngine();
