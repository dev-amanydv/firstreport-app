// Reads an uploaded ad image's type and size from its header bytes, so the admin needs no image library.
// null for anything that is not a JPEG, PNG or WebP we can read.
export type ImageInfo = { type: "jpeg" | "png" | "webp"; contentType: string; width: number; height: number };

export function imageInfo(bytes: Buffer): ImageInfo | null {
  if (bytes.length >= 24 && bytes.readUInt32BE(0) === 0x89504e47 && bytes.toString("ascii", 12, 16) === "IHDR") {
    return sized("png", "image/png", bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  }
  if (bytes.length >= 30 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    const chunk = bytes.toString("ascii", 12, 16);
    if (chunk === "VP8X") return sized("webp", "image/webp", 1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3));
    if (chunk === "VP8 ") return sized("webp", "image/webp", bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff);
    if (chunk === "VP8L") {
      const bits = bytes.readUInt32LE(21);
      return sized("webp", "image/webp", 1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff));
    }
    return null;
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) return jpegSize(bytes);
  return null;
}

function sized(type: ImageInfo["type"], contentType: string, width: number, height: number): ImageInfo | null {
  return width > 0 && height > 0 ? { type, contentType, width, height } : null;
}

// Walks the JPEG segments to the first start-of-frame marker, which holds the size.
function jpegSize(bytes: Buffer): ImageInfo | null {
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1]!;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const length = bytes.readUInt16BE(at + 2);
    const frame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (frame) return sized("jpeg", "image/jpeg", bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5));
    at += 2 + length;
  }
  return null;
}
