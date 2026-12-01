import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchAptTrades } from './aptTradesService';
import { APT_TRADES_PROXY_URL } from '../constants';

describe('fetchAptTrades', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('프록시 URL로 조회하고 실거래가 목록을 반환한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ name: '래미안', district: '검단동', amount: 52000, date: '2026-08-28', area: 84.9, floor: 12 }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const items = await fetchAptTrades('11680', '202608');

    expect(fetchMock).toHaveBeenCalledWith(
      `${APT_TRADES_PROXY_URL}?lawdCd=11680&ym=202608`,
      expect.anything()
    );
    expect(items[0].name).toBe('래미안');
  });

  it('잘못된 법정동 코드는 요청 전에 거부한다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchAptTrades('abc', '202608')).rejects.toThrow('법정동 코드');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('서버 오류는 사용자용 메시지로 던진다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(fetchAptTrades('11680', '202608')).rejects.toThrow('실거래가 조회 실패 (500)');
  });
});
