// ZIP tối giản: ghi không nén (ảnh JPEG đã nén sẵn), đọc được cả bản nén deflate
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const bytes = list => { const v = new DataView(new ArrayBuffer(list.reduce((n, [s]) => n + s, 0))); let o = 0; for (const [s, x] of list) { s === 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += s; } return v.buffer; };

function makeZip(files) {
  const parts = [], dir = []; let offset = 0, dirSize = 0;
  const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), data = new Uint8Array(f.data);
    const common = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    parts.push(bytes([[4, 0x04034b50], ...common]), name, data);
    dir.push(bytes([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
    offset += 30 + name.length + data.length; dirSize += 46 + name.length;
  }
  return [...parts, ...dir, bytes([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, dirSize], [4, offset], [2, 0]])];
}

async function readZip(buf) {
  const v = new DataView(buf), out = new Map();
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('file ZIP bị hỏng');
  let o = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const method = v.getUint16(o + 10, true), crc = v.getUint32(o + 16, true), size = v.getUint32(o + 20, true), n = v.getUint16(o + 28, true), local = v.getUint32(o + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, o + 46, n));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    let data = buf.slice(start, start + size);
    if (method === 8) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    else if (method !== 0) throw new Error('kiểu nén ZIP không hỗ trợ');
    if (crc32(new Uint8Array(data)) !== crc) throw new Error('file ZIP bị hỏng');
    out.set(name, data);
    o += 46 + n + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
  }
  return out;
}
