/**
 * Converts raw 16-bit linear PCM audio buffer to standard RIFF/WAVE container,
 * or returns an existing WAV buffer untouched (e.g. Gemini 3.8 unary responses).
 */
export function pcmToWav(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const chunkSize = 36 + dataSize;

  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(chunkSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

export function ensureWavDataUrl(
  base64Data: string,
  rawMime = "audio/L16;rate=24000"
): {
  audioDataUrl: string;
  wavBuffer: Buffer;
  sampleRate: number;
  durationSeconds: number;
} {
  const rateMatch = rawMime.match(/rate=(\d+)/);
  const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
  const rawBuffer = Buffer.from(base64Data, "base64");
  const isAlreadyWav =
    rawMime.toLowerCase().includes("wav") ||
    (rawBuffer.length >= 12 &&
      rawBuffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      rawBuffer.subarray(8, 12).toString("ascii") === "WAVE");

  const wavBuffer = isAlreadyWav ? rawBuffer : pcmToWav(rawBuffer, sampleRate, 1, 16);
  const pcmByteLen = isAlreadyWav ? Math.max(0, rawBuffer.length - 44) : rawBuffer.length;
  const durationSeconds = +(pcmByteLen / (sampleRate * 2)).toFixed(2);

  return {
    audioDataUrl: `data:audio/wav;base64,${wavBuffer.toString("base64")}`,
    wavBuffer,
    sampleRate,
    durationSeconds,
  };
}
