const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
import { REGION_CODES } from './regions.js';

function normalizeUmd(raw) {
  return String(raw || '').replace(/(\d+)(동|로|가)$/, '$2');
}

function hasEucKrData(buf) {
  // EUC-KR 바이트에서 "aptNm" 또는 "item" 문자열 검색으로 데이터 유무만 확인
  const bytes = new Uint8Array(buf);
  // "aptNm" = 61 70 74 4e 6d (ASCII)
  const target = [0x61, 0x70, 0x74, 0x4e, 0x6d];
  for (let i = 0; i <= bytes.length - target.length; i++) {
    let match = true;
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) { match = false; break; }
    }
    if (match) return true;
  }
  // "item" = 69 74 65 6d
  const target2 = [0x69, 0x74, 0x65, 0x6d];
  for (let i = 0; i <= bytes.length - target2.length; i++) {
    let match = true;
    for (let j = 0; j < target2.length; j++) {
      if (bytes[i + j] !== target2[j]) { match = false; break; }
    }
    if (match) return true;
  }
  return false;
}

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
    if (!/^\d{6}$/.test(ym)) return json({ error: 'ym must be YYYYMM' }, 400);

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
        ({ lawdCd, regionName } = cachedRegion);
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

    const cacheKey = `v14:${lawdCd}:${ym}`;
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
      if (!res.ok) return { hasData: false, raw: null };
      const buf = await res.arrayBuffer();
      const rawBase64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
      const hasData = hasEucKrData(buf);
      return { hasData, raw: rawBase64 };
    }

    async function fetchMonth(tryYm) {
      if (isBucheon) {
        const results = await Promise.all(BUCHEON_GU_CODES.map(c => fetchMonthForCode(c, tryYm)));
        const hasAny = results.some(r => r.hasData);
        const firstRaw = results.find(r => r.hasData)?.raw;
        return { hasData: hasAny, raw: firstRaw };
      }
      return fetchMonthForCode(lawdCd, tryYm);
    }

    let result = await fetchMonth(ym);
    let finalYm = ym;
    let lastRaw = result.raw;

    if (!result.hasData) {
      const [y, m] = [Number(ym.slice(0, 4)), Number(ym.slice(4, 6))];
      for (let i = 1; i <= 60; i++) {
        let py = y, pm = m - i;
        if (pm <= 0) { py -= 1; pm += 12; }
        const tryYm = `${py}${String(pm).padStart(2, '0')}`;
        result = await fetchMonth(tryYm);
        if (result.hasData) {
          finalYm = tryYm;
          lastRaw = result.raw;
          break;
        }
      }
    }

    const data = {
      regionCode: lawdCd,
      regionName,
      umdNm: effectiveUmd || null,
      yearMonth: finalYm,
      count: 0,
      items: [],
      rawBase64: lastRaw,
    };
    cache.set(cacheKey, { ts: Date.now(), data });
    return json(data);
  },
};
