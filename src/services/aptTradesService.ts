import { APT_TRADES_PROXY_URL } from '../constants';
import { parseEucKrResponse } from '../utils/eucKrDecoder';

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

interface RawApiResponse {
  response: {
    body: {
      items: {
        item: Array<{
          aptNm: string;
          umdNm: string;
          dealAmount: string;
          dealYear: number;
          dealMonth: number;
          dealDay: number;
          excluUseAr: number;
          floor: number;
        }>;
      };
    };
  };
}

/** 좌표 → 법정동 코드 변환은 Worker가 한다 — 앱은 키 없이 좌표만 보낸다 */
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

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const params = new URLSearchParams({ lat: String(latitude), lng: String(longitude), ym });
    if (umdNm) params.set('umdNm', umdNm);
    const url = `${APT_TRADES_PROXY_URL}?${params.toString()}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`실거래가 조회 실패 (${res.status})`);

    const data = (await res.json()) as Partial<AptTradesResult> & { rawBase64?: string };

    // rawBase64가 있으면 EUC-KR 디코딩으로 정상 한글 복원
    if (data.rawBase64) {
      const parsed = parseEucKrResponse(data.rawBase64) as RawApiResponse | null;
      if (parsed?.response?.body?.items?.item) {
        const rawItems = parsed.response.body.items.item;
        const items = (Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : []).map(normalize);
      const filterUmd = normalizeUmd(umdNm ?? '');
      return {
        items: filterUmd ? items.filter((it) => it.district === filterUmd) : items,
        regionCode: data.regionCode ?? '',
        regionName: data.regionName ?? '',
        umdNm: data.umdNm ?? null,
      };
    }
    }

    // 폴백: rawBase64 없거나 파싱 실패 시 기존 파싱 결과 사용 (한글 깨짐)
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

function normalize(item: any): AptTrade {
  const amount = String(item.dealAmount ?? '').replace(/,/g, '').trim();
  const parts = [item.dealYear, item.dealMonth, item.dealDay].filter(Boolean);
  return {
    name: item.aptNm ?? '',
    district: item.umdNm ?? '',
    amount: amount ? Number(amount) : null,
    date: parts.length
      ? `${parts[0]}-${String(parts[1] ?? '').padStart(2, '0')}-${String(parts[2] ?? '').padStart(2, '0')}`
      : '',
    area: item.excluUseAr ? Number(item.excluUseAr) : null,
    floor: item.floor ? Number(item.floor) : null,
  };
}

function normalizeUmd(raw: string): string {
  return String(raw || '').replace(/(\d+)(동|로|가)$/, '$2');
}
