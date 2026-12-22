/**
 * Names on the maps of single ports, placed by hand. Each position is where the text stands,
 * not the place itself: checked against the coast in public/maps/, so that a name covers no
 * ships. A port that is not here shows only its own name, placed by <PortName>.
 */
import type { LatLngBoundsLiteral } from 'leaflet';
import { SMALL_MAP } from './mapView';

export interface PlaceName {
  /** One entry per line. */
  text: string | readonly string[];
  lat: number;
  lon: number;
  /** Whether the text starts at the position, ends there, or has its middle there. */
  anchor?: 'start' | 'middle' | 'end';
  /** `port`: the main places. `water` leans, and so does `anchorage`, in the colour of waiting ships. */
  kind?: 'port' | 'place' | 'water' | 'anchorage';
  /** The name of a place on land that stands on the water: its halo takes that colour. */
  onWater?: boolean;
  /** Shown only on a map at least this wide, or narrower than this, in px. */
  from?: number;
  below?: number;
}

export interface PortPlaces {
  /** The area to show, in place of the one worked out from the ships. */
  bounds: LatLngBoundsLiteral;
  names: readonly PlaceName[];
}

const HOUSTON: PortPlaces = {
  bounds: [
    [28.9327, -95.4691],
    [29.8621, -94.2209],
  ],
  names: [
    { text: 'Houston', lat: 29.7767, lon: -95.3566, kind: 'port', from: SMALL_MAP },
    { text: 'Houston', lat: 29.66, lon: -95.28, kind: 'port', below: SMALL_MAP },
    { text: 'Baytown', lat: 29.7426, lon: -94.8815, from: 820 },
    { text: 'La Porte', lat: 29.66, lon: -95.038, anchor: 'end', from: SMALL_MAP },
    { text: 'Texas City', lat: 29.379, lon: -94.927, anchor: 'end', from: SMALL_MAP },
    { text: 'Galveston', lat: 29.232, lon: -94.761, anchor: 'end', kind: 'port', onWater: true, from: SMALL_MAP },
    { text: 'Galveston', lat: 29.142, lon: -94.96, anchor: 'start', kind: 'port', onWater: true, below: SMALL_MAP },
    { text: 'Freeport', lat: 28.964, lon: -95.386, from: SMALL_MAP },
    { text: 'Galveston Bay', lat: 29.568, lon: -94.872, kind: 'water', from: SMALL_MAP },
    { text: 'Trinity Bay', lat: 29.697, lon: -94.776, kind: 'water', from: SMALL_MAP },
    { text: 'East Bay', lat: 29.51, lon: -94.663, kind: 'water', from: 700 },
    { text: 'West Bay', lat: 29.16, lon: -95.0793, kind: 'water', from: 700 },
    { text: ['Galveston', 'Entrance', 'anchorages'], lat: 29.232, lon: -94.421, anchor: 'start', kind: 'anchorage', from: SMALL_MAP },
  ],
};

export const PLACES: Readonly<Record<string, PortPlaces | undefined>> = { houston: HOUSTON };
