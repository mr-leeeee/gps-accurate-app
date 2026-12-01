import { APT_TRADES_PROXY_URL } from '../constants';

export interface AptTrade {
  name: string;
  district: string;
  amount: number | null;
  date: string;
  area: number | null;
  floor: number | null;
}

export async function fetchAptTrades(lawdCd: string, ym: string): Promise<AptTrade[]> {
  if (!/^\d{5}$/.test(lawdCd)) throw new Error('법정동 코드 5자리를 입력하세요.');
  if (!/^\d{6}$/.test(ym)) throw new Error('거래 연월을 YYYYMM 형식으로 입력하세요.');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    const url = `${APT_TRADES_PROXY_URL}?lawdCd=${lawdCd}&ym=${ym}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`실거래가 조회 실패 (${res.status})`);
    const data = (await res.json()) as { items?: unknown };
    if (!Array.isArray(data.items)) throw new Error('실거래가 응답 형식이 올바르지 않습니다.');
    return data.items as AptTrade[];
  } finally {
    clearTimeout(timeoutId);
  }
}
