/**
 * Procedural Web Audio IMAX Soundscape Synthesizer for Avengers: Doomsday Incursion
 * Zero external audio files required — synthesizes real-time sub-bass cosmic braaams,
 * tectonic brown-noise rumble, high-voltage plasma lightning snaps, and the Zero-Hour
 * acoustic-vacuum + sub-drop antimatter shockwave!
 */
export function createIncursionAudio() {
  let ctx = null;
  let enabled = false;
  let masterGain = null;
  let droneGain = null;
  let droneFilter = null;
  let rumbleGain = null;
  let brassOsc1 = null;
  let brassOsc2 = null;
  let subOsc = null;
  let noiseBuffer = null;
  let lastStrikeTime = 0;

  function createBrownNoiseBuffer(audioCtx, seconds = 4) {
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.024 * white) / 1.024;
      lastOut = data[i];
      data[i] *= 3.2;
    }
    return buffer;
  }

  function initGraph() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    noiseBuffer = createBrownNoiseBuffer(ctx, 4);

    // Master limiter/compressor + gain
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.25;

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // 1. Ominous Multiversal Sub-Bass & Detuned Brass Drone (D1 = 36.71Hz, A1 = 55Hz)
    droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 110;
    droneFilter.Q.value = 1.8;

    droneGain = ctx.createGain();
    droneGain.gain.value = 0.34;
    droneFilter.connect(droneGain);
    droneGain.connect(masterGain);

    subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 36.71; // Deep chest-resonating D1
    const subGain = ctx.createGain();
    subGain.gain.value = 0.65;
    subOsc.connect(subGain);
    subGain.connect(droneGain);

    brassOsc1 = ctx.createOscillator();
    brassOsc1.type = 'sawtooth';
    brassOsc1.frequency.value = 36.71;
    brassOsc1.detune.value = -9;

    brassOsc2 = ctx.createOscillator();
    brassOsc2.type = 'sawtooth';
    brassOsc2.frequency.value = 55.0; // Fifth interval
    brassOsc2.detune.value = 8;

    const osc3 = ctx.createOscillator();
    osc3.type = 'triangle';
    osc3.frequency.value = 73.42;
    osc3.detune.value = -4;

    brassOsc1.connect(droneFilter);
    brassOsc2.connect(droneFilter);
    osc3.connect(droneFilter);

    subOsc.start();
    brassOsc1.start();
    brassOsc2.start();
    osc3.start();

    // 2. Continuous Tectonic Mantle Rumble (Filtered Brown Noise)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = noiseBuffer;
    rumbleSrc.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 92;
    rumbleFilter.Q.value = 1.4;

    rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.08;

    rumbleSrc.connect(rumbleFilter);
    rumbleFilter.connect(rumbleGain);
    rumbleGain.connect(masterGain);
    rumbleSrc.start();
  }

  async function setEnabled(nextState) {
    initGraph();
    if (!ctx) return false;

    enabled = nextState;
    if (enabled) {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setTargetAtTime(0.78, ctx.currentTime, 0.35);
    } else {
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.18);
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function update({ progress, impactBlast }) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Swell lowpass brass filter & pitch tension as collision approaches Zero-Hour
    const tension = Math.pow(progress, 1.8);
    const cutoff = 95 + tension * 520 + (impactBlast > 0 ? Math.exp(-impactBlast * 2.0) * 650 : 0);
    droneFilter.frequency.setTargetAtTime(cutoff, now, 0.08);

    // Subtle ominous semitone rise right before impact
    const bend = tension * 3.2;
    brassOsc1.frequency.setTargetAtTime(36.71 + bend * 0.4, now, 0.1);
    subOsc.frequency.setTargetAtTime(36.71 + bend * 0.25, now, 0.1);

    const rumbleLevel = 0.06 + tension * 0.42 + (impactBlast > 0 ? Math.exp(-impactBlast * 1.6) * 0.5 : 0);
    rumbleGain.gain.setTargetAtTime(rumbleLevel, now, 0.08);
  }

  function triggerLightning(intensity = 0.6) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastStrikeTime < 0.18) return;
    lastStrikeTime = now;

    // Crisp plasma arc crack + electromagnetic sweep
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.playbackRate.value = 1.8 + Math.random() * 1.2;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400 + Math.random() * 1200, now);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.32);
    bp.Q.value = 2.2;

    const g = ctx.createGain();
    const peak = Math.min(0.28, 0.10 + intensity * 0.18);
    g.gain.setValueAtTime(peak, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    noiseSrc.connect(bp);
    bp.connect(g);
    g.connect(masterGain);

    noiseSrc.start(now);
    noiseSrc.stop(now + 0.38);
  }

  function triggerImpact() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // 1. Theatrical 130ms pre-shockwave acoustic vacuum ducking!
    droneGain.gain.cancelScheduledValues(now);
    droneGain.gain.setValueAtTime(0.04, now);
    droneGain.gain.setTargetAtTime(0.38, now + 0.22, 0.45);

    // 2. Colossal Sub-Bass Antimatter Detonation Drop (88Hz -> 23Hz)
    const boomTime = now + 0.11;
    const subDrop = ctx.createOscillator();
    subDrop.type = 'sine';
    subDrop.frequency.setValueAtTime(92, boomTime);
    subDrop.frequency.exponentialRampToValueAtTime(23, boomTime + 1.8);

    const dropGain = ctx.createGain();
    dropGain.gain.setValueAtTime(0.001, now);
    dropGain.gain.setValueAtTime(0.95, boomTime);
    dropGain.gain.exponentialRampToValueAtTime(0.001, boomTime + 2.8);

    subDrop.connect(dropGain);
    dropGain.connect(masterGain);
    subDrop.start(now);
    subDrop.stop(boomTime + 2.9);

    // 3. Roaring Shockwave Blast Wave + Reality-Glass Shatter Shimmer
    const blastNoise = ctx.createBufferSource();
    blastNoise.buffer = noiseBuffer;
    blastNoise.playbackRate.value = 1.4;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, boomTime);
    lp.frequency.exponentialRampToValueAtTime(75, boomTime + 3.0);

    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(0.001, now);
    blastGain.gain.setValueAtTime(0.72, boomTime);
    blastGain.gain.exponentialRampToValueAtTime(0.001, boomTime + 3.2);

    blastNoise.connect(lp);
    lp.connect(blastGain);
    blastGain.connect(masterGain);
    blastNoise.start(now);
    blastNoise.stop(boomTime + 3.3);
  }

  return {
    setEnabled,
    toggle,
    isEnabled: () => enabled,
    update,
    triggerLightning,
    triggerImpact
  };
}
