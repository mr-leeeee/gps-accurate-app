const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
import { REGION_CODES } from './regions.js';

function normalizeUmd(raw) {
  return String(raw || '').replace(/(\d+)(동|로|가)$/, '$2');
}

/** from~to(포함) 사이의 YYYYMM 목록 */
function monthRange(from, to) {
  const list = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(4, 6));
  const ty = Number(to.slice(0, 4));
  const tm = Number(to.slice(4, 6));
  while (y < ty || (y === ty && m <= tm)) {
    list.push(`${y}${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return list;
}

const MAX_PERIOD_MONTHS = 12; // 무료 플랜 서브리퀘스트 50회 제한 안에서 안전

const cache = new Map();
const regionCache = new Map();

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function normalize(item) {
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

async function resolveRegion(lat, lng) {
  const url =
    'https://nominatim.openstreetmap.org/reverse?format=jsonv2' +
    `&lat=${lat}&lon=${lng}&accept-language=ko&addressdetails=1&zoom=16`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'SmartPhone-GPS-App/1.0' },
  });
  if (!res.ok) throw new Error(`reverse geocode HTTP ${res.status}`);
  const parsed = await res.json();
  const a = parsed?.address ?? {};
  const sido = a.state || a.province || a.city || '';
  const sigungu =
    a.city_district || a.borough || a.county || (a.city !== sido ? a.city : '') || a.town || '';
  const rawUmd = a.quarter || a.suburb || a.neighbourhood || a.city_block || a.village || '';
  const umd = normalizeUmd(rawUmd);
  const candidates = [
    `${sido} ${sigungu}`,
    `${a.city || ''} ${sigungu}`,
    `${sido} ${a.city || ''}`,
    sigungu,
  ];
  const regionName = `${sido} ${sigungu}`.trim();
  for (const key of candidates) {
    const lawdCd = REGION_CODES[key.trim()];
    if (lawdCd) {
      if (lawdCd === '41190') {
        return { lawdCd, regionName: '경기도 부천시', umdNm: umd || '중동' };
      }
      return { lawdCd, regionName, umdNm: umd };
    }
  }
  throw new Error('unknown region');
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (request.method !== 'GET' || url.pathname !== '/api/apt-trades') {
      return json({ error: 'Not found' }, 404);
    }

    const ym = url.searchParams.get('ym') || '';
    const from = url.searchParams.get('from') || '';
    const to = url.searchParams.get('to') || '';
    const period = Boolean(from || to);
    let periodMonths = null;
    if (period) {
      if (!/^\d{6}$/.test(from) || !/^\d{6}$/.test(to)) return json({ error: 'from/to must be YYYYMM' }, 400);
      if (from > to) return json({ error: 'from must be <= to' }, 400);
      periodMonths = monthRange(from, to);
      if (periodMonths.length > MAX_PERIOD_MONTHS) {
        return json({ error: `period must be <= ${MAX_PERIOD_MONTHS} months` }, 400);
      }
    } else if (!/^\d{6}$/.test(ym)) {
      return json({ error: 'ym must be YYYYMM' }, 400);
    }

    const filterUmd = url.searchParams.get('umdNm') || '';

    let lawdCd = url.searchParams.get('lawdCd') || '';
    let regionName = '';
    let resolvedUmd = '';
    if (!lawdCd) {
      const lat = Number(url.searchParams.get('lat'));
      const lng = Number(url.searchParams.get('lng'));
      if (!Number.isFinite(lat) || lat < 33 || lat > 39 || !Number.isFinite(lng) || lng < 124 || lng > 132) {
        return json({ error: 'lat/lng required or invalid' }, 400);
      }
      const regionKey = `${lat.toFixed(4)}:${lng.toFixed(4)}`;
      const cachedRegion = regionCache.get(regionKey);
      if (cachedRegion && Date.now() - cachedRegion.ts < CACHE_TTL_MS) {
        ({ lawdCd, regionName, umdNm: resolvedUmd } = cachedRegion);
      } else {
        try {
          ({ lawdCd, regionName, umdNm: resolvedUmd } = await resolveRegion(lat, lng));
          regionCache.set(regionKey, { lawdCd, regionName, umdNm: resolvedUmd, ts: Date.now() });
        } catch {
          return json({ error: 'reverse geocode failed' }, 502);
        }
      }
    }
    // 필터는 사용자가 직접 입력한 umdNm(filterUmd)만 적용, 역지오코딩 결과는 필터로 쓰지 않음
    const effectiveUmd = normalizeUmd(filterUmd);
    if (!/^\d{5}$/.test(lawdCd)) return json({ error: 'lawdCd must be 5 digits' }, 400);
    if (!env.DATA_GO_KR_KEY) return json({ error: 'server key not configured' }, 500);

    // 기간 조회는 exact=1로 월별 폴백을 끄고 요청한 달만 반환한다
    const exact = url.searchParams.get('exact') === '1';
    const cacheKey = period
      ? `p17:${lawdCd}:${from}:${to}`
      : `v16:${exact ? 'x' : 'f'}:${lawdCd}:${ym}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return json(hit.data);

    const BUCHEON_GU_CODES = ['41192'];
    const isBucheon = lawdCd === '41190';

    async function fetchMonthForCode(code, tryYm) {
      const upstream =
        'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade' +
        `?serviceKey=${encodeURIComponent(env.DATA_GO_KR_KEY)}` +
        `&LAWD_CD=${code}&DEAL_YMD=${tryYm}` +
        '&numOfRows=100&pageNo=1&_type=json';
      const res = await fetch(upstream, { headers: { Accept: 'application/json' } });
      if (!res.ok) return [];
      // data.go.kr의 _type=json 응답은 UTF-8 JSON이다 (CP949 아님)
      const parsed = await res.json().catch(() => null);
      const raw = parsed?.response?.body?.items?.item;
      return (Array.isArray(raw) ? raw : raw ? [raw] : []).map(normalize);
    }

    async function fetchMonth(tryYm) {
      if (isBucheon) {
        const results = await Promise.all(BUCHEON_GU_CODES.map((c) => fetchMonthForCode(c, tryYm)));
        return results.flat();
      }
      return fetchMonthForCode(lawdCd, tryYm);
    }

    let items;
    let finalYm = ym;

    if (periodMonths) {
      // 월별 병렬 조회 (그 달만, 폴백 없음) 후 최신순으로 합친다
      const perMonth = await Promise.all(
        periodMonths.map(async (m) => {
          const monthKey = `m17:${lawdCd}:${m}`;
          const cachedMonth = cache.get(monthKey);
          if (cachedMonth && Date.now() - cachedMonth.ts < CACHE_TTL_MS) return cachedMonth.data;
          try {
            const list = await fetchMonth(m);
            cache.set(monthKey, { ts: Date.now(), data: list });
            return list;
          } catch {
            return [];
          }
        })
      );
      items = perMonth.flat().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      finalYm = to;
    } else {
      items = await fetchMonth(ym);

      if (items.length === 0 && !exact) {
        const [y, m] = [Number(ym.slice(0, 4)), Number(ym.slice(4, 6))];
        for (let i = 1; i <= 60; i++) {
          let py = y, pm = m - i;
          if (pm <= 0) { py -= 1; pm += 12; }
          const tryYm = `${py}${String(pm).padStart(2, '0')}`;
          items = await fetchMonth(tryYm);
          if (items.length > 0) {
            finalYm = tryYm;
            break;
          }
        }
      }
    }

    const data = {
      regionCode: lawdCd,
      regionName,
      umdNm: effectiveUmd || resolvedUmd || null,
      yearMonth: finalYm,
      count: items.length,
      items,
    };
    cache.set(cacheKey, { ts: Date.now(), data });
    return json(data);
  },
};
