import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MapViewer } from './MapViewer';
import type { SavedPlace, LocationData } from '../types/location';
import type { TileLayerConfig } from '../constants';

vi.mock('leaflet', () => {
  const layer = {
    addTo: vi.fn(() => layer),
    addLayer: vi.fn(),
    clearLayers: vi.fn(),
    remove: vi.fn(),
    bindPopup: vi.fn(() => layer),
    getBounds: vi.fn(() => ({})),
    on: vi.fn(),
  };
  const map = {
    setMinZoom: vi.fn(),
    removeLayer: vi.fn(),
    addLayer: vi.fn(),
    remove: vi.fn(),
    flyTo: vi.fn(),
    fitBounds: vi.fn(),
    invalidateSize: vi.fn(),
  };
  return {
    default: {
      map: vi.fn(() => map),
      tileLayer: vi.fn(() => layer),
      layerGroup: vi.fn(() => layer),
      marker: vi.fn(() => layer),
      circle: vi.fn(() => layer),
      polyline: vi.fn(() => layer),
      divIcon: vi.fn(() => ({})),
      control: { zoom: vi.fn(() => ({ addTo: vi.fn() })) },
    },
  };
});

const place: SavedPlace = {
  id: 'place-1',
  customName: '우리집 주차장',
  originalAddress: '인천광역시 서구 검단동 검단로744번1길',
  latitude: 37.6,
  longitude: 126.7,
  accuracy: 4.2,
  altitude: null,
  timestamp: Date.now(),
};

const currentLocation: LocationData = {
  latitude: 37.6,
  longitude: 126.7,
  accuracy: 4.2,
  altitude: null,
  heading: null,
  speed: null,
  timestamp: Date.now(),
};

const tileConfig: TileLayerConfig = {
  url: 'https://example.test/{z}/{x}/{y}.png',
  attribution: 'test',
  minZoom: 0,
  maxZoom: 19,
  isVWorld: false,
};

describe('MapViewer 빠른 메뉴', () => {
  beforeEach(() => vi.clearAllMocks());

  it('버튼을 누르면 저장 장소가 펼쳐지고, 장소를 누르면 네비 모달로 연결된다', () => {
    const onNavigatePlace = vi.fn();
    render(
      <MapViewer
        currentLocation={currentLocation}
        savedPlaces={[place]}
        selectedPlace={null}
        tileConfig={tileConfig}
        onNavigatePlace={onNavigatePlace}
      />
    );

    const fab = screen.getByRole('button', { name: '지도 메뉴 열기' });
    expect(fab.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('우리집 주차장')).toBeNull();

    fireEvent.click(fab);
    expect(fab.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('menuitem', { name: '우리집 주차장' }));

    expect(onNavigatePlace).toHaveBeenCalledWith(place);
    expect(screen.queryByText('우리집 주차장')).toBeNull();
  });

  it('ESC를 누르면 메뉴가 닫힌다', () => {
    render(
      <MapViewer
        currentLocation={currentLocation}
        savedPlaces={[place]}
        selectedPlace={null}
        tileConfig={tileConfig}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '지도 메뉴 열기' }));
    expect(screen.getByRole('menu', { name: '지도 도구 및 내 장소' })).toBeDefined();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
