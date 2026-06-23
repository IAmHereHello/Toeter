// pitch.js — microphone capture + pitch detection (browser only).
// Uses pitchy (McLeod Pitch Method): autocorrelation-based, so it locks onto
// the fundamental instead of being fooled by the horn's strong overtones the
// way a naive FFT peak-pick would be.

import { PitchDetector } from "https://esm.sh/pitchy@4";

const FFT_SIZE = 2048;

export async function createMic() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      // These browser DSP stages distort pitch and amplitude — turn them off.
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = FFT_SIZE;
  source.connect(analyser);

  const detector = PitchDetector.forFloat32Array(analyser.fftSize);
  detector.minVolumeDecibels = -35;
  const buf = new Float32Array(analyser.fftSize);

  // Sample the current frame: linear RMS amplitude + detected pitch/clarity.
  function read() {
    analyser.getFloatTimeDomainData(buf);
    let sumSq = 0;
    for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
    const rms = Math.sqrt(sumSq / buf.length);
    const [freq, clarity] = detector.findPitch(buf, ctx.sampleRate);
    return { rms, freq, clarity };
  }

  async function resume() {
    if (ctx.state === "suspended") await ctx.resume();
  }

  return { read, resume, sampleRate: ctx.sampleRate, ctx, stream };
}
