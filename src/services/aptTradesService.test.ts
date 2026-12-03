import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchAptTrades, dedupeLatest } from './aptTradesService';
import { APT_TRADES_PROXY_URL } from '../constants';

describe('fetchAptTrades', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('좌표를 프록시로 보내고 지역명과 실거래가 목록을 반환한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        regionCode: '28290',
        regionName: '인천광역시 검단구',
        items: [{ name: '래미안', district: '불로동', amount: 52000, date: '2026-08-28', area: 84.9, floor: 12 }],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchAptTrades(37.611509, 126.685568, '202608');

    expect(fetchMock).toHaveBeenCalledWith(
      `${APT_TRADES_PROXY_URL}?lat=37.611509&lng=126.685568&ym=202608`,
      expect.anything()
    );
    expect(result.regionName).toBe('인천광역시 검단구');
    expect(result.items[0].name).toBe('래미안');
  });

  it('같은 아파트·같은 면적은 가장 최근 거래만 남긴다', () => {
    const items = [
      { name: '래미안', district: '불로동', amount: 1, date: '2025-01-01', area: 84.9, floor: 1 },
      { name: '래미안', district: '불로동', amount: 2, date: '2025-06-01', area: 84.9, floor: 2 },
      { name: '래미안', district: '불로동', amount: 3, date: '2025-03-01', area: 59.9, floor: 3 },
    ];
    const out = dedupeLatest(items);
    expect(out).toHaveLength(2);
    expect(out[0].amount).toBe(2); // 가장 최근(2025-06)이 맨 위
    expect(out[1].amount).toBe(3); // 다른 면적은 유지
  });

  it('잘못된 연월은 요청 전에 거부한다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchAptTrades(37.5, 127, '2026-08')).rejects.toThrow('거래 연월');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('서버 오류는 사용자용 메시지로 던진다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502 }));
    await expect(fetchAptTrades(37.5, 127, '202608')).rejects.toThrow('실거래가 조회 실패 (502)');
  });
});
