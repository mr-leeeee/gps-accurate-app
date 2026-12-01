import { APT_TRADES_PROXY_URL } from '../constants';

export interface AptTrade {
  name: string;
  district: string;
  amount: number | null;
  date: string;
  area: number | null;
  floor: number | null;
}

export interface AptTradesResult {
  items: AptTrade[];
  regionCode: string;
  regionName: string;
}

/** 좌표 → 법정동 코드 변환은 Worker가 한다 — 앱은 키 없이 좌표만 보낸다 */
export async function fetchAptTrades(
  latitude: number,
  longitude: number,
  ym: string
): Promise<AptTradesResult> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('장소 좌표가 올바르지 않습니다.');
  }
  if (!/^\d{6}$/.test(ym)) throw new Error('거래 연월을 YYYYMM 형식으로 입력하세요.');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const url = `${APT_TRADES_PROXY_URL}?lat=${latitude}&lng=${longitude}&ym=${ym}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`실거래가 조회 실패 (${res.status})`);
    const data = (await res.json()) as Partial<AptTradesResult>;
    if (!Array.isArray(data.items)) throw new Error('실거래가 응답 형식이 올바르지 않습니다.');
    return {
      items: data.items,
      regionCode: data.regionCode ?? '',
      regionName: data.regionName ?? '',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
