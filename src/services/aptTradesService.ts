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
  umdNm: string | null;
}


/** 좌표 → 법정동 코드 변환은 Worker가 한다 — 앱은 키 없이 좌표만 보낸다 */
export interface TradePeriod {
  from: string; // YYYYMM
  to: string;   // YYYYMM inclusive
}

export async function fetchAptTrades(
  latitude: number,
  longitude: number,
  ym: string,
  umdNm?: string,
  exact = false
): Promise<AptTradesResult> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('장소 좌표가 올바르지 않습니다.');
  }
  if (!/^\d{6}$/.test(ym)) throw new Error('거래 연월을 YYYYMM 형식으로 입력하세요.');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const params = new URLSearchParams({ lat: String(latitude), lng: String(longitude), ym });
    if (umdNm) params.set('umdNm', umdNm);
    if (exact) params.set('exact', '1');
    const url = `${APT_TRADES_PROXY_URL}?${params.toString()}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`실거래가 조회 실패 (${res.status})`);

    const data = (await res.json()) as Partial<AptTradesResult>;

    // Worker가 UTF-8로 정제한 items를 그대로 사용
    if (!Array.isArray(data.items)) throw new Error('실거래가 응답 형식이 올바르지 않습니다.');
    return {
      items: dedupeLatest(data.items),
      regionCode: data.regionCode ?? '',
      regionName: data.regionName ?? '',
      umdNm: data.umdNm ?? null,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/** 기간(start ~ end) 실거래가 조회 — 각 월을 순회하며 조회 후 합침 */
export async function fetchAptTradesPeriod(
  latitude: number,
  longitude: number,
  fromYm: string,
  toYm: string,
  umdNm?: string
): Promise<AptTradesResult> {
  if (!/^\d{6}$/.test(fromYm)) throw new Error('시작 연월을 YYYYMM 형식으로 입력하세요.');
  if (!/^\d{6}$/.test(toYm)) throw new Error('끝 연월을 YYYYMM 형식으로 입력하세요.');
  if (Number(fromYm) > Number(toYm)) throw new Error('시작 월은 끝 월보다 앞서어야 합니다.');
  const span = (Number(toYm.slice(0, 4)) - Number(fromYm.slice(0, 4))) * 12
    + (Number(toYm.slice(4, 6)) - Number(fromYm.slice(4, 6)));
  if (span > 59) throw new Error('검색 기간은 최대 60개월까지 가능합니다.');

  const allItems: AptTrade[] = [];
  let finalRegionCode = '';
  let finalRegionName = '';
  let finalUmdNm: string | null = null;

  const [fy, fm] = [Number(fromYm.slice(0, 4)), Number(fromYm.slice(4, 6))];
  const [ty, tm] = [Number(toYm.slice(0, 4)), Number(toYm.slice(4, 6))];

  // 월별 순회 ( forward: from ~ to ), exact=1로 월별 폴백 없이 요청한 달만 조회
  let y = fy, m = fm;
  while (true) {
    const queryYm = `${y}${String(m).padStart(2, '0')}`;
    try {
      const r = await fetchAptTrades(latitude, longitude, queryYm, umdNm, true);
      if (r.items && r.items.length > 0) {
        allItems.push(...r.items);
        if (!finalRegionCode) {
          finalRegionCode = r.regionCode;
          finalRegionName = r.regionName;
          finalUmdNm = r.umdNm;
        }
      }
    } catch (e) {
      // 개별 월 조회 실패해도 전체 진행 계속
    }

    // 다음 달로
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    if (y > ty || (y === ty && m > tm + 1)) break;
  }

  // 최신 월 정보로 채움 (폴백: 조회된 것이 없으면 입력된 끝 월 정보 사용)
  if (allItems.length === 0) {
    // 마지막 시도: 끝 월 조회
    try {
      const r = await fetchAptTrades(latitude, longitude, toYm, umdNm, true);
      if (r.items && r.items.length > 0) {
        allItems.push(...r.items);
        finalRegionCode = r.regionCode;
        finalRegionName = r.regionName;
        finalUmdNm = r.umdNm;
      }
    } catch {}
  }

  // 같은 아파트·같은 면적은 가장 최근 거래만 남긴다
  const items = dedupeLatest(allItems);

  return {
    items,
    regionCode: finalRegionCode,
    regionName: finalRegionName,
    umdNm: finalUmdNm,
  };
}

/** 같은 아파트명+면적 중 날짜가 가장 최근인 거래만 남긴다 */
export function dedupeLatest(items: AptTrade[]): AptTrade[] {
  const byKey = new Map<string, AptTrade>();
  for (const it of items) {
    const key = `${it.name}|${it.area ?? ''}`;
    const prev = byKey.get(key);
    if (!prev || it.date > prev.date) byKey.set(key, it);
  }
  return [...byKey.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}