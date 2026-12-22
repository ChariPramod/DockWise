import L, { type LatLngBoundsLiteral, type Map as LeafletMap, type Marker as LeafletMarker } from 'leaflet';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMap } from 'react-leaflet';
import { Link } from 'react-router';
import type { PortSummary } from '../../api/types';
import { compareNullable, formatPercentChange, isMissing, MISSING_REASON } from '../../lib/display';
import { Icon } from '../Icon';
import { Num } from '../Num';
import { StatusBadge } from '../StatusBadge';
import { boundsOf, ChartMap, tileSource, wantsLessMotion } from './BaseMap';
import { useUsLand, type Point } from './chart';
import { DockedCard, MapCard } from './MapCard';
import { OffMapNote, SizeScale, StatusCounts } from './MapNotes';
import { useMapView, useMapWidth } from './mapView';
import type { Box } from './portLabels';
import { NARROW_MAP, portMark, ringRadius } from './portMarkers';
import { PortMarks, UsLand } from './PortMarks';
import { hasLocation, missingNormal, portMeta, type LocatedPort } from './portWords';
import { ZoomButtons } from './ZoomButtons';

/**
 * The lower 48 states, from 24.5 to 49.4 north and 124.8 to 66.9 west, and further south: that
 * is open water, for the notes. As high for its width as the map is at 1278px.
 */
const FIRST_VIEW = [
  [22, -124.8],
  [49.4, -66.9],
] satisfies LatLngBoundsLiteral;
/** Room around the ports of a region. */
const PADDING = { wide: 40, narrow: 24 } as const;
/** A narrower map has no room for a card beside the mark, so the card stands under the map. */
const DOCK_BELOW = 640;

function onFirstView({ lat, lon }: LocatedPort): boolean {
  const [[south, west], [north, east]] = FIRST_VIEW as [Point, Point];
  return lat > south && lat < north && lon > west && lon < east;
}

function MapHandle({ onMap }: { onMap: (map: LeafletMap | null) => void }) {
  const map = useMap();
  useEffect(() => {
    onMap(map);
    return () => onMap(null);
  }, [map, onMap]);
  return null;
}

/** On a touch screen a map that nobody has zoomed lets the page scroll. Two fingers zoom it. */
function ScrollPast({ still }: { still: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (still && window.matchMedia('(pointer: coarse)').matches) map.dragging.disable();
    else map.dragging.enable();
  }, [map, still]);
  return null;
}

/** With "All" picked, ports off the first view are noted beside it, and get marks once they are in sight. */
function useSight(ports: readonly LocatedPort[], map: LeafletMap | null, region: string | null) {
  const [near, far] = useMemo(() => [ports.filter(onFirstView), ports.filter((port) => !onFirstView(port))], [ports]);
  const seen = region !== null || far.length === 0 ? '' : far.filter(({ lat, lon }) => map?.getBounds().contains([lat, lon])).map((p) => p.slug).join();
  return useMemo(() => {
    if (region !== null) return { shown: ports, noted: [] };
    const inSight = new Set(seen.split(','));
    return { shown: ports.filter((port) => onFirstView(port) || inSight.has(port.slug)), noted: near.length > 0 ? far.filter((port) => !inSight.has(port.slug)) : [] };
  }, [ports, near, far, region, seen]);
}

function ViewWatcher({ onView }: { onView: (view: string) => void }) {
  const view = useMapView(useMap());
  useEffect(() => onView(view), [view, onView]);
  return null;
}

/** The figures of an open port. In the page, under a small map, its link is a button. */
function PortFacts({ port, docked }: { port: LocatedPort; docked: boolean }) {
  const noNormal = isMissing(port.vs_normal_pct);
  return (
    <>
      <StatusBadge status={port.status} monitored={port.monitored} />
      <p className="port-card-count">
        <span>Ships waiting</span>
        <Num waiting value={port.waiting} missing={MISSING_REASON.waiting} />
      </p>
      <dl className="map-card-facts">
        <div>
          <dt>At berth</dt>
          <dd>
            <Num value={port.at_berth} missing={MISSING_REASON.waiting} />
          </dd>
        </div>
        <div>
          <dt>Against normal</dt>
          <dd>
            <Num value={port.vs_normal_pct} format={formatPercentChange} />
          </dd>
        </div>
      </dl>
      {noNormal ? <p className="map-card-note">{missingNormal(port)}</p> : null}
      <p className="port-card-link">
        <Link className={docked ? 'button button-outline button-lg' : 'arrow-link'} to={`/ports/${port.slug}`}>
          See this port
          {docked ? null : <Icon name="arrow-right" />}
        </Link>
      </p>
    </>
  );
}

