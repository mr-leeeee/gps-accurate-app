import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  copyLocationText, 
  shareLocation, 
  navigateTo, 
  openRealdex, 
  openRealdexWithAddress,
  extractRealdexAddress 
} from './navigationService';

const mockTarget = {
  name: '테스트 장소',
  latitude: 37.50005,
  longitude: 127.0365,
  address: '서울특별시 강남구 테헤란로 152',
};

describe('navigationService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('copyLocationText 성공 시 true 반환', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });

    const result = await copyLocationText(mockTarget);
    expect(result).toBe(true);
  });

  it('copyLocationText 실패 시 false 반환', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('fail')),
      },
    });

    const result = await copyLocationText(mockTarget);
    expect(result).toBe(false);
  });

  it('shareLocation - navigator.share 미지원 시 클립보드 복사로 대체', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      share: undefined,
    });

    const result = await shareLocation(mockTarget);
    expect(result).toBe(true);
  });

  it('shareLocation - AbortError 시 false 반환', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(abortError),
      canShare: vi.fn().mockReturnValue(true),
    });

    const result = await shareLocation(mockTarget);
    expect(result).toBe(false);
  });

  it('navigateTo - kakao 호출 시 에러 없음', () => {
    vi.stubGlobal('window', { open: vi.fn(), location: { href: '' } });
    expect(() => navigateTo('kakao', mockTarget)).not.toThrow();
  });

  it('openRealdex - vshot 게이트와 좌표를 담은 URL을 연다', () => {
    const open = vi.fn();
    vi.stubGlobal('window', { open });

    openRealdex(mockTarget);

    expect(open).toHaveBeenCalledWith(
      'https://realdex.kr/map.html?vshot=1&vla=37.50005&vlo=127.0365&vz=16',
      '_blank'
    );
  });

  it('openRealdexWithAddress - Realdex용 주소를 먼저 복사한 뒤 지도를 열고 true 반환', async () => {
    const order: string[] = [];
    const writeText = vi.fn().mockImplementation(async () => {
      order.push('copy');
    });
    const open = vi.fn().mockImplementation(() => {
      order.push('open');
    });
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('window', { open });

    const result = await openRealdexWithAddress(mockTarget);

    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledWith('강남구 테헤란로 152');
    expect(order).toEqual(['copy', 'open']);
  });

  it('openRealdexWithAddress - 복사 실패 시에도 지도는 열고 false 반환', async () => {
    const open = vi.fn();
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    vi.stubGlobal('window', { open });

    const result = await openRealdexWithAddress(mockTarget);

    expect(result).toBe(false);
    expect(open).toHaveBeenCalled();
  });

  it('openRealdexWithAddress - 주소가 없으면 복사 없이 지도를 연다', async () => {
    const writeText = vi.fn();
    const open = vi.fn();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('window', { open });

    const result = await openRealdexWithAddress({
      ...mockTarget,
      address: undefined,
    });

    expect(result).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalled();
  });
});

describe('extractRealdexAddress', () => {
  it('행정구역을 제거하고 동+도로명만 남긴다', () => {
    expect(extractRealdexAddress('인천광역시 서구 검단동 검단로744번1길'))
      .toBe('검단동 검단로744번1길');
  });

  it('시/구/군이 없고 동+도로명만 있으면 그대로 반환', () => {
    expect(extractRealdexAddress('검단동 검단로744번1길'))
      .toBe('검단동 검단로744번1길');
  });

  it('동이 없고 구만 있으면 구+도로명 반환', () => {
    expect(extractRealdexAddress('강남구 테헤란로 152'))
      .toBe('강남구 테헤란로 152');
  });

  it('시/구/군도 없으면 도로명부터', () => {
    expect(extractRealdexAddress('테헤란로 152'))
      .toBe('테헤란로 152');
  });

  it('도로명이 없으면 뒤쪽 2토큰 폴백', () => {
    expect(extractRealdexAddress('서울특별시 강남구 역삼동'))
      .toBe('강남구 역삼동');
  });

  it('빈 문자열은 빈 문자열 반환', () => {
    expect(extractRealdexAddress('')).toBe('');
    expect(extractRealdexAddress('   ')).toBe('');
  });
});