// SHA-256 round constants (cube roots of first 64 primes, fractional parts)
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

// Streaming SHA-256 — processes data in 64-byte blocks so we don't
// have to load the whole file into memory at once.
class SHA256Stream {
  private h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);
  private pending = new Uint8Array(64);
  private pendingCount = 0;
  private totalBytes = 0;
  private w = new Uint32Array(64);

  private processBlock(block: Uint8Array, offset: number) {
    const w = this.w;
    const h = this.h;

    // Load block as 16 big-endian 32-bit words
    for (let j = 0; j < 16; j++) {
      const idx = offset + j * 4;
      w[j] = (block[idx] << 24) |
              (block[idx + 1] << 16) |
              (block[idx + 2] << 8) |
              block[idx + 3];
    }

    // Expand to 64 words
    for (let j = 16; j < 64; j++) {
      const w15 = w[j - 15];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const w2 = w[j - 2];
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
    }

    let a = h[0], b = h[1], c = h[2], d = h[3];
    let e = h[4], f = h[5], g = h[6], hVal = h[7];

    for (let j = 0; j < 64; j++) {
      const ch = (e & f) ^ (~e & g);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const sigma0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const sigma1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (hVal + sigma1 + ch + K[j] + w[j]) | 0;
      const t2 = (sigma0 + maj) | 0;

      hVal = g; g = f; f = e;
      e = (d + t1) | 0;
      d = c; c = b; b = a;
      a = (t1 + t2) | 0;
    }

    h[0] = (h[0] + a) | 0;
    h[1] = (h[1] + b) | 0;
    h[2] = (h[2] + c) | 0;
    h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0;
    h[5] = (h[5] + f) | 0;
    h[6] = (h[6] + g) | 0;
    h[7] = (h[7] + hVal) | 0;
  }

  public update(data: Uint8Array) {
    let offset = 0;
    const len = data.length;
    this.totalBytes += len;

    if (this.pendingCount > 0) {
      const fillLen = 64 - this.pendingCount;
      if (len >= fillLen) {
        this.pending.set(data.subarray(0, fillLen), this.pendingCount);
        this.processBlock(this.pending, 0);
        this.pendingCount = 0;
        offset = fillLen;
      } else {
        this.pending.set(data, this.pendingCount);
        this.pendingCount += len;
        return;
      }
    }

    while (offset + 64 <= len) {
      this.processBlock(data, offset);
      offset += 64;
    }

    if (offset < len) {
      this.pending.set(data.subarray(offset), 0);
      this.pendingCount = len - offset;
    }
  }

  public finalize(): string {
    const bitLength = this.totalBytes * 8;

    this.update(new Uint8Array([0x80]));

    while (this.pendingCount !== 56) {
      if (this.pendingCount > 56) {
        this.update(new Uint8Array(64 - this.pendingCount));
      } else {
        this.update(new Uint8Array(56 - this.pendingCount));
      }
    }

    // Append message length as 64-bit big-endian
    const finalBytes = new Uint8Array(8);
    const hi = Math.floor(bitLength / 0x100000000) & 0xffffffff;
    const lo = bitLength & 0xffffffff;
    finalBytes[0] = (hi >>> 24) & 0xff;
    finalBytes[1] = (hi >>> 16) & 0xff;
    finalBytes[2] = (hi >>> 8) & 0xff;
    finalBytes[3] = hi & 0xff;
    finalBytes[4] = (lo >>> 24) & 0xff;
    finalBytes[5] = (lo >>> 16) & 0xff;
    finalBytes[6] = (lo >>> 8) & 0xff;
    finalBytes[7] = lo & 0xff;
    this.update(finalBytes);

    return Array.from(this.h)
      .map(val => (val >>> 0).toString(16).padStart(8, '0'))
      .join('');
  }
}

// Compute SHA-256 of a Blob/File.
// Uses SubtleCrypto when available (faster, native), otherwise falls back
// to the streaming JS implementation above which reads in 1MB chunks.
export async function computeSHA256(blob: Blob): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const buffer = await blob.arrayBuffer();
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(hashBuffer))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (err) {
      console.warn('SubtleCrypto unavailable, falling back to JS implementation:', err);
    }
  }

  const stream = new SHA256Stream();
  const chunkSize = 1024 * 1024; // 1 MB
  let offset = 0;
  while (offset < blob.size) {
    const slice = blob.slice(offset, offset + chunkSize);
    const buf = await slice.arrayBuffer();
    stream.update(new Uint8Array(buf));
    offset += chunkSize;
  }
  return stream.finalize();
}

export function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(decimals < 0 ? 0 : decimals)) + ' ' + sizes[i];
}

export function formatSpeed(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`;
}
