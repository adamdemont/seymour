/** How long a search by name waits for one service. The others' answers show without it. */
export const NAME_WAIT = 8000;
/** An answer, or null when it takes too long: one slow service never holds up what the others found. @template T @param {Promise<T>} answer @param {number} [ms] @returns {Promise<T | null>} */
export function inTime(answer, ms = NAME_WAIT) {
  /** @type {any} */ let timer;
  return Promise.race([answer, new Promise((r) => { timer = setTimeout(() => r(null), ms); })]).finally(() => clearTimeout(timer));
}
