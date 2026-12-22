/** The ports of the national map: marks that open, their names, and the land under the first view. */
import L, { type Marker as LeafletMarker } from 'leaflet';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Marker, Pane, Polygon, Polyline, useMap, useMapEvents } from 'react-leaflet';
import { formatCount } from '../../lib/display';
import { useChart, useUsLand } from './chart';
import { NamePane } from './ChartParts';
import { isOnLand } from './land';
import { useMapView } from './mapView';
import { firstViewNames, placeLabels, textWidth, type Box, type PlacedLabel } from './portLabels';
import { NARROW_MAP, pickPort, portIcon, portMark, ringIcon, ringRadius, type PlacedMark, type PortMark } from './portMarkers';
import { markName, portMeta, shortName, type LocatedPort } from './portWords';

/** The US alone, without water or neighbours. Under the land of all of America, which has the same coast. */
export function UsLand() {
  const { data } = useUsLand();
  const [renderer] = useState(() => L.svg({ pane: 'us-land', padding: 0.5 }));
  if (!data) return null;
  return (
    <Pane name="us-land" style={{ zIndex: 315, pointerEvents: 'none' }}>
      <Polygon positions={data.land} className="chart-land" renderer={renderer} stroke={false} interactive={false} smoothFactor={0.5} attribution={data.credit} />
      <Polyline positions={data.coast} className="chart-coast" renderer={renderer} interactive={false} smoothFactor={0.5} />
    </Pane>
  );
}

function labelIcon(port: LocatedPort, { anchor, dx, dy }: PlacedLabel, width: number, onWater: boolean): L.DivIcon {
  const label = document.createElement('span');
  label.className = `port-name${onWater ? ' is-on-water' : ''}`;
  const shift = anchor === 'start' ? '0%' : anchor === 'end' ? '-100%' : '-50%';
  label.style.transform = `translate(calc(${shift} + ${dx.toFixed(1)}px), ${dy.toFixed(1)}px)`;
  label.append(shortName(port, width));
  const figure = formatCount(port.waiting);
  if (figure !== null) {
    const count = document.createElement('i');
    count.textContent = figure;
    label.append(' ', count);
  }
  return L.divIcon({ className: 'map-marker map-name-anchor', html: label, iconSize: [0, 0] });
}

interface PortNamesProps {
  ports: readonly LocatedPort[];
  /** The first view names only the longest queues. After a zoom every port with room gets a name. */
  first: boolean;
  /** Parts of the map with a note on them, where no name may stand. */
  taken: readonly Box[];
}

