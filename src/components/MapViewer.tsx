import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import type { LocationData, SavedPlace } from '../types/location';
import { type TileLayerConfig } from '../constants';
import { X, Map, Satellite, Maximize2, Minimize2, Crosshair, Compass, Menu, Star } from 'lucide-react';

/** 회전해도 사각형을 덮는 최소 배율 — 가로세로 비율이 클수록 커진다 (최대 3배) */
export function coverScale(width: number, height: number): number {
  if (!width || !height) return 1;
  return Math.min(3, Math.max(1, (Math.hypot(width, height) / Math.min(width, height)) * 1.02));
}

interface MapViewerProps {
  currentLocation: LocationData | null;
  savedPlaces: SavedPlace[];
  selectedPlace: SavedPlace | null;
  tileConfig: TileLayerConfig;
  routeCoordinates?: [number, number][];
  stopOrders?: Record<string, number>;
  isLiveTracking?: boolean;
  onToggleLiveTracking?: () => void;
  onSelectPlace?: (place: SavedPlace) => void;
  onMapClick?: (latitude: number, longitude: number) => void;
  onOpenFavorites?: () => void;
  onClearRoute?: () => void;
}

export const MapViewer: React.FC<MapViewerProps> = ({
  currentLocation,
  savedPlaces,
  selectedPlace,
  tileConfig,
  routeCoordinates,
  stopOrders = {},
  isLiveTracking = false,
  onToggleLiveTracking,
  onSelectPlace,
  onMapClick,
  onOpenFavorites,
  onClearRoute,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapWrapperRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const currentMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const placesLayerRef = useRef<L.LayerGroup | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const [isSatellite, setIsSatellite] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isHeadingUp, setIsHeadingUp] = useState<boolean>(false);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const closeMenu = useCallback(() => {
    setIsMenuOpen(false);
    menuButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMenuOpen, closeMenu]);

  // 전체화면 토글 함수
  const toggleFullscreen = useCallback(() => {
    if (!mapWrapperRef.current) return;

    if (!isFullscreen) {
      if (mapWrapperRef.current.requestFullscreen) {
        mapWrapperRef.current.requestFullscreen();
      } else if ((mapWrapperRef.current as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen) {
        (mapWrapperRef.current as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if ((document as unknown as { webkitExitFullscreen: () => void }).webkitExitFullscreen) {
        (document as unknown as { webkitExitFullscreen: () => void }).webkitExitFullscreen();
      }
    }
  }, [isFullscreen]);

  // 전체화면 변경 이벤트 리스너
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
      setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 100);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  // 1. 지도 인스턴스 초기화
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const initialLat = currentLocation ? currentLocation.latitude : 37.566535;
    const initialLng = currentLocation ? currentLocation.longitude : 126.977969;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: 16,
      zoomControl: false,
    });

    satelliteLayerRef.current = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles © Esri — Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye',
        maxZoom: 22,
        zIndex: 2,
      }
    );

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    placesLayerRef.current = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      onMapClickRef.current?.(e.latlng.lat, e.latlng.lng);
    });
    mapInstanceRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    map.setMinZoom(tileConfig.minZoom);

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
    }

    baseLayerRef.current = L.tileLayer(tileConfig.url, {
      attribution: tileConfig.attribution,
      minZoom: tileConfig.minZoom,
      maxZoom: tileConfig.maxZoom,
      zIndex: 1,
    });
  }, [tileConfig]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const base = baseLayerRef.current;
    const satellite = satelliteLayerRef.current;
    if (!base || !satellite) return;

    map.removeLayer(base);
    map.removeLayer(satellite);

    if (isSatellite) {
      satellite.addTo(map);
    } else {
      base.addTo(map);
    }
  }, [isSatellite, tileConfig]);

  const toggleLayer = () => {
    if (!mapInstanceRef.current) return;
    setIsSatellite((prev) => !prev);
  };

  // 2. 현재 위치 및 오차 반경 원 업데이트
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !currentLocation) return;

    const { latitude, longitude, accuracy, heading } = currentLocation;
    const latLng: L.LatLngExpression = [latitude, longitude];
    const headingArrow =
      heading !== null && heading !== undefined
        ? `<div style="position:absolute; width:32px; height:32px; display:flex; align-items:center; justify-content:center; transform:rotate(${heading}deg);">
             <svg width="18" height="18" viewBox="0 0 24 24" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,0.5));">
               <path d="M12 2 L19 22 L12 17 L5 22 Z" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" />
             </svg>
           </div>`
        : '';

    if (currentMarkerRef.current) {
      map.removeLayer(currentMarkerRef.current);
    }
    if (accuracyCircleRef.current) {
      map.removeLayer(accuracyCircleRef.current);
    }

    // 커스텀 펄스 블루 마커
    const pulseIcon = L.divIcon({
      className: 'custom-gps-icon',
      html: `
        <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
          <span style="position: absolute; width: 24px; height: 24px; background: rgba(59, 130, 246, 0.4); border-radius: 9999px; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
          ${headingArrow}
          <span style="position: relative; width: 14px; height: 14px; background: #2563eb; border: 2.5px solid #ffffff; border-radius: 9999px; box-shadow: 0 2px 6px rgba(0,0,0,0.3);"></span>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    currentMarkerRef.current = L.marker(latLng, { icon: pulseIcon }).addTo(map);
    currentMarkerRef.current.bindPopup(`
      <div style="font-size: 13px; font-weight: bold; color: #1e293b;">
        📍 현재 측정 위치<br>
        <span style="font-size: 11px; font-weight: normal; color: #64748b;">
          오차 범위: ±${accuracy.toFixed(1)}m
        </span>
      </div>
    `);

    accuracyCircleRef.current = L.circle(latLng, {
      radius: Math.max(accuracy, 5),
      color: '#3b82f6',
      fillColor: '#60a5fa',
      fillOpacity: 0.15,
      weight: 1.5,
    }).addTo(map);

    if (!selectedPlace && (!routeCoordinates || routeCoordinates.length === 0)) {
      map.flyTo(latLng, 16, { animate: true, duration: 1 });
    }
  }, [currentLocation]);

  // 3. 저장된 장소들 마커 렌더링
  useEffect(() => {
    const map = mapInstanceRef.current;
    const placesLayer = placesLayerRef.current;
    if (!map || !placesLayer) return;

    placesLayer.clearLayers();

    savedPlaces.forEach((place) => {
      const isSelected = selectedPlace?.id === place.id;
      const order = stopOrders[place.id];
      const hasOrder = typeof order === 'number';

      let markerColor = '#f59e0b';
      if (hasOrder) {
        markerColor = '#10b981';
      } else if (isSelected) {
        markerColor = '#ef4444';
      }

      const label = hasOrder
        ? `[${order}] ${place.customName.slice(0, 8)}`
        : `${place.customName.slice(0, 10)}${place.customName.length > 10 ? '...' : ''}`;

      const placeIcon = L.divIcon({
        className: 'custom-place-icon',
        html: `
          <div style="cursor: pointer; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center;">
            <div style="background: ${markerColor}; color: white; padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 700; white-space: nowrap; box-shadow: 0 2px 5px rgba(0,0,0,0.3); border: 1.5px solid white;">
              ${label}
            </div>
            <div style="width: 0; height: 0; border-left: 6px solid transparent; border-right: 6px solid transparent; border-top: 8px solid ${markerColor};"></div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([place.latitude, place.longitude], { icon: placeIcon });
      marker.on('click', () => {
        if (onSelectPlace) onSelectPlace(place);
      });
      placesLayer.addLayer(marker);
    });
  }, [savedPlaces, selectedPlace, stopOrders, onSelectPlace]);

  // 4. 도로 주행 경로선(Polyline) 렌더링
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (routePolylineRef.current) {
      map.removeLayer(routePolylineRef.current);
      routePolylineRef.current = null;
    }

    if (routeCoordinates && routeCoordinates.length > 0) {
      const polyline = L.polyline(routeCoordinates, {
        color: '#3b82f6',
        weight: 6,
        opacity: 0.85,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);

      routePolylineRef.current = polyline;

      map.fitBounds(polyline.getBounds(), {
        padding: [35, 35],
        maxZoom: 16,
        animate: true,
      });
    }
  }, [routeCoordinates]);

  // 5. 특정 장소 선택 시 지도 이동
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedPlace || (routeCoordinates && routeCoordinates.length > 0)) return;

    map.flyTo([selectedPlace.latitude, selectedPlace.longitude], 17, {
      animate: true,
      duration: 0.8,
    });
  }, [selectedPlace]);

  // 6. 헤딩업 모드 - 지도 회전 처리
  const heading = currentLocation?.heading;
  const isHeadingUpActive = Boolean(
    isHeadingUp && heading !== null && heading !== undefined
  );

  useEffect(() => {
    const map = mapInstanceRef.current;
    const container = mapContainerRef.current;
    const wrapper = mapWrapperRef.current;
    if (!map || !container || !wrapper) return;

    // 축척(보이는 크기)은 그대로 두고, 회전해도 덮는 최소 배율로만 지도 영역을 넓힌다
    const apply = () => {
      const k = isHeadingUpActive ? coverScale(wrapper.clientWidth, wrapper.clientHeight) : 1;
      if (k <= 1) {
        Object.assign(container.style, { position: '', left: '', top: '', width: '', height: '' });
      } else {
        const offset = -50 * (k - 1);
        Object.assign(container.style, {
          position: 'absolute',
          left: `${offset}%`,
          top: `${offset}%`,
          width: `${100 * k}%`,
          height: `${100 * k}%`,
        });
      }
      map.invalidateSize();
    };

    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    return () => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
    };
  }, [isHeadingUpActive, isFullscreen]);

  // 회전만 부드럽게 — 헤딩이 바뀔 때마다 지도 크기를 다시 계산하지 않는다
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;
    container.style.transformOrigin = 'center center';
    container.style.transition = 'transform 0.25s ease-out';
    container.style.transform = isHeadingUpActive ? `rotate(${-heading!}deg)` : 'rotate(0deg)';
  }, [isHeadingUpActive, heading]);

  const toggleHeadingUp = () => {
    setIsHeadingUp((prev) => !prev);
  };

  const nextLayer = isSatellite
    ? { label: '지도', Icon: Map }
    : { label: '위성', Icon: Satellite };
  const LayerIcon = nextLayer.Icon;

  return (
    <div
      ref={mapWrapperRef}
      className={`relative w-full bg-slate-900 ${
        isFullscreen
          ? 'h-screen rounded-none'
          : 'h-64 sm:h-72 rounded-2xl'
      } overflow-hidden shadow-lg border ${isFullscreen ? 'border-transparent' : 'border-slate-700/60'}`}
    >
      {/* 헤딩업일 때는 축척은 그대로 두고 지도 영역만 3배로 넓혀, 회전해도 모서리가 드러나지 않게 한다 */}
      <div ref={mapContainerRef} data-testid="map-container" className="w-full h-full" />

      {/* 경로 활성화 중일 때 안내 뱃지 및 경로 해제 버튼 */}
      {routeCoordinates && routeCoordinates.length > 0 && (
        <div className="absolute top-3 left-3 z-[400] bg-blue-600/90 backdrop-blur-md text-white px-3 py-1.5 rounded-full text-xs font-bold shadow-lg border border-blue-400/50 flex items-center gap-2">
          <span>🚗 최적 도로 경로 안내 중</span>
          {onClearRoute && (
            <button
              onClick={onClearRoute}
              className="p-0.5 rounded-full hover:bg-black/20"
              title="경로선 지우기"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 지도 도구 + 저장 장소를 여는 단일 버튼 */}
      <button
        ref={menuButtonRef}
        onClick={() => setIsMenuOpen((prev) => !prev)}
        aria-label={isMenuOpen ? '지도 메뉴 닫기' : '지도 메뉴 열기'}
        aria-expanded={isMenuOpen}
        aria-haspopup="menu"
        aria-controls="map-quick-menu"
        className="absolute top-3 right-3 z-[510] w-11 h-11 rounded-full bg-blue-600/95 text-white shadow-lg border border-blue-400/60 hover:bg-blue-500 transition flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-300"
        title={isMenuOpen ? '메뉴 닫기' : '지도 도구 및 내 장소'}
      >
        {isMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {isMenuOpen && (
        <>
          {/* 메뉴 바깥 탭 시 닫기 */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="지도 메뉴 배경"
            onClick={closeMenu}
            className="absolute inset-0 z-[450] cursor-default"
          />

          <div
            id="map-quick-menu"
            role="menu"
            aria-label="지도 도구 및 내 장소"
            className="absolute top-16 right-3 z-[500] w-56 max-h-[calc(100%-4.5rem)] overflow-y-auto overscroll-contain bg-slate-900/95 backdrop-blur-md border border-slate-700 rounded-2xl shadow-2xl p-2.5 space-y-2"
          >
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1 pb-1.5">
                지도 도구
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { toggleFullscreen(); closeMenu(); }}
                  className="flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-xl bg-slate-800/80 text-slate-200 border border-slate-700 hover:bg-slate-700 transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" aria-hidden="true" /> : <Maximize2 className="w-4 h-4" aria-hidden="true" />}
                  <span className="text-[10px] font-semibold">{isFullscreen ? '축소' : '전체화면'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={!currentLocation}
                  onClick={() => {
                    if (mapInstanceRef.current && currentLocation) {
                      mapInstanceRef.current.flyTo(
                        [currentLocation.latitude, currentLocation.longitude],
                        17,
                        { animate: true }
                      );
                    }
                    closeMenu();
                  }}
                  className="flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-xl bg-slate-800/80 text-slate-200 border border-slate-700 hover:bg-slate-700 transition active:scale-95 disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <Crosshair className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span className="text-[10px] font-semibold">내 위치</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { toggleLayer(); closeMenu(); }}
                  title={`${nextLayer.label} 모드로 전환`}
                  className="flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-xl bg-slate-800/80 text-slate-200 border border-slate-700 hover:bg-slate-700 transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <LayerIcon className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[10px] font-semibold">{nextLayer.label}</span>
                </button>

                {onToggleLiveTracking && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { onToggleLiveTracking(); closeMenu(); }}
                    aria-pressed={isLiveTracking}
                    className={`flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-xl border transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      isLiveTracking
                        ? 'bg-green-500/90 text-white border-green-400'
                        : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    <Crosshair className="w-4 h-4" aria-hidden="true" />
                    <span className="text-[10px] font-semibold">추적 {isLiveTracking ? '중' : '시작'}</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { toggleHeadingUp(); closeMenu(); }}
                  aria-pressed={isHeadingUp}
                  className={`flex flex-col items-center justify-center gap-1 min-h-[56px] rounded-xl border transition active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    isHeadingUp
                      ? 'bg-blue-500/90 text-white border-blue-400'
                      : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[10px] font-semibold">방향고정</span>
                </button>
              </div>
            </div>

            {/* 즐겨찾기 전체화면 버튼판으로 진입 */}
            <div className="pt-2 border-t border-slate-700/70">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenFavorites?.();
                }}
                className="w-full min-h-[48px] flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-100 transition active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <Star className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-left text-xs font-bold">내 장소</span>
                <span className="text-[10px] text-slate-300">
                  {savedPlaces.filter((place) => place.isFavorite).length}개
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* 진행 방향 표시 (헤딩업 여부와 무관하게 heading이 있으면 노출) */}
      {currentLocation && currentLocation.heading !== null && currentLocation.heading !== undefined && (
        <div className="absolute bottom-4 left-4 z-[400] bg-slate-900/90 backdrop-blur-md text-white px-3 py-2 rounded-lg shadow-lg border border-slate-700 flex items-center gap-2">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            aria-hidden="true"
            style={{ transform: `rotate(${currentLocation.heading}deg)` }}
          >
            <path d="M12 2 L19 22 L12 17 L5 22 Z" fill="#60a5fa" stroke="#ffffff" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          <span className="text-xs font-medium">
            진행 방향 {Math.round(currentLocation.heading)}°
            {isHeadingUp && <span className="text-blue-300"> · 지도 회전 중</span>}
          </span>
        </div>
      )}
    </div>
  );
};