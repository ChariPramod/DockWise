import type { Map as LeafletMap } from 'leaflet';
import { useSyncExternalStore } from 'react';
import { Icon } from '../Icon';

/** How far the map can still go: "in", "out", both or, while there is no map, nothing. */
function useZoomRoom(map: LeafletMap | null): string {
  return useSyncExternalStore(
    (onChange) => {
      map?.on('zoomend zoomlevelschange', onChange);
      return () => void map?.off('zoomend zoomlevelschange', onChange);
    },
    () => (map === null ? '' : `${map.getZoom() < map.getMaxZoom() ? 'in' : ''} ${map.getZoom() > map.getMinZoom() ? 'out' : ''}`),
  );
}

/**
 * In place of Leaflet's own buttons, which can only stand on the map. Put them after the
 * <ChartMap>: in its frame they take the upper right corner, and with `below` they are part
 * of a row under a map that is too small for them.
 */
export function ZoomButtons({ map, below = false }: { map: LeafletMap | null; below?: boolean }) {
  const room = useZoomRoom(map);
  // Not `disabled` at the end of the way: that would take the focus from the button just pressed.
  const button = (way: 'in' | 'out', go: () => void) => {
    const open = room.includes(way);
    return (
      <button type="button" className="zoom-button" aria-label={`Zoom ${way}`} aria-disabled={!open} onClick={open ? go : undefined}>
        <Icon name={way === 'in' ? 'plus' : 'minus'} />
      </button>
    );
  };
  return (
    <div className={below ? 'zoom-buttons' : 'zoom-buttons is-on-map'} role="group" aria-label="Zoom of the map">
      {button('in', () => map?.zoomIn())}
      {button('out', () => map?.zoomOut())}
    </div>
  );
}
