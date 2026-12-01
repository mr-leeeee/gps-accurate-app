import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';

const env = { DATA_GO_KR_KEY: 'test-key' };

test('정상 응답에서 실거래가 목록을 정제해 반환한다', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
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
                  floor: '12',
                },
              ],
            },
          },
        },
      }),
      { status: 200 }
    );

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
    globalThis.fetch = originalFetch;
  }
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
