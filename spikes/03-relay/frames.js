// Reads the relay's batch answer: one frame per feed, as each finishes.
//   [4 bytes: details length] [details JSON] [4 bytes: body length] [body]

export async function* readFrames(response) {
  const reader = response.body.getReader();
  let buffer = new Uint8Array(0);
  const decoder = new TextDecoder();
  for (;;) {
    // Take whole frames out of what has arrived so far.
    for (;;) {
      if (buffer.length < 4) break;
      const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      const metaLength = view.getUint32(0, true);
      if (buffer.length < 8 + metaLength) break;
      const bodyLength = view.getUint32(4 + metaLength, true);
      const end = 8 + metaLength + bodyLength;
      if (buffer.length < end) break;
      const details = JSON.parse(decoder.decode(buffer.subarray(4, 4 + metaLength)));
      const body = buffer.slice(8 + metaLength, end);
      buffer = buffer.slice(end);
      yield { details, body };
      if (details.done) return;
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
