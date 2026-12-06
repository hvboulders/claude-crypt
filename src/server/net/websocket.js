// ---------- minimal WebSocket (RFC 6455) ----------
export const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export function frame(op, payload) {
  const len = payload.length;
  let h;
  if (len < 126) h = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(len, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeUInt32BE(0, 2); h.writeUInt32BE(len, 6); }
  return Buffer.concat([h, payload]);
}
export function sendRaw(client, buf) {
  const s = client && client.socket;
  if (!s || s.destroyed || !s.writable) return;
  if (s.writableLength > 1024 * 1024) return;
  s.write(buf);
}
export function send(client, obj) { sendRaw(client, frame(1, Buffer.from(JSON.stringify(obj)))); }

