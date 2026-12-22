import { act, fireEvent, render, screen } from '@testing-library/react';
import L from 'leaflet';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ZoomButtons } from './ZoomButtons';

describe('ZoomButtons', () => {
  let map: L.Map;
  beforeEach(() => {
    map = L.map(document.createElement('div'), { center: [29, -95], zoom: 5, minZoom: 4, maxZoom: 6, zoomAnimation: false });
  });
  afterEach(() => void map.remove());
  const button = (name: string) => screen.getByRole('button', { name });

  it('moves the map in and out, and says where the way ends', () => {
    render(<ZoomButtons map={map} />);
    expect(button('Zoom in')).toHaveAttribute('aria-disabled', 'false');
    expect(button('Zoom out')).toHaveAttribute('aria-disabled', 'false');
    fireEvent.click(button('Zoom in'));
    expect(map.getZoom()).toBe(6);
    expect(button('Zoom in')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(button('Zoom in'));
    expect(map.getZoom()).toBe(6);
    fireEvent.click(button('Zoom out'));
    fireEvent.click(button('Zoom out'));
    expect(map.getZoom()).toBe(4);
    expect(button('Zoom out')).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the focus at the end of the way', () => {
    render(<ZoomButtons map={map} />);
    button('Zoom in').focus();
    fireEvent.click(button('Zoom in'));
    expect(button('Zoom in')).toHaveFocus();
    expect(button('Zoom in')).toBeEnabled();
  });

  it('follows a zoom that did not come from it', () => {
    render(<ZoomButtons map={map} />);
    act(() => void map.setZoom(4));
    expect(button('Zoom out')).toHaveAttribute('aria-disabled', 'true');
  });

  it('is there before the map, without anything to do', () => {
    render(<ZoomButtons map={null} below />);
    expect(button('Zoom in')).toHaveAttribute('aria-disabled', 'true');
    expect(button('Zoom out')).toHaveAttribute('aria-disabled', 'true');
  });
});