/** Room for the size scale in a corner of the map, and for the ports off the map, in px. */
const SCALE_ROOM = { width: 104, height: 100 };
const NOTE_ROOM = { width: 150, height: 96 };
const ZOOM_ROOM = { width: 48, height: 80 };

type Corner = 'right' | 'left' | 'top';

/**
 * Where the size scale stands: lower right, unless a port of the region lies there. Worked out
 * for the view that fits the region, so that it stays where it is when the reader moves the map.
 */
function scaleCorner(map: LeafletMap, bounds: LatLngBoundsLiteral, ports: readonly LocatedPort[], room: number): Corner {
  const { x: width, y: height } = map.getSize();
  const zoom = Math.min(map.getBoundsZoom(bounds, false, L.point(2 * room, 2 * room)), map.getMaxZoom());
  const [a, b] = bounds.map((corner) => map.project(corner, zoom)) as [L.Point, L.Point];
  const origin = a.add(b).divideBy(2).subtract([width / 2, height / 2]);
  const at = ports.map(({ lat, lon }) => map.project([lat, lon], zoom).subtract(origin));
  const right = ({ x }: L.Point) => x > width - SCALE_ROOM.width;
  const low = ({ y }: L.Point) => y > height - SCALE_ROOM.height;
  if (!at.some((p) => right(p) && low(p))) return 'right';
  return at.some((p) => p.x < SCALE_ROOM.width && low(p)) ? 'top' : 'left';
}

/** The parts of the map that have a note on them, where no name of a port may stand. */
function noteBoxes(map: LeafletMap, corner: Corner, noted: boolean): Box[] {
  const { x: width, y: height } = map.getSize();
  const { width: across, height: down } = SCALE_ROOM;
  const left = corner === 'left' ? 0 : width - across;
  const top = corner === 'top' ? 0 : height - down;
  const boxes = [
    { left, right: left + across, top, bottom: top + down },
    { left: width - ZOOM_ROOM.width, right: width, top: 0, bottom: ZOOM_ROOM.height },
  ];
  return noted ? [...boxes, { left: 0, right: NOTE_ROOM.width, top: height - NOTE_ROOM.height, bottom: height }] : boxes;
}

/** What Tab can reach in the open card. */
const stops = (block: HTMLElement | null) => Array.from(block?.querySelectorAll<HTMLElement>('.map-card a[href], .map-card button') ?? []);

interface PortMapProps {
  /** The ports to show: all of them, or those of one region. */
  ports: PortSummary[];
  /** The region that `ports` are, or null for the first view of the whole country. */
  region?: string | null;
  /** Change it to bring the view back after the reader has moved the map. */
  refit?: number;
  /** id of the element that holds the same figures as a table, for the way past the map. */
  tableId?: string;
}

/**
 * The national map: one mark per port, by status and by ships waiting. The first view shows
 * the US alone. Closer than that, by a region or by hand, it gets water and its neighbours.
 */
