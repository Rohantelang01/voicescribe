import { WAVE_FRAME_SEC } from "./chunk-review";

/**
 * Audio Chunker — splits long recordings into 16 kHz mono WAV ranges.
 *
 * Kyun: Whisper audio ko andar hi andar 30s windows me chalata hai aur lambi
 * file me beech ke windows kabhi drop kar deta hai (10-40s gayab, baaki sync).
 * Shorter requests can reduce omissions. Prefer quiet cut points when available.
 */

export interface AudioChunkRange {
  offsetSec: number;
  durationSec: number;
  index: number;
}

export interface AudioChunk {
  blob: Blob;
  energy: Float32Array;
}

export class ChunkDecodeError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "ChunkDecodeError";
  }
}

const TARGET_SR = 16000;
const FRAME_SEC = WAVE_FRAME_SEC;
const SILENCE_ABS = 0.06; // isse kam avg amplitude = khamoshi
const MIN_CHUNK_SEC = 30; // tukda kam se kam itna lamba

function encodeWav16Mono(samples: Float32Array, sampleRate: number): Blob {
  const len = samples.length;
  const buffer = new ArrayBuffer(44 + len * 2);
  const v = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  v.setUint32(4, 36 + len * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, "data");
  v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

async function decodeAudio(file: File): Promise<AudioBuffer> {
  if (typeof window === "undefined") {
    throw new ChunkDecodeError("Browser me hi chunking ho sakti hai");
  }
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) throw new ChunkDecodeError("Is browser me audio decode support nahi hai");

  const raw = await file.arrayBuffer();
  const ctx = new AC();
  let buf: AudioBuffer;
  try {
    buf = await ctx.decodeAudioData(raw);
  } catch {
    throw new ChunkDecodeError("Audio decode nahi ho paya — single-pass se try hoga");
  } finally {
    try {
      await ctx.close();
    } catch {
      /* ignore */
    }
  }

  if (!Number.isFinite(buf.duration) || buf.duration <= 0) {
    throw new ChunkDecodeError("Audio duration pata nahi chali");
  }
  return buf;
}

function readMonoSamples(buffer: AudioBuffer, startSec: number, endSec: number): Float32Array {
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const ratio = buffer.sampleRate / TARGET_SR;
  const start = Math.floor(startSec * TARGET_SR);
  const end = Math.min(Math.floor(buffer.length / ratio), Math.floor(endSec * TARGET_SR));
  const mono = new Float32Array(Math.max(0, end - start));
  for (let i = 0; i < mono.length; i++) {
    const position = Math.min(buffer.length - 1, Math.floor((start + i) * ratio));
    mono[i] = right ? (left[position] + right[position]) / 2 : left[position];
  }
  return mono;
}

function measureEnergy(samples: Float32Array): Float32Array {
  const frameSamples = TARGET_SR * FRAME_SEC;
  const energy = new Float32Array(Math.ceil(samples.length / frameSamples));
  for (let frame = 0; frame < energy.length; frame++) {
    const start = frame * frameSamples;
    const end = Math.min(samples.length, start + frameSamples);
    let sum = 0;
    for (let i = start; i < end; i++) sum += Math.abs(samples[i]);
    energy[frame] = sum / (end - start);
  }
  return energy;
}

function encodeChunk(samples: Float32Array): AudioChunk {
  if (!samples.length) throw new ChunkDecodeError("Audio portion is empty");
  return { blob: encodeWav16Mono(samples, TARGET_SR), energy: measureEnergy(samples) };
}

export async function encodeAudioRange(file: File, range: AudioChunkRange): Promise<AudioChunk> {
  const buffer = await decodeAudio(file);
  return encodeChunk(readMonoSamples(buffer, range.offsetSec, range.offsetSec + range.durationSec));
}

export async function prepareAudioChunks(file: File, targetChunkSec = 60) {
  const buffer = await decodeAudio(file);
  const totalDuration = buffer.duration;
  const mono = readMonoSamples(buffer, 0, totalDuration);
  if (!mono.length) throw new ChunkDecodeError("Tukde nahi ban paye");

  // Energy frames (khamoshi dhoondhne ke liye)
  const energy = measureEnergy(mono);
  const energyAt = (sec: number) => energy[Math.floor(sec / FRAME_SEC)] ?? Infinity;

  // Cut points: nominal har targetChunkSec, ± me sabse khamosh jagah
  const cuts: number[] = [0];
  const n = Math.ceil(totalDuration / targetChunkSec);
  for (let i = 1; i < n; i++) {
    const prev = cuts[cuts.length - 1];
    // Leave enough room for every remaining range to fit under the selected limit.
    const earliest = Math.max(prev + 5, totalDuration - (n - i) * targetChunkSec);
    const latest = Math.min(prev + targetChunkSec, totalDuration - 5);
    const nominal = Math.max(earliest, Math.min(latest, (totalDuration * i) / n));
    let best = nominal;
    let bestE = energyAt(nominal);
    const minChunk = Math.min(MIN_CHUNK_SEC, Math.max(10, targetChunkSec - 6));
    for (let t = Math.max(earliest, prev + minChunk, nominal - 4); t <= Math.min(latest, nominal + 2); t += FRAME_SEC) {
      const e = energyAt(t);
      if (e < bestE) {
        bestE = e;
        best = t;
      }
    }
    // Sirf tabhi shift karo jab sahi me khamoshi mili, warna nominal par kato
    cuts.push(bestE < SILENCE_ABS ? best : nominal);
  }
  cuts.push(totalDuration);

  const chunks: AudioChunkRange[] = cuts.slice(0, -1).map((offsetSec, index) => ({
    offsetSec,
    durationSec: cuts[index + 1] - offsetSec,
    index,
  }));
  return {
    chunks,
    totalDuration,
    encodeRange: ({ offsetSec, durationSec }: AudioChunkRange) => encodeChunk(mono.subarray(
      Math.floor(offsetSec * TARGET_SR),
      Math.floor((offsetSec + durationSec) * TARGET_SR),
    )),
  };
}