function PortNames({ ports, first, taken }: PortNamesProps) {
  const map = useMap();
  const view = useMapView(map);
  const all = useChart(undefined, { enabled: false }).data?.land;
  const own = useUsLand({ enabled: false }).data?.land;
  const land = first ? own : all;
  const names = useMemo(() => {
    const { x: width, y: height } = map.getSize();
    const size = width < NARROW_MAP ? 12 : 13;
    const marks = ports.map((port) => {
      const meta = portMeta(port);
      const { reach, radius } = portMark(meta, port.waiting, width);
      const { x, y } = map.latLngToContainerPoint([port.lat, port.lon]);
      const figure = formatCount(port.waiting);
      const text = textWidth(shortName(port, width), size) + (figure ? 5 + textWidth(figure, size) : 0);
      return { slug: port.slug, x, y, reach, radius, raised: meta.rank > 0, width: text };
    });
    const at = new Map(marks.map((mark) => [mark.slug, mark]));
    const bySlug = new Map(ports.map((port) => [port.slug, port]));
    return placeLabels(marks, { width, height, limit: first ? firstViewNames(width) : undefined, taken }).flatMap((place) => {
      const port = bySlug.get(place.slug);
      const mark = at.get(place.slug);
      if (!port || !mark) return [];
      const middle = mark.x + place.dx + (place.anchor === 'start' ? mark.width / 2 : place.anchor === 'end' ? -mark.width / 2 : 0);
      const { lat, lng } = map.containerPointToLatLng([middle, mark.y + place.dy + 8]);
      const onWater = land !== undefined && !isOnLand([lat, lng], land);
      return [{ port, icon: labelIcon(port, place, width, onWater) }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `view` names what the map shows now
  }, [map, view, ports, first, taken, land]);
  return (
    <NamePane>
      {names.map(({ port, icon }) => (
        <Marker key={port.slug} position={[port.lat, port.lon]} icon={icon} pane="names" interactive={false} keyboard={false} />
      ))}
    </NamePane>
  );
}

/** How far from a mark a press still counts, in px: half of a target of 24, or of 44 for fingers. */
const REACH = { fine: 12, finger: 22 } as const;

interface PortMarksProps extends PortNamesProps {
  open: LocatedPort | null;
  /** `by` says whether the reader needs the focus in the card. `null`: nothing was there. */
  onPick: (port: LocatedPort | null, by: 'keyboard' | 'pointer') => void;
  /** The mark of each port by slug, to give the focus back to. */
  marks: RefObject<Map<string, LeafletMarker>>;
}

/** Marks in the order of `ports`, which is also the order of the keyboard. Longest queue first. */
export function PortMarks({ ports, first, taken, open, onPick, marks }: PortMarksProps) {
  const map = useMap();
  useMapView(map);
  const { x: width } = map.getSize();
  const drawn = useMemo(
    () =>
      ports.map((port) => {
        const meta = portMeta(port);
        return { port, mark: portMark(meta, port.waiting, width), icon: portIcon(meta, port.waiting, width) };
      }),
    [ports, width],
  );
  const ring = drawn.find(({ port }) => port.slug === open?.slug);

  const press = (event: MouseEvent, on: LocatedPort | null) => {
    // Without a pointer there is no place to look at: a screen reader, or a script.
    if (event.detail === 0) return on ? onPick(on, 'keyboard') : undefined;
    const { x, y } = map.mouseEventToContainerPoint(event);
    const placed = drawn.map(({ port, mark }): PlacedMark => ({ slug: port.slug, ...pick(map.latLngToContainerPoint([port.lat, port.lon])), mark }));
    const coarse = width < NARROW_MAP || window.matchMedia('(pointer: coarse)').matches;
    const slug = pickPort(placed, x, y, REACH[coarse ? 'finger' : 'fine']);
    onPick(ports.find((port) => port.slug === slug) ?? on, 'pointer');
  };
  useMapEvents({ click: ({ originalEvent }) => press(originalEvent, null) });

  return (
    <>
      <PortNames ports={ports} first={first} taken={taken} />
      {drawn.map(({ port, mark, icon }) => (
        <PortMarker
          key={port.slug}
          port={port}
          mark={mark}
          icon={icon}
          isOpen={port.slug === open?.slug}
          marks={marks}
          onPress={(event) => press(event, port)}
          onKey={() => onPick(port, 'keyboard')}
        />
      ))}
      {ring ? <Ring port={ring.port} radius={ringRadius(ring.mark, width)} /> : null}
    </>
  );
}

const pick = ({ x, y }: L.Point) => ({ x, y });

interface PortMarkerProps {
  port: LocatedPort;
  mark: PortMark;
  icon: L.DivIcon;
  isOpen: boolean;
  marks: PortMarksProps['marks'];
  onPress: (event: MouseEvent) => void;
  onKey: () => void;
}

function PortMarker({ port, mark, icon, isOpen, marks, onPress, onKey }: PortMarkerProps) {
  const marker = useRef<LeafletMarker>(null);
  const { slug } = port;
  const name = markName(port);

  useEffect(() => {
    const all = marks.current;
    if (marker.current) all.set(slug, marker.current);
    return () => void all.delete(slug);
  }, [marks, slug]);

  // Leaflet sets a title only once, and knows nothing of what is open. Not a layout effect:
  // react-leaflet draws the mark, and a new icon, in effects of its own, which run before this one.
  useEffect(() => {
    const element = marker.current?.getElement();
    element?.setAttribute('title', name);
    element?.setAttribute('aria-expanded', String(isOpen));
  }, [name, isOpen, icon]);

  return (
    <Marker
      ref={marker}
      position={[port.lat, port.lon]}
      icon={icon}
      title={name}
      // Smaller marks lie on top, so that none is hidden.
      zIndexOffset={Math.round(20_000 - 400 * mark.radius)}
      autoPanOnFocus={false}
      eventHandlers={{
        click: ({ originalEvent }) => onPress(originalEvent),
        keydown: ({ originalEvent }) => {
          if (originalEvent.key !== 'Enter' && originalEvent.key !== ' ') return;
          originalEvent.preventDefault();
          onKey();
        },
      }}
    />
  );
}

function Ring({ port, radius }: { port: LocatedPort; radius: number }) {
  const icon = useMemo(() => ringIcon(radius), [radius]);
  return <Marker position={[port.lat, port.lon]} icon={icon} zIndexOffset={30_000} interactive={false} keyboard={false} />;
}
