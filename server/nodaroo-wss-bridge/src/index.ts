import { connect } from 'cloudflare:sockets';

const UPSTREAM_HOST = 'nl1.nodaroo.fun';
const UPSTREAM_PORT = 27152;

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Upgrade'
};

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.byteLength === 0) return b;
  if (b.byteLength === 0) return a;
  const out = new Uint8Array(a.byteLength + b.byteLength);
  out.set(a, 0);
  out.set(b, a.byteLength);
  return out;
}

/** Build a masked RFC 6455 client->server WebSocket frame. */
function buildMaskedFrame(opcode: number, payload: Uint8Array): Uint8Array {
  const len = payload.byteLength;
  let headerLen = 2;
  if (len >= 126 && len <= 65535) headerLen = 4;
  else if (len > 65535) headerLen = 10;

  const frame = new Uint8Array(headerLen + 4 + len);
  frame[0] = 0x80 | (opcode & 0x0f); // FIN = 1

  if (len < 126) {
    frame[1] = 0x80 | len;
  } else if (len <= 65535) {
    frame[1] = 0x80 | 126;
    frame[2] = (len >> 8) & 0xff;
    frame[3] = len & 0xff;
  } else {
    frame[1] = 0x80 | 127;
    const hi = Math.floor(len / 0x100000000);
    const lo = len >>> 0;
    frame[2] = (hi >> 24) & 0xff;
    frame[3] = (hi >> 16) & 0xff;
    frame[4] = (hi >> 8) & 0xff;
    frame[5] = hi & 0xff;
    frame[6] = (lo >> 24) & 0xff;
    frame[7] = (lo >> 16) & 0xff;
    frame[8] = (lo >> 8) & 0xff;
    frame[9] = lo & 0xff;
  }

  const mask = new Uint8Array(4);
  crypto.getRandomValues(mask);
  frame.set(mask, headerLen);

  const payloadOffset = headerLen + 4;
  for (let i = 0; i < len; i++) {
    frame[payloadOffset + i] = payload[i] ^ mask[i & 3];
  }
  return frame;
}

function findHeaderEnd(buf: Uint8Array): number {
  for (let i = 0; i <= buf.byteLength - 4; i++) {
    if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10) {
      return i + 4;
    }
  }
  return -1;
}

