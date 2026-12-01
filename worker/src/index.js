const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map();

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

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (request.method !== 'GET' || url.pathname !== '/api/apt-trades') {
      return json({ error: 'Not found' }, 404);
    }

    const lawdCd = url.searchParams.get('lawdCd') || '';
    const ym = url.searchParams.get('ym') || '';
    if (!/^\d{5}$/.test(lawdCd)) return json({ error: 'lawdCd must be 5 digits' }, 400);
    if (!/^\d{6}$/.test(ym)) return json({ error: 'ym must be YYYYMM' }, 400);
    if (!env.DATA_GO_KR_KEY) return json({ error: 'server key not configured' }, 500);

    const cacheKey = `${lawdCd}:${ym}`;
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return json(hit.data);

    const upstream =
      'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade' +
      `?serviceKey=${encodeURIComponent(env.DATA_GO_KR_KEY)}` +
      `&LAWD_CD=${lawdCd}&DEAL_YMD=${ym}` +
      '&numOfRows=100&pageNo=1&_type=json';

    try {
      const res = await fetch(upstream, { headers: { Accept: 'application/json' } });
      if (!res.ok) return json({ error: `upstream HTTP ${res.status}` }, 502);

      let parsed;
      try {
        parsed = JSON.parse(await res.text());
      } catch {
        return json({ error: 'upstream did not return JSON' }, 502);
      }

      const raw = parsed?.response?.body?.items?.item;
      const items = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(normalize);
      const data = { regionCode: lawdCd, yearMonth: ym, count: items.length, items };
      cache.set(cacheKey, { ts: Date.now(), data });
      return json(data);
    } catch {
      return json({ error: 'upstream request failed' }, 502);
    }
  },
};
