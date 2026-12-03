import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AptTradesModal } from './AptTradesModal';
import { searchAndValidateAddress } from '../services/locationService';
import type { LocationData } from '../types/location';

vi.mock('../services/locationService', () => ({
  searchAndValidateAddress: vi.fn(),
}));

const location: LocationData = {
  latitude: 37.611509,
  longitude: 126.685568,
  accuracy: 5,
  altitude: 12,
  heading: null,
  speed: null,
  timestamp: Date.now(),
  address: '인천광역시 검단구 불로동 792-2',
  isMock: false,
};

const tradeResponse = {
  regionCode: '28290',
  regionName: '인천광역시 검단구',
  items: [{ name: '래미안', district: '불로동', amount: 52000, date: '2026-08-28', area: 84.9, floor: 12 }],
};

describe('AptTradesModal', () => {
  beforeEach(() => {
    vi.mocked(searchAndValidateAddress).mockReset();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => tradeResponse }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('현재 위치 모드에서는 열자마자 좌표로 조회한다', async () => {
    render(<AptTradesModal isOpen mode="current" location={location} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByText('래미안')).toBeDefined());
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('lat=37.611509&lng=126.685568'), expect.anything());
    expect(screen.getByText(/조회 지역: 인천광역시 검단구 \(28290\)/)).toBeDefined();
  });

  it('주소 모드에서는 입력한 주소의 좌표로 조회한다', async () => {
    vi.mocked(searchAndValidateAddress).mockResolvedValue([
      { displayName: '인천광역시 검단구 불로동', formattedAddress: '인천광역시 검단구 불로동', latitude: 37.62, longitude: 126.69 },
    ]);
    render(<AptTradesModal isOpen mode="address" location={location} onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('실거래가 조회 주소 또는 아파트 이름'), { target: { value: '검단구 불로동' } });
    fireEvent.click(screen.getByText('주소 검색'));

    await waitFor(() => expect(screen.getByText('인천광역시 검단구 불로동')).toBeDefined());
    fireEvent.click(screen.getByText('인천광역시 검단구 불로동'));

    await waitFor(() => expect(screen.getByRole('list', { name: '실거래가 목록' })).toBeDefined());
    expect(searchAndValidateAddress).toHaveBeenCalledWith('검단구 불로동');
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('lat=37.62&lng=126.69'), expect.anything());
    expect(screen.getByText('래미안')).toBeDefined();
  });

  it('기간 모드에서는 시작·끝 월 각각을 exact로 조회한다', async () => {
    render(<AptTradesModal isOpen mode="current" location={location} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText('기간 설정'));
    fireEvent.change(screen.getByLabelText('검색 시작 월'), { target: { value: '2026-01' } });
    fireEvent.change(screen.getByLabelText('검색 종료 월'), { target: { value: '2026-02' } });

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining('ym=202601&exact=1'), expect.anything())
    );
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('ym=202602&exact=1'), expect.anything());
  });

  it('이름 필터로 목록을 좁힌다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          regionCode: '28290',
          regionName: '인천광역시 검단구',
          items: [
            { name: '래미안', district: '불로동', amount: 50000, date: '2026-08-01', area: 84.9, floor: 1 },
            { name: '자이', district: '불로동', amount: 90000, date: '2026-08-02', area: 59.9, floor: 2 },
          ],
        }),
      })
    );
    render(<AptTradesModal isOpen mode="current" location={location} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByText('래미안')).toBeDefined());
    fireEvent.click(screen.getByText(/필터/));
    fireEvent.change(screen.getByLabelText('아파트 이름 필터'), { target: { value: '자이' } });

    expect(screen.queryByText('래미안')).toBeNull();
    expect(screen.getByText('자이')).toBeDefined();
  });
});
