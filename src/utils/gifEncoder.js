// Pure JavaScript Animated GIF89a Encoder (256-color 6-6-6 + gray palette with LZW compression)

function buildPalette() {
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  // 216 web-safe RGB cube (6x6x6)
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = r * 51;
        pal[idx++] = g * 51;
        pal[idx++] = b * 51;
      }
    }
  }
  // 40 grayscale shades for remaining slots
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i / 39) * 255);
    pal[idx++] = v;
    pal[idx++] = v;
    pal[idx++] = v;
  }
  return pal;
}

const GLOBAL_PALETTE = buildPalette();

function quantizeFrame(rgba) {
  const len = rgba.length / 4;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    const off = i * 4;
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    // Fast 6x6x6 cube mapping
    const ri = Math.round((r / 255) * 5);
    const gi = Math.round((g / 255) * 5);
    const bi = Math.round((b / 255) * 5);
    out[i] = ri * 36 + gi * 6 + bi;
  }
  return out;
}

function lzwEncode(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const output = [];
  let bitBuf = 0;
  let bitCount = 0;

  const writeBits = (code, bits) => {
    bitBuf |= code << bitCount;
    bitCount += bits;
    while (bitCount >= 8) {
      output.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map();

  const resetDict = () => {
    dict = new Map();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  writeBits(clearCode, codeSize);
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    if (dict.has(key)) {
      prefix = dict.get(key);
    } else {
      writeBits(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        writeBits(clearCode, codeSize);
        resetDict();
      }
      prefix = k;
    }
  }
  writeBits(prefix, codeSize);
  writeBits(eoiCode, codeSize);
  if (bitCount > 0) output.push(bitBuf & 0xff);
  return new Uint8Array(output);
}

/**
 * Encodes an array of ImageData frames into an animated GIF89a Blob.
 * @param {ImageData[]} frames
 * @param {number} width
 * @param {number} height
 * @param {number} delayMs Frame delay in milliseconds
 */
export function encodeAnimatedGif(frames, width, height, delayMs = 100) {
  const bytes = [];
  const pushStr = (s) => { for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i)); };
  const pushU16 = (v) => { bytes.push(v & 0xff, (v >> 8) & 0xff); };

  // Header
  pushStr('GIF89a');
  // Logical Screen Descriptor
  pushU16(width);
  pushU16(height);
  bytes.push(0xf7, 0, 0); // Global color table flag=1, 8-bit, size=256 (2^(7+1))
  for (let i = 0; i < GLOBAL_PALETTE.length; i++) bytes.push(GLOBAL_PALETTE[i]);

  // Netscape 2.0 looping extension (infinite loop)
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const delayCs = Math.max(2, Math.round(delayMs / 10));

  for (const frame of frames) {
    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    bytes.push(0x00, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    bytes.push(0x00);

    // LZW Image Data
    bytes.push(8); // LZW min code size
    const compressed = lzwEncode(quantizeFrame(frame.data), 8);
    for (let i = 0; i < compressed.length; i += 255) {
      const chunk = compressed.subarray(i, Math.min(i + 255, compressed.length));
      bytes.push(chunk.length);
      for (let j = 0; j < chunk.length; j++) bytes.push(chunk[j]);
    }
    bytes.push(0x00); // Block terminator
  }

  bytes.push(0x3b); // GIF Trailer
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}
