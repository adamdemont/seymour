// The kinds of field a records table has (db/v2/records.js), as short helpers for
// db/v2/record-tables.js: T text, L long text, C choice, D date, DT date and time, P partial date, W whole number,
// N number, M money, B yes or no, U https link, R a row in another table.

/** @typedef {import('./records.js').FieldSpec} FieldSpec */

const T = (/** @type {number} */ max = 200, /** @type {Partial<FieldSpec>} */ o = {}) => /** @type {FieldSpec} */ ({ type: 'text', max, ...o });
const L = (/** @type {number} */ max = 4000) => /** @type {FieldSpec} */ ({ type: 'long', max });
const C = (/** @type {readonly string[]} */ options, /** @type {Partial<FieldSpec>} */ o = {}) => /** @type {FieldSpec} */ ({ type: 'choice', options, ...o });
const D = /** @type {FieldSpec} */ ({ type: 'date' });
const DT = /** @type {FieldSpec} */ ({ type: 'datetime' });
const P = /** @type {FieldSpec} */ ({ type: 'partial' });
const W = (/** @type {number} */ min, /** @type {number} */ max) => /** @type {FieldSpec} */ ({ type: 'whole', min, max });
const N = (/** @type {number} */ min, /** @type {number} */ max) => /** @type {FieldSpec} */ ({ type: 'number', min, max });
const M = /** @type {FieldSpec} */ ({ type: 'money', min: 0, max: 1e8 });
const B = /** @type {FieldSpec} */ ({ type: 'check' });
const U = /** @type {FieldSpec} */ ({ type: 'url' });
const R = (/** @type {string} */ ref, /** @type {Partial<FieldSpec>} */ o = {}) => /** @type {FieldSpec} */ ({ type: 'ref', ref, ...o });

export const F = { T, L, C, D, DT, P, W, N, M, B, U, R };

