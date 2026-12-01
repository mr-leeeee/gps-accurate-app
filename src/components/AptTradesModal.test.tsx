import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AptTradesModal } from './AptTradesModal';
import type { SavedPlace } from '../types/location';

const place: SavedPlace = {
  id: 'test-1',
  customName: '테스트 장소',
  originalAddress: '인천광역시 검단구 불로동 792-2',
  latitude: 37.611509,
  longitude: 126.685568,
  accuracy: 5,
  altitude: 12,
  timestamp: Date.now(),
};

describe('AptTradesModal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('열리지 않으면 아무것도 렌더링하지 않는다', () => {
    render(<AptTradesModal place={place} isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByText('아파트 실거래가')).toBeNull();
  });

  it('좌표로 자동 변환된 지역과 실거래가 목록을 표시한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        regionCode: '28290',
        regionName: '인천광역시 검단구',
        items: [{ name: '래미안', district: '불로동', amount: 52000, date: '2026-08-28', area: 84.9, floor: 12 }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AptTradesModal place={place} isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('거래 연월'), { target: { value: '202608' } });
    fireEvent.click(screen.getByText('조회'));

    await waitFor(() => expect(screen.getByText('래미안')).toBeDefined());
    expect(fetchMock.mock.calls[0][0]).toContain('lat=37.611509&lng=126.685568');
    expect(screen.getByText(/조회 지역: 인천광역시 검단구 \(28290\)/)).toBeDefined();
    expect(screen.getByText('52,000만원')).toBeDefined();
  });
});
