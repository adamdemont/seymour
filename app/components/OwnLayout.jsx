// A layout a module draws for its type's list (core/modules.js, ItemTypePlug.ownLayout:
// Social's timeline, 2.1.1), loaded the first time it shows. Until it has loaded, the
// list's place is held, empty, so the page doesn't jump.

import { useEffect, useState } from 'preact/hooks';
import { loadPart } from '@core/modules.js';

/** @typedef {NonNullable<import('@core/modules.js').ItemTypePlug['ownLayout']>} Plug */
/** @param {{ plug: Plug, rows: any[], hrefOf: (row: any) => string, selected: string | null, label: string }} props */
export function OwnLayout({ plug, rows, hrefOf, selected, label }) {
  const [Part, setPart] = useState(/** @type {any} */ (null));
  useEffect(() => {
    let alive = true;
    loadPart(plug.part).then((p) => { if (alive) setPart(() => p); });
    return () => { alive = false; };
  }, [plug.part]);
  if (!Part) return <div class="own-layout" aria-label={label} aria-busy="true" />;
  return <Part rows={rows} hrefOf={hrefOf} selected={selected} label={label} />;
}
