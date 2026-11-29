import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import L from 'leaflet';
import { MapViewer } from './MapViewer';
import type { SavedPlace, LocationData } from '../types/location';
import type { TileLayerConfig } from '../constants';

vi.mock('leaflet', () => {
  const layer = {
    addTo: vi.fn(() => layer),
    addLayer: vi.fn(),
    clearLayers: vi.fn(),
    setOpacity: vi.fn(() => layer),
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

const movingLocation: LocationData = { ...currentLocation, heading: 90 };

const tileConfig: TileLayerConfig = {
  url: 'https://example.test/{z}/{x}/{y}.png',
  attribution: 'test',
  minZoom: 0,
  maxZoom: 19,
  isVWorld: false,
};

describe('MapViewer 빠른 메뉴', () => {
  beforeEach(() => vi.clearAllMocks());

  it('버튼을 누르면 메뉴가 펼쳐지고, 내 장소 버튼이 전체화면을 연다', () => {
    const onOpenFavorites = vi.fn();
    render(
      <MapViewer
        currentLocation={currentLocation}
        savedPlaces={[place]}
        selectedPlace={null}
        tileConfig={tileConfig}
        onOpenFavorites={onOpenFavorites}
      />
    );

    const fab = screen.getByRole('button', { name: '지도 메뉴 열기' });
    expect(fab.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(fab);
    expect(fab.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('menuitem', { name: /내 장소/ }));

    expect(onOpenFavorites).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('진행 방향을 표시하고 헤딩업 시 지도를 확대 회전해 빈 공간을 없앤다', () => {
    render(
      <MapViewer
        currentLocation={movingLocation}
        savedPlaces={[]}
        selectedPlace={null}
        tileConfig={tileConfig}
      />
    );

    expect(screen.getByText(/진행 방향 90°/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: '지도 메뉴 열기' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '방향고정' }));

    const container = screen.getByTestId('map-container');
    expect(container.style.transform).toContain('rotate(-90deg)');
    expect(container.style.transform).toContain('scale(1.45)');
  });

  it('레이어가 지도 → 위성 → 겹침 → 지도 순으로 전환된다', () => {
    render(
      <MapViewer
        currentLocation={currentLocation}
        savedPlaces={[]}
        selectedPlace={null}
        tileConfig={tileConfig}
      />
    );

    const pickLayer = (label: string) => {
      fireEvent.click(screen.getByRole('button', { name: '지도 메뉴 열기' }));
      fireEvent.click(screen.getByRole('menuitem', { name: label }));
    };

    pickLayer('위성');
    pickLayer('겹침');

    expect(
      vi.mocked(L.tileLayer).mock.calls.some(([url]) => String(url).includes('voyager_only_labels'))
    ).toBe(true);

    pickLayer('지도');

    fireEvent.click(screen.getByRole('button', { name: '지도 메뉴 열기' }));
    expect(screen.getByRole('menuitem', { name: '위성' })).toBeDefined();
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
