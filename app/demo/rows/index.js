// Demo Mode's hand-picked rows, every part together (docs/demo.md): by "<module>.<tab>", each row a few
// of the tab's own columns (form names), with `_ref` saying where its joke or in-joke is from.
// A tab with no rows here is filled plainly, and the Demo mode browser test fails until it has some.

import p1 from './part1.js';
import p2 from './part2.js';
import p3 from './part3.js';
import p4 from './part4.js';
import p5 from './part5.js';

/** @type {Record<string, Record<string, any>[]>} */
export const ROWS = { ...p1, ...p2, ...p3, ...p4, ...p5 };
