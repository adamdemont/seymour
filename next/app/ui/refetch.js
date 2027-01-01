// Asks for every one of the app's scripts outside a script tag, so a browser that remembers a missing file (Safari) forgets it. True when all of them came.
export const refetch = async () => {
  try {
    const signal = AbortSignal.timeout(20000); const list = [...new Set((await (await fetch('sw.js', { cache: 'no-cache', signal })).text()).match(/\/next\/assets\/[^"]+\.js/g) ?? [])];
    return list.length > 0 && (await Promise.all(list.map(async (f) => { const r = await fetch(f, { signal }); await r.arrayBuffer(); return r.ok; }))).every(Boolean);
  } catch { return false; }
};
