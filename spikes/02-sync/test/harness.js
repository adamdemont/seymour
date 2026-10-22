// Test helpers: SQLite in Node, a pretend cloud folder that behaves like the real ones
// at their worst (new files show up in listings late, requests fail, a write can succeed
// even though the device was told it failed), and a seeded random generator.

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import argon2 from 'hash-wasm/dist/argon2.umd.min.js';
import { useArgon2 } from '../engine/codec.js';

useArgon2(argon2.argon2id);

let sqlite3 = null;
export async function openDb() {
  sqlite3 ??= await sqlite3InitModule();
  return new sqlite3.oo1.DB(':memory:');
}

export function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  next.id = (length = 12) => Array.from({ length }, () => 'abcdefghijklmnopqrstuvwxyz234567'[Math.floor(next() * 32)]).join('');
  return next;
}

export class NotFound extends Error { constructor(p) { super(`${p} not found`); this.name = 'NotFound'; } }
export class NetworkError extends Error { constructor(what) { super(`network failed during ${what}`); this.name = 'NetworkError'; } }

// One shared folder. Time moves in ticks; a new file appears in listings after a random
// delay of up to `lag` ticks, though it can be read straight away by anyone who knows it.
export class MemoryCloud {
  constructor({ rand, lag = 0 }) {
    this.rand = rand;
    this.lag = lag;
    this.time = 0;
    this.files = new Map();
    this.counts = { list: 0, read: 0, write: 0, remove: 0, bytesWritten: 0 };
  }

  view({ failRate = 0 } = {}) {
    const cloud = this;
    const maybeFail = (what) => { if (cloud.rand.chance(view.failRate)) throw new NetworkError(what); };
    const view = {
      failRate,
      async list(prefix) {
        maybeFail('list');
        cloud.counts.list += 1;
        return [...cloud.files].filter(([p, f]) => p.startsWith(prefix) && f.visibleAt <= cloud.time)
          .map(([path, f]) => ({ path, size: f.bytes.length }));
      },
      async read(path) {
        maybeFail('read');
        cloud.counts.read += 1;
        const f = cloud.files.get(path);
        if (!f) throw new NotFound(path);
        return f.bytes;
      },
      async write(path, bytes, { ifAbsent = false } = {}) {
        maybeFail('write');
        if (ifAbsent && cloud.files.has(path)) { const e = new Error('exists'); e.name = 'Conflict'; throw e; }
        cloud.counts.write += 1;
        cloud.counts.bytesWritten += bytes.length;
        const old = cloud.files.get(path);
        const delay = cloud.lag ? cloud.rand.int(cloud.lag + 1) : 0;
        cloud.files.set(path, { bytes: new Uint8Array(bytes), visibleAt: old ? old.visibleAt : cloud.time + delay });
        maybeFail('write (after saving)'); // the save went through, but the answer was lost
      },
      async remove(path) {
        maybeFail('remove');
        cloud.counts.remove += 1;
        cloud.files.delete(path);
      },
    };
    return view;
  }

  totalBytes(prefix = '') {
    let n = 0;
    for (const [p, f] of this.files) if (p.startsWith(prefix)) n += f.bytes.length;
    return n;
  }
}