export function PortMap({ ports, region = null, refit = 0, tableId }: PortMapProps) {
  const [map, setMap] = useState<LeafletMap | null>(null);
  const [moved, setMoved] = useState(false);
  const [, setView] = useState('');
  const [opened, setOpened] = useState<{ slug: string; region: string | null } | null>(null);
  const block = useRef<HTMLDivElement>(null);
  const marks = useRef(new Map<string, LeafletMarker>());
  /** Where the focus goes once the card has opened or closed. */
  const focusNext = useRef<{ card: true } | { mark: string } | null>(null);
  const width = useMapWidth(map) ?? 0;
  const narrow = width < NARROW_MAP;

  const located = useMemo(() => ports.filter(hasLocation).sort((a, b) => compareNullable(a.waiting, b.waiting, -1) || a.port.localeCompare(b.port)), [ports]);
  const room = region === null ? 0 : narrow ? PADDING.narrow : PADDING.wide;
  const { shown, noted } = useSight(located, map, region);
  // Another region closes the card for good, also when the reader comes back.
  if (opened && opened.region !== region) setOpened(null);
  const open = opened && opened.region === region ? (shown.find((port) => port.slug === opened.slug) ?? null) : null;
  const slug = open?.slug ?? null;

  // Without the outline of the US, the land of the whole continent is better than none.
  const outline = useUsLand({ enabled: tileSource() === null });
  const alone = region === null && !moved && !outline.isError && tileSource() === null;

  const bounds = useMemo(
    () => (region === null ? null : boundsOf(located.map(({ lat, lon }): Point => [lat, lon]))) ?? FIRST_VIEW,
    [region, located],
  );

  const close = useCallback(() => {
    const held = document.activeElement;
    // The focus goes back to the mark only from the card or a mark, not from where the reader has gone.
    if (slug && held?.closest('.map-card, .port-mark') && block.current?.contains(held)) focusNext.current = { mark: slug };
    setOpened(null);
  }, [slug]);

  const pick = useCallback(
    (port: LocatedPort | null, by: 'keyboard' | 'pointer') => {
      if (port && port.slug !== slug) {
        if (by === 'keyboard') focusNext.current = { card: true };
        setOpened({ slug: port.slug, region });
      } else if (slug) close();
    },
    [slug, region, close],
  );

  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (!next) return;
    if ('card' in next) stops(block.current)[0]?.focus();
    else marks.current.get(next.mark)?.getElement()?.focus({ preventScroll: true });
  }, [slug]);

  // Tab leads from the open mark into its card, and from there to the next mark.
  useEffect(() => {
    if (!slug) return;
    const go = (event: KeyboardEvent, to: HTMLElement | undefined) => {
      if (!to) return;
      event.preventDefault();
      to.focus();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const at = document.activeElement;
      const inCard = stops(block.current);
      const mark = marks.current.get(slug)?.getElement();
      if (at === mark) {
        if (event.shiftKey) setOpened(null);
        else go(event, inCard[0]);
      } else if (at && at === inCard[0] && event.shiftKey) {
        go(event, mark);
      } else if (at && at === inCard.at(-1) && !event.shiftKey) {
        const next = shown[shown.findIndex((port) => port.slug === slug) + 1];
        go(event, next && marks.current.get(next.slug)?.getElement());
        if (next) setOpened(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [slug, shown]);

  // A mark that is out of sight after the reader has moved the map comes back with the focus.
  useEffect(() => {
    const box = map?.getContainer();
    if (!map || !box) return;
    const onFocus = ({ target }: FocusEvent) => {
      const port = shown.find(({ slug: s }) => marks.current.get(s)?.getElement() === target);
      if (port && !map.getBounds().contains([port.lat, port.lon])) map.panInside([port.lat, port.lon], { padding: [40, 40] });
    };
    box.addEventListener('focusin', onFocus);
    return () => box.removeEventListener('focusin', onFocus);
  }, [map, shown]);

  // The same region picked again: back to its first view.
  useEffect(() => {
    if (refit > 0) map?.fitBounds(bounds, { padding: [room, room], animate: wantsLessMotion() ? false : undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it is asked for
  }, [refit]);

  const corner = map && region !== null ? scaleCorner(map, bounds, located, room) : 'right';
  const hasNote = noted.length > 0;
  const taken = useMemo(
    () => (map === null || width === 0 || narrow ? [] : noteBoxes(map, corner, hasNote)),
    [map, width, narrow, corner, hasNote],
  );

  const docked = width < DOCK_BELOW;
  const card = useMemo(
    () => open && { title: <Link to={`/ports/${open.slug}`}>{open.port}</Link>, children: <PortFacts port={open} docked={docked} /> },
    [open, docked],
  );
  const notes: ReactNode =
    map === null ? null : (
      <div className="port-map-notes" data-scale={corner}>
        <OffMapNote ports={noted} />
        <SizeScale width={width} />
      </div>
    );

  return (
    <div className="port-map" ref={block}>
      {tableId ? (
        <a className="skip-map" href={`#${tableId}`}>
          Skip map: same figures in the table
        </a>
      ) : null}
      <div className="port-map-frame" data-alone={alone || undefined} data-region={region ?? undefined}>
        <div className="port-map-area" role="region" aria-label="Map of the monitored ports. Shape and colour show the status, size shows the ships waiting">
          <ChartMap bounds={bounds} maxZoom={8} padding={room} land={!alone} onMoved={setMoved}>
            <MapHandle onMap={setMap} />
            <ViewWatcher onView={setView} />
            <ScrollPast still={!moved} />
            {tileSource() ? null : <UsLand />}
            <PortMarks key={region ?? ''} ports={shown} first={region === null && !moved} taken={taken} open={open} onPick={pick} marks={marks} />
            {card && open && !docked ? (
              <MapCard {...card} at={[open.lat, open.lon]} ring={ringRadius(portMark(portMeta(open), open.waiting, width), width)} onClose={close} />
            ) : null}
          </ChartMap>
        </div>
        {/* Two fingers, a double tap and the regions zoom a map that is too small for them. */}
        {map === null || narrow ? null : <ZoomButtons map={map} />}
        {narrow ? null : notes}
      </div>
      <StatusCounts ports={ports} small={narrow} />
      {narrow ? notes : null}
      {card && docked ? <DockedCard {...card} onClose={close} /> : null}
    </div>
  );
}
