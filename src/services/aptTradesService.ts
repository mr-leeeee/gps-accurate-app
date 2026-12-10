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

async function requestTrades(params: URLSearchParams, timeoutMs: number): Promise<AptTradesResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${APT_TRADES_PROXY_URL}?${params.toString()}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`실거래가 조회 실패 (${res.status})`);

    const data = (await res.json()) as Partial<AptTradesResult>;
    // Worker가 UTF-8로 정제한 items를 그대로 사용
    if (!Array.isArray(data.items)) throw new Error('실거래가 응답 형식이 올바르지 않습니다.');
    return {
      items: data.items,
      regionCode: data.regionCode ?? '',
      regionName: data.regionName ?? '',
      umdNm: data.umdNm ?? null,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchAptTrades(
  latitude: number,
  longitude: number,
  ym: string,
  umdNm?: string
): Promise<AptTradesResult> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('장소 좌표가 올바르지 않습니다.');
  }
  if (!/^\d{6}$/.test(ym)) throw new Error('거래 연월을 YYYYMM 형식으로 입력하세요.');

  const params = new URLSearchParams({ lat: String(latitude), lng: String(longitude), ym });
  if (umdNm) params.set('umdNm', umdNm);
  const result = await requestTrades(params, 15000);
  return { ...result, items: dedupeLatest(result.items) };
}

/** Worker 무료 플랜 서브리퀘스트 한도(50) 안에서 안전한 기간 단위 */
const MONTHS_PER_REQUEST = 12;

const ymIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(4, 6)) - 1;
const indexYm = (i: number) => `${Math.floor(i / 12)}${String((i % 12) + 1).padStart(2, '0')}`;

/**
 * 기간(from~to) 실거래가 조회 — 12개월 단위로 끊어 Worker에 병렬 요청한다.
 * 60개월이면 60번 대신 5번 요청.
 */
export async function fetchAptTradesPeriod(
  latitude: number,
  longitude: number,
  fromYm: string,
  toYm: string,
  umdNm?: string
): Promise<AptTradesResult> {
  if (!/^\d{6}$/.test(fromYm)) throw new Error('시작 연월을 YYYYMM 형식으로 입력하세요.');
  if (!/^\d{6}$/.test(toYm)) throw new Error('끝 연월을 YYYYMM 형식으로 입력하세요.');
  if (fromYm > toYm) throw new Error('시작 월은 끝 월보다 앞서야 합니다.');
  const span = ymIndex(toYm) - ymIndex(fromYm);
  if (span > 59) throw new Error('검색 기간은 최대 60개월까지 가능합니다.');

  const first = ymIndex(fromYm);
  const last = ymIndex(toYm);
  const requests: Promise<AptTradesResult>[] = [];
  for (let start = first; start <= last; start += MONTHS_PER_REQUEST) {
    const end = Math.min(start + MONTHS_PER_REQUEST - 1, last);
    const params = new URLSearchParams({
      lat: String(latitude),
      lng: String(longitude),
      from: indexYm(start),
      to: indexYm(end),
    });
    if (umdNm) params.set('umdNm', umdNm);
    requests.push(requestTrades(params, 30000));
  }

  // 일부 구간이 실패해도 나머지는 보여준다
  const settled = await Promise.allSettled(requests);
  const ok = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (ok.length === 0) {
    const failed = settled.find((r) => r.status === 'rejected');
    throw failed ? (failed as PromiseRejectedResult).reason : new Error('실거래가를 불러오지 못했습니다.');
  }

  const region = ok.find((r) => r.items.length > 0) ?? ok[0];
  return {
    items: dedupeLatest(ok.flatMap((r) => r.items)),
    regionCode: region.regionCode,
    regionName: region.regionName,
    umdNm: region.umdNm,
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