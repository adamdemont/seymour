// Types for what Vite imports that TypeScript doesn't know: stylesheets and images.
declare module '*.css' {}
declare module '*.svg' { const url: string; export default url; }
declare module '*.png' { const url: string; export default url; }
declare module '*.woff2' { const url: string; export default url; }
declare module '*?raw' { const text: string; export default text; }
declare module '*?worker&url' { const url: string; export default url; }
// A file served as it is, by its address (MapLibre's worker, app/EventMap.jsx).
declare module '*?url' { const url: string; export default url; }

declare const __APP_VERSION__: string;
/** When this build was made, in milliseconds: what Send feedback names as the version. */
declare const __BUILT_AT__: number;

/** Each named query's tables, and the list cap, from db/v2/queries.js (vite.config.js). */
declare module 'virtual:query-tables' {
  export const TABLES: Record<string, string[]>;
  export const LIST_CAP: number;
}