async function proxyHttpGet(pathAndQuery: string): Promise<Response> {
  const tcp = connect({ hostname: UPSTREAM_HOST, port: UPSTREAM_PORT });
  const writer = tcp.writable.getWriter();
  const encoder = new TextEncoder();
  await writer.write(
    encoder.encode(
      `GET ${pathAndQuery} HTTP/1.0\r\nHost: ${UPSTREAM_HOST}:${UPSTREAM_PORT}\r\nConnection: close\r\n\r\n`
    )
  );
  writer.releaseLock();

  const reader = tcp.readable.getReader();
  let raw = new Uint8Array(0);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) raw = concatBytes(raw, value);
      if (raw.byteLength > 65536) break;
    }
  } finally {
    reader.releaseLock();
    try {
      await tcp.close();
    } catch {
      // ignore
    }
  }

  const sep = findHeaderEnd(raw);
  if (sep < 0) {
    return new Response(JSON.stringify({ ok: false, error: 'Upstream unavailable' }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
  const body = new TextDecoder().decode(raw.subarray(sep));
  return new Response(body, {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

async function handleWebSocketProxy(request: Request, url: URL): Promise<Response> {
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();

  const tcp = connect({ hostname: UPSTREAM_HOST, port: UPSTREAM_PORT });
  const writer = tcp.writable.getWriter();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  let writeChain = Promise.resolve();
  let closed = false;
  let handshakeDone = false;
  const pendingClientFrames: Uint8Array[] = [];

  const enqueueWrite = (bytes: Uint8Array) => {
    if (closed) return;
    writeChain = writeChain
      .then(() => writer.write(bytes))
      .catch(() => {
        shutdown(1011, 'Upstream write failed');
      });
  };

  const shutdown = (code = 1000, reason = 'Closed') => {
    if (closed) return;
    closed = true;
    try {
      server.close(code, reason);
    } catch {
      // ignore
    }
    try {
      writer.releaseLock();
    } catch {
      // ignore
    }
    try {
      void tcp.close();
    } catch {
      // ignore
    }
  };

  // Queue messages coming from browser client -> Nodaroo TCP socket
  server.addEventListener('message', (ev) => {
    if (closed) return;
    let frame: Uint8Array;
    if (typeof ev.data === 'string') {
      frame = buildMaskedFrame(0x1, encoder.encode(ev.data));
    } else if (ev.data instanceof ArrayBuffer) {
      frame = buildMaskedFrame(0x2, new Uint8Array(ev.data));
    } else if (ArrayBuffer.isView(ev.data)) {
      frame = buildMaskedFrame(0x2, new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength));
    } else {
      return;
    }

    if (!handshakeDone) {
      if (pendingClientFrames.length < 32) pendingClientFrames.push(frame);
    } else {
      enqueueWrite(frame);
    }
  });

  server.addEventListener('close', () => {
    if (!closed && handshakeDone) {
      enqueueWrite(buildMaskedFrame(0x8, new Uint8Array(0)));
    }
    shutdown(1000, 'Client closed');
  });

  server.addEventListener('error', () => {
    shutdown(1011, 'Client error');
  });

  // Perform RFC 6455 Upgrade handshake with Nodaroo Node.js server
  const keyBytes = new Uint8Array(16);
  crypto.getRandomValues(keyBytes);
  let binStr = '';
  for (let i = 0; i < keyBytes.length; i++) binStr += String.fromCharCode(keyBytes[i]);
  const wsKey = btoa(binStr);

  const pathAndQuery = `${url.pathname}${url.search}`;
  enqueueWrite(
    encoder.encode(
      `GET ${pathAndQuery} HTTP/1.1\r\n` +
        `Host: ${UPSTREAM_HOST}:${UPSTREAM_PORT}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${wsKey}\r\n` +
        `Sec-WebSocket-Version: 13\r\n\r\n`
    )
  );

  // Pump upstream Nodaroo frames -> browser WebSocket
  void (async () => {
    const reader = tcp.readable.getReader();
    let buf = new Uint8Array(0);
    let fragOpcode = 0;
    let fragBuf = new Uint8Array(0);

    try {
      // 1. Read HTTP 101 Switching Protocols header
      while (!handshakeDone && !closed) {
        const { value, done } = await reader.read();
        if (done) {
          shutdown(1011, 'Upstream closed during handshake');
          return;
        }
        if (value) buf = concatBytes(buf, value);
        const sep = findHeaderEnd(buf);
        if (sep >= 0) {
          const headerText = decoder.decode(buf.subarray(0, sep));
          if (!headerText.startsWith('HTTP/1.1 101')) {
            shutdown(1011, 'Upstream rejected WebSocket upgrade');
            return;
          }
          buf = buf.subarray(sep);
          handshakeDone = true;
          for (const f of pendingClientFrames) enqueueWrite(f);
          pendingClientFrames.length = 0;
        }
      }

      // 2. Parse RFC 6455 frames continuously
      while (!closed) {
        while (buf.byteLength >= 2) {
          const b0 = buf[0];
          const b1 = buf[1];
          const fin = (b0 & 0x80) !== 0;
          const opcode = b0 & 0x0f;
          const masked = (b1 & 0x80) !== 0;
          let payloadLen = b1 & 0x7f;
          let offset = 2;

          if (payloadLen === 126) {
            if (buf.byteLength < 4) break;
            payloadLen = (buf[2] << 8) | buf[3];
            offset = 4;
          } else if (payloadLen === 127) {
            if (buf.byteLength < 10) break;
            const hi = (buf[2] * 0x1000000) + ((buf[3] << 16) | (buf[4] << 8) | buf[5]);
            const lo = ((buf[6] << 24) >>> 0) + ((buf[7] << 16) | (buf[8] << 8) | buf[9]);
            payloadLen = hi * 0x100000000 + lo;
            offset = 10;
          }

          const maskBytes = masked ? 4 : 0;
          if (buf.byteLength < offset + maskBytes + payloadLen) break;

          let payload = buf.subarray(offset + maskBytes, offset + maskBytes + payloadLen);
          if (masked) {
            const mask = buf.subarray(offset, offset + 4);
            const unmasked = new Uint8Array(payloadLen);
            for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i] ^ mask[i & 3];
            payload = unmasked;
          }
          buf = buf.subarray(offset + maskBytes + payloadLen);

          if (opcode === 0x8) {
            shutdown(1000, 'Upstream closed');
            return;
          } else if (opcode === 0x9) {
            enqueueWrite(buildMaskedFrame(0xA, payload));
          } else if (opcode === 0xA) {
            // pong ignored
          } else {
            const effectiveOp = opcode === 0x0 ? fragOpcode : opcode;
            if (!fin) {
              if (opcode !== 0x0) {
                fragOpcode = opcode;
                fragBuf = new Uint8Array(payload);
              } else {
                fragBuf = concatBytes(fragBuf, payload);
              }
            } else {
              const full = opcode === 0x0 ? concatBytes(fragBuf, payload) : payload;
              fragOpcode = 0;
              fragBuf = new Uint8Array(0);
              if (effectiveOp === 0x1) {
                server.send(decoder.decode(full));
              } else if (effectiveOp === 0x2) {
                const copy = new Uint8Array(full.byteLength);
                copy.set(full);
                server.send(copy.buffer);
              }
            }
          }
        }

        const { value, done } = await reader.read();
        if (done) break;
        if (value) buf = concatBytes(buf, value);
      }
    } catch {
      // connection closed
    } finally {
      reader.releaseLock();
      shutdown(1000, 'Stream ended');
    }
  })();

  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return proxyHttpGet('/health');
    }

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket' && /^\/room\/[a-zA-Z0-9_-]{1,32}$/.test(url.pathname)) {
      return handleWebSocketProxy(request, url);
    }

    if (/^\/room\/[a-zA-Z0-9_-]{1,32}$/.test(url.pathname)) {
      return proxyHttpGet(url.pathname);
    }

    return new Response('FishingPro3D Nodaroo SV2 WSS Bridge · Connect via wss://<host>/room/<roomId>', {
      status: 200,
      headers: corsHeaders
    });
  }
};
