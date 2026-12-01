import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AptTradesModal } from './AptTradesModal';
import type { SavedPlace } from '../types/location';

const place: SavedPlace = {
  id: 'test-1',
  customName: '테스트 장소',
  originalAddress: '서울특별시 강남구 테헤란로 152',
  latitude: 37.5,
  longitude: 127.03,
  accuracy: 5,
  altitude: 12,
  timestamp: Date.now(),
};

describe('AptTradesModal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('열리지 않으면 아무것도 렌더링하지 않는다', () => {
    render(<AptTradesModal place={place} isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByText('아파트 실거래가')).toBeNull();
  });

  it('법정동 코드와 월을 입력해 조회 결과를 표시한다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [{ name: '래미안', district: '역삼동', amount: 52000, date: '2026-08-28', area: 84.9, floor: 12 }],
      }),
    }));

    render(<AptTradesModal place={place} isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('법정동 코드'), { target: { value: '11680' } });
    fireEvent.change(screen.getByLabelText('거래 연월'), { target: { value: '202608' } });
    fireEvent.click(screen.getByText('실거래가 조회'));

    await waitFor(() => expect(screen.getByText('래미안')).toBeDefined());
    expect(screen.getByText('52,000만원')).toBeDefined();
    expect(screen.getByText(/역삼동 · 2026-08-28 · 12층 · 84.9㎡/)).toBeDefined();
  });
});
