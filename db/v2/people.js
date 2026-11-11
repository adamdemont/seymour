// People across sources (docs/data-model.md, "People"). Seymour suggests that a byline, an
// account or a guest is someone you already have; you answer, and only the answer is
// stored (decided November 11). An answer's key is derived from what it is about, so two
// devices answering about the same byline write one row.

import { derivedKey } from '../keys.js';

/** How a name or handle is compared: as Items.AuthorKey is. */
export const identityValue = (/** @type {string} */ text) => text.trim().toLowerCase();

/**
 * The key of an answer about one identity.
 * @param {string} kind Byline, Account, Guest, Host, Channel
 * @param {string} value as identityValue gives it
 * @param {string | null} [sourceKey] the source a byline is at; empty = anywhere
 */
export const identityKey = (kind, value, sourceKey = null) => derivedKey(`identity\n${kind}\n${value}\n${sourceKey ?? ''}`);
