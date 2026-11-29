const SMOOTHING = 0.02;

const MAKEUP_COMPENSATION = Math.pow(10, -1.71 / 20);

export function createAudioGraph(context, source) {
  const input = context.createGain();

  const bass = context.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 200;

  const voice = context.createBiquadFilter();
  voice.type = 'peaking';
  voice.frequency.value = 2500;
  voice.Q.value = 0.9;

  const volume = context.createGain();

  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;

  const trim = context.createGain();
  trim.gain.value = MAKEUP_COMPENSATION;

  source.connect(input);
  input.connect(bass);
  bass.connect(voice);
  voice.connect(volume);
  limiter.connect(trim);

  let limiterInUse = null;

  function connectOutput(useLimiter) {
    if (useLimiter === limiterInUse) return;
    limiterInUse = useLimiter;
    volume.disconnect();
    trim.disconnect();
    if (useLimiter) {
      volume.connect(limiter);
      trim.connect(context.destination);
    } else {
      volume.connect(context.destination);
    }
  }

  function apply(audio, limiterEnabled) {
    const now = context.currentTime;
    input.channelCountMode = audio.mono ? 'explicit' : 'max';
    input.channelCount = audio.mono ? 1 : 2;
    bass.gain.setTargetAtTime(audio.bass, now, SMOOTHING);
    voice.gain.setTargetAtTime(audio.voice, now, SMOOTHING);
    volume.gain.setTargetAtTime(audio.muted ? 0 : audio.volume / 100, now, SMOOTHING);
    const boosting = audio.volume > 100 || audio.bass > 0 || audio.voice > 0;
    connectOutput(limiterEnabled && boosting);
  }

  return { apply };
}
