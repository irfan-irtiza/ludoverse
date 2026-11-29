// Procedural Web Audio API Synthesizer & Haptics Engine for Ludoverse
class SoundEngine {
    constructor() {
        this.ctx = null;
        this.muted = localStorage.getItem('ludo_muted') === 'true';
        this.volume = parseFloat(localStorage.getItem('ludo_vol') || '0.7');
        this.hapticsEnabled = localStorage.getItem('ludo_haptics') !== 'false';
    }

    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    setMuted(muted) {
        this.muted = muted;
        localStorage.setItem('ludo_muted', muted);
    }

    setVolume(vol) {
        this.volume = Math.max(0, Math.min(1, vol));
        localStorage.setItem('ludo_vol', this.volume);
    }

    vibrate(pattern) {
        if (!this.hapticsEnabled || !navigator.vibrate) return;
        try {
            navigator.vibrate(pattern);
        } catch(e) {}
    }

    // Gentle UI button tap
    playClick() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const t = this.ctx.currentTime;
            osc.type = 'sine';
            osc.frequency.setValueAtTime(800, t);
            osc.frequency.exponentialRampToValueAtTime(400, t + 0.05);
            gain.gain.setValueAtTime(0.2 * this.volume, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.05);
            this.vibrate(15);
        } catch(e) {}
    }

    // Wooden dice tumbling rattle
    playRoll() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            for (let i = 0; i < 5; i++) {
                const clickTime = now + (i * 0.09) + (Math.random() * 0.02);
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                const filter = this.ctx.createBiquadFilter();

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(140 + Math.random() * 110, clickTime);

                filter.type = 'lowpass';
                filter.frequency.setValueAtTime(550, clickTime);

                gain.gain.setValueAtTime(0.3 * this.volume, clickTime);
                gain.gain.exponentialRampToValueAtTime(0.001, clickTime + 0.05);

                osc.connect(filter);
                filter.connect(gain);
                gain.connect(this.ctx.destination);

                osc.start(clickTime);
                osc.stop(clickTime + 0.06);
            }
            this.vibrate([15, 20, 25]);
        } catch(e) {}
    }

    // Natural wooden dice landing thud
    playDiceLand() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(110, t);
            osc.frequency.exponentialRampToValueAtTime(30, t + 0.08);
            gain.gain.setValueAtTime(0.35 * this.volume, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.09);
            this.vibrate(18);
        } catch(e) {}
    }

    // Melodic hopping step sound that dynamically scales with path progress
    playStep(stepIndex = 0) {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();

            // Pentatonic scale hopping pitches
            const baseFreq = 440;
            const scaleOffsets = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
            const semitone = scaleOffsets[stepIndex % scaleOffsets.length];
            const freq = baseFreq * Math.pow(2, semitone / 12);

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            osc.frequency.exponentialRampToValueAtTime(freq * 1.05, t + 0.08);

            gain.gain.setValueAtTime(0.25 * this.volume, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.1);
            this.vibrate(20);
        } catch(e) {}
    }

    // Lucky six celebration chime
    playSix() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const chords = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
            const t = this.ctx.currentTime;
            chords.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                const noteTime = t + (idx * 0.06);

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, noteTime);

                gain.gain.setValueAtTime(0.3 * this.volume, noteTime);
                gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.35);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(noteTime);
                osc.stop(noteTime + 0.36);
            });
            this.vibrate([40, 60, 80]);
        } catch(e) {}
    }

    // Dramatic piece capture sound
    playCapture() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            // Punchy bass synth
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(220, t);
            osc.frequency.exponentialRampToValueAtTime(45, t + 0.25);

            gain.gain.setValueAtTime(0.5 * this.volume, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.3);

            this.vibrate([80, 50, 120]);
        } catch(e) {}
    }

    // Piece reaches home goal
    playHome() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const notes = [659.25, 783.99, 987.77, 1318.51]; // E5, G5, B5, E6
            notes.forEach((freq, idx) => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                const start = t + (idx * 0.08);

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, start);

                gain.gain.setValueAtTime(0.35 * this.volume, start);
                gain.gain.exponentialRampToValueAtTime(0.001, start + 0.4);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(start);
                osc.stop(start + 0.45);
            });
            this.vibrate([50, 50, 100]);
        } catch(e) {}
    }

    // Timer urgency tick
    playTick() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(900, t);
            gain.gain.setValueAtTime(0.15 * this.volume, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(t);
            osc.stop(t + 0.04);
            this.vibrate(10);
        } catch(e) {}
    }

    // Grand victory fanfare
    playVictory() {
        if (this.muted) return;
        this.init();
        if (!this.ctx) return;
        try {
            const t = this.ctx.currentTime;
            const fanfare = [
                { f: 523.25, d: 0.15, offset: 0.0 },   // C5
                { f: 523.25, d: 0.15, offset: 0.18 },  // C5
                { f: 523.25, d: 0.15, offset: 0.36 },  // C5
                { f: 659.25, d: 0.4,  offset: 0.54 },  // E5
                { f: 587.33, d: 0.2,  offset: 0.98 },  // D5
                { f: 659.25, d: 0.2,  offset: 1.2 },   // E5
                { f: 783.99, d: 0.7,  offset: 1.45 },  // G5
                { f: 1046.50, d: 1.0, offset: 2.2 }   // C6
            ];

            fanfare.forEach(note => {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                const start = t + note.offset;
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(note.f, start);

                gain.gain.setValueAtTime(0.4 * this.volume, start);
                gain.gain.exponentialRampToValueAtTime(0.001, start + note.d);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(start);
                osc.stop(start + note.d + 0.05);
            });
            this.vibrate([100, 100, 100, 100, 300]);
        } catch(e) {}
    }
}

window.soundEngine = new SoundEngine();
