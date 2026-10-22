// Reads the relay's batch answer: small messages, each saying which feed it belongs to.
//   [1 byte: kind] [2 bytes: feed number] [4 bytes: length] [payload]
//   1 start (JSON details), 2 a piece of the feed, 3 end (JSON), 4 batch done
// Yields { details, body } for each feed as soon as its end arrives.

export async function* readFrames(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const feeds = new Map();
  let buffer = new Uint8Array(0);
  for (;;) {
    for (;;) {
      if (buffer.length < 7) break;
      const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      const kind = buffer[0];
      const index = view.getUint16(1, true);
      const length = view.getUint32(3, true);
      if (buffer.length < 7 + length) break;
      const payload = buffer.slice(7, 7 + length);
      buffer = buffer.slice(7 + length);
      if (kind === 4) {
        while (!(await reader.read()).done) { /* the stream ends right after; read to the end */ }
        return;
      }
      const f = feeds.get(index) || { details: { i: index }, parts: [], size: 0 };
      feeds.set(index, f);
      if (kind === 1) Object.assign(f.details, JSON.parse(decoder.decode(payload)));
      else if (kind === 2) { f.parts.push(payload); f.size += payload.length; }
      else if (kind === 3) {
        Object.assign(f.details, JSON.parse(decoder.decode(payload)));
        const body = new Uint8Array(f.size);
        let at = 0;
        for (const p of f.parts) { body.set(p, at); at += p.length; }
        feeds.delete(index);
        yield { details: f.details, body };
      }
    }
    const { value, done } = await reader.read();
    if (done) {
      if (buffer.length) throw new Error('The relay stopped partway through.');
      return;
    }
    const joined = new Uint8Array(buffer.length + value.length);
    joined.set(buffer, 0);
    joined.set(value, buffer.length);
    buffer = joined;
  }
}
