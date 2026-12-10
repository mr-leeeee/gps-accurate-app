import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';

const env = { DATA_GO_KR_KEY: 'test-key', VWORLD_KEY: 'vworld-test-key', TEST_MODE: 'true' };

function stubFetch(reverseResult) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('nominatim.openstreetmap.org')) {
      return new Response(
        JSON.stringify({
          address: {
            city: '인천광역시',
            city_district: '검단구',
            quarter: '검단동',
          },
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        response: {
          body: {
            items: {
              item: [
                {
                  aptNm: '래미안',
                  umdNm: '검단동',
                  dealAmount: '52,000',
                  dealYear: 2025,
                  dealMonth: 11,
                  dealDay: 3,
                  excluUseAr: 84.9,
                  floor: 12,
                },
              ],
            },
          },
        },
      }),
      { status: 200 }
    );
  };
  return () => {
    globalThis.fetch = original;
  };
}

test('정상 응답에서 실거래가 목록을 정제해 반환한다', async () => {
  const restore = stubFetch();
  try {
    const res = await worker.fetch(
      new Request('https://example.workers.dev/api/apt-trades?lawdCd=28237&ym=202511'),
      env
    );
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.count, 1);
    assert.deepEqual(body.items[0], {
      name: '래미안',
      district: '검단동',
      amount: 52000,
      date: '2025-11-03',
      area: 84.9,
      floor: 12,
    });
  } finally {
    restore();
  }
});

test('좌표로 법정동 코드를 자동 변환해 조회한다', async () => {
  const restore = stubFetch();
  try {
    const res = await worker.fetch(
      new Request('https://example.workers.dev/api/apt-trades?lat=37.611509&lng=126.685568&ym=202608'),
      env
    );
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.regionCode, '28290');
    assert.equal(body.regionName, '인천광역시 검단구');
    assert.equal(body.umdNm, '검단동');
    assert.equal(body.items[0].name, '래미안');
  } finally {
    restore();
  }
});

test('기간(from~to)은 월별로 조회해 합쳐 반환한다', async () => {
  const restore = stubFetch();
  try {
    const res = await worker.fetch(
      new Request('https://example.workers.dev/api/apt-trades?lawdCd=28237&from=202501&to=202503'),
      env
    );
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.count, 3);
  } finally {
    restore();
  }
});

test('기간이 12개월을 넘으면 400을 반환한다', async () => {
  const res = await worker.fetch(
    new Request('https://example.workers.dev/api/apt-trades?lawdCd=28237&from=202401&to=202501'),
    env
  );
  assert.equal(res.status, 400);
});

test('좌표가 없으면 400을 반환한다', async () => {
  const res = await worker.fetch(
    new Request('https://example.workers.dev/api/apt-trades?ym=202511'),
    env
  );
  assert.equal(res.status, 400);
});

test('잘못된 법정동 코드는 400을 반환한다', async () => {
  const res = await worker.fetch(
    new Request('https://example.workers.dev/api/apt-trades?lawdCd=abc&ym=202511'),
    env
  );
  assert.equal(res.status, 400);
});

test('서버 키가 없으면 500을 반환한다', async () => {
  const res = await worker.fetch(
    new Request('https://example.workers.dev/api/apt-trades?lawdCd=11110&ym=202511'),
    {}
  );
  assert.equal(res.status, 500);
});
