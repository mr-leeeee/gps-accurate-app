import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CurrentLocationCard } from './CurrentLocationCard';
import type { LocationData } from '../types/location';

const location: LocationData = {
  latitude: 37.566535,
  longitude: 126.977969,
  accuracy: 5,
  altitude: 35,
  heading: null,
  speed: null,
  timestamp: Date.now(),
  address: '서울특별시 중구 세종대로 110',
  isMock: false,
};

const props = {
  location,
  isLoading: false,
  error: null,
  onRefreshLocation: vi.fn(),
  onSaveLocation: vi.fn(),
  onCopyLocation: vi.fn(),
  isCopied: false,
  onOpenRealdex: vi.fn(),
  isRealdexCopied: false,
  onOpenTrades: vi.fn(),
  onOpenAddressTrades: vi.fn(),
};

describe('CurrentLocationCard', () => {
  it('현재 주소 아래에 실거래가 버튼 두 개를 표시한다', () => {
    render(<CurrentLocationCard {...props} />);
    expect(screen.getByLabelText('현재 위치 실거래가 보기')).toBeDefined();
    expect(screen.getByLabelText('주소 또는 아파트 이름으로 실거래가 보기')).toBeDefined();
  });

  it('버튼 클릭 시 각각 핸들러를 호출한다', () => {
    render(<CurrentLocationCard {...props} />);
    fireEvent.click(screen.getByLabelText('현재 위치 실거래가 보기'));
    fireEvent.click(screen.getByLabelText('주소 또는 아파트 이름으로 실거래가 보기'));
    expect(props.onOpenTrades).toHaveBeenCalledTimes(1);
    expect(props.onOpenAddressTrades).toHaveBeenCalledTimes(1);
  });
});
