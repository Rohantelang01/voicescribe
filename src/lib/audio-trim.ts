// Client-side lossless audio trimming using Web Audio API (no server round-trip)

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeAudioBufferToWav(buffer: AudioBuffer, startSample: number, endSample: number): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const frameCount = Math.max(1, endSample - startSample);
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    const srcIdx = startSample + i;
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][srcIdx] ?? 0));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([out], { type: "audio/wav" });
}

export async function trimAudioFile(
  file: File,
  startSeconds: number,
  endSeconds: number
): Promise<{ file: File; blobUrl: string; durationSeconds: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const clampedStart = Math.max(0, Math.min(startSeconds, decoded.duration));
    const clampedEnd = Math.max(clampedStart + 0.05, Math.min(endSeconds, decoded.duration));
    const startSample = Math.floor(clampedStart * decoded.sampleRate);
    const endSample = Math.min(decoded.length, Math.ceil(clampedEnd * decoded.sampleRate));

    const wavBlob = encodeAudioBufferToWav(decoded, startSample, endSample);
    const baseName = file.name.replace(/\.[^.]+$/, "");
    const outFile = new File([wavBlob], `${baseName}-trim.wav`, { type: "audio/wav" });
    const blobUrl = URL.createObjectURL(wavBlob);
    return {
      file: outFile,
      blobUrl,
      durationSeconds: (endSample - startSample) / decoded.sampleRate,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

export function formatTrimTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}
