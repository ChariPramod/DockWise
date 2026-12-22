import L from 'leaflet';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { useMap, useMapEvents } from 'react-leaflet';
import { cx } from '../../lib/misc';
import { Icon } from '../Icon';
import type { Point } from './chart';

/** Room the card keeps to the edge of the map, and its pointer to a corner of the card. */
const EDGE = 8;
const CORNER = 16;
/** From the ring of the mark to the card, which has room for the pointer. */
const GAP = 12;

interface CardProps {
  title: ReactNode;
  onClose: () => void;
  children?: ReactNode;
}

/**
 * Escape and a press elsewhere close a card. Presses on the map belong to its marks: they
 * may open another one.
 */
function useDismiss(card: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onClick = ({ target }: MouseEvent) => {
      if (!(target instanceof Element) || !target.isConnected) return;
      if (!card.current?.contains(target) && !target.closest('.leaflet-container')) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [card, onClose]);
}

function CardBody({ id, title, onClose, children }: CardProps & { id: string }) {
  return (
    <>
      <div className="map-card-head">
        <p className="map-card-title" id={id}>
          {title}
        </p>
        <button type="button" className="icon-button map-card-close" onClick={onClose}>
          <Icon name="close" />
          <span className="visually-hidden">Close</span>
        </button>
      </div>
      {children}
    </>
  );
}

/**
 * What a mark on a map says when it is open. Inside a <ChartMap>: it stands beside the mark,
 * at the side where there is room, with a pointer to it. It closes when the map moves.
 */
export function MapCard({ at, ring, title, onClose, children }: CardProps & { at: Point; /** Radius of the ring around the mark. */ ring: number }) {
  const map = useMap();
  const id = useId();
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, onClose);
  useMapEvents({ movestart: onClose });
  const [lat, lon] = at;

  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    L.DomEvent.disableClickPropagation(element);
    L.DomEvent.disableScrollPropagation(element);
    const place = () => {
      const mark = map.latLngToContainerPoint([lat, lon]);
      const size = map.getSize();
      const { offsetWidth: width, offsetHeight: height } = element;
      const away = ring + GAP;
      const right = mark.x + away + width <= size.x - EDGE;
      const x = right ? mark.x + away : mark.x - away - width;
      const y = Math.max(EDGE, Math.min(mark.y - height / 2, size.y - height - EDGE));
      element.dataset.side = right ? 'right' : 'left';
      element.style.left = `${Math.max(EDGE, x)}px`;
      element.style.top = `${y}px`;
      element.style.setProperty('--pointer-at', `${Math.max(CORNER, Math.min(mark.y - y, height - CORNER))}px`);
    };
    place();
    map.on('resize', place);
    return () => void map.off('resize', place);
  }, [map, lat, lon, ring, title, children]);

  const close = () => {
    onClose();
    map.getContainer().focus({ preventScroll: true });
  };
  return (
    <div ref={card} className="map-card" role="dialog" aria-labelledby={id}>
      <CardBody id={id} title={title} onClose={close}>
        {children}
      </CardBody>
    </div>
  );
}

/** The same card in the page, under a map that is too narrow to hold it. */
export function DockedCard({ title, onClose, className, children }: CardProps & { className?: string }) {
  const id = useId();
  const card = useRef<HTMLDivElement>(null);
  useDismiss(card, onClose);
  useEffect(() => {
    // jsdom has no scrollIntoView
    card.current?.scrollIntoView?.({ block: 'nearest' });
  }, [title]);
  return (
    <div ref={card} className={cx('map-card', 'map-card-docked', className)} role="dialog" aria-labelledby={id}>
      <CardBody id={id} title={title} onClose={onClose}>
        {children}
      </CardBody>
    </div>
  );
}
