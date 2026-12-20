export function encodeWavArrayBufferFromChannels(channelArrays, sampleRate, options = {}) {
  const { bitDepth = 24, normalize = false, removeDcOffset = false } = options;
  if (!Array.isArray(channelArrays) || channelArrays.length === 0) {
    throw new Error('encodeWavArrayBufferFromChannels requer ao menos 1 canal.');
  }
  if (![16, 24, 32].includes(bitDepth)) {
    throw new Error(`bitDepth inválido: ${bitDepth}. Use 16, 24 ou 32.`);
  }

  const numChannels = channelArrays.length;
  const numFrames = channelArrays[0].length;
  const channels = [];
  let maxPeak = 0;

  for (let ch = 0; ch < numChannels; ch++) {
    const raw = channelArrays[ch];
    const data = new Float32Array(numFrames);
    for (let i = 0; i < numFrames; i++) data[i] = Number.isFinite(raw[i]) ? raw[i] : 0;

    if (removeDcOffset && numFrames > 0) {
      let sum = 0;
      for (let i = 0; i < numFrames; i++) sum += data[i];
      const mean = sum / numFrames;
      for (let i = 0; i < numFrames; i++) data[i] -= mean;
    }

    for (let i = 0; i < numFrames; i++) {
      const abs = Math.abs(data[i]);
      if (abs > maxPeak) maxPeak = abs;
    }
    channels.push(data);
  }

  const gain = normalize && maxPeak > 1e-9 ? 0.99 / maxPeak : 1.0;
  const isFloat = bitDepth === 32;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, isFloat ? 3 : 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i] * gain));
      if (bitDepth === 16) {
        view.setInt16(offset, Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), true);
        offset += 2;
      } else if (bitDepth === 24) {
        const val = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff);
        view.setUint8(offset, val & 0xff);
        view.setUint8(offset + 1, (val >> 8) & 0xff);
        view.setUint8(offset + 2, (val >> 16) & 0xff);
        offset += 3;
      } else {
        view.setFloat32(offset, s, true);
        offset += 4;
      }
    }
  }
  return buffer;
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function writeAscii(view, offset, str) {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}
