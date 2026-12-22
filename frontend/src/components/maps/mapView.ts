import type { Map as LeafletMap } from 'leaflet';
import { useSyncExternalStore } from 'react';

/** Below this width of a map: smaller marks, fewer and smaller names, the scale bar at the top. */
export const SMALL_MAP = 490;

/** Width of a map in px, also after it was resized; null while there is no map. */
export function useMapWidth(map: LeafletMap | null): number | null {
  return useSyncExternalStore(
    (onChange) => {
      map?.on('resize', onChange);
      return () => void map?.off('resize', onChange);
    },
    () => (map ? map.getSize().x : null),
  );
}

/**
 * Draws a component again whenever the map shows another area, and names the area. With
 * `during`, also at every step while the map is dragged.
 */
export function useMapView(map: LeafletMap, { during = false }: { during?: boolean } = {}): string {
  return useSyncExternalStore(
    (onChange) => {
      const events = during ? 'move zoomend resize' : 'moveend zoomend resize';
      map.on(events, onChange);
      return () => void map.off(events, onChange);
    },
    () => {
      const { x, y } = map.getSize();
      return `${map.getBounds().toBBoxString()},${x},${y}`;
    },
  );
}
