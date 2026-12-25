// Everything a tool can look up when asked. Each file holds one subject; a lookup names its service, the tools it sits under, what it asks and what it shows.
import { lookups as places } from './look-places.js';

export const LOOKUPS = [...places];
