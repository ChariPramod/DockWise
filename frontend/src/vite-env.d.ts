/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Origin of the DockWise API, e.g. http://127.0.0.1:8000. "/" or "" means the page's own origin. */
  readonly VITE_API_BASE?: string;
  /** Leaflet tile URL template. */
  readonly VITE_TILE_URL?: string;
  /** HTML attribution shown on the map for the tiles above. */
  readonly VITE_TILE_ATTRIBUTION?: string;
  /** Base URL prepended to repository docs paths returned by /explain. */
  readonly VITE_DOCS_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
