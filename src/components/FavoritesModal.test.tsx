import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FavoritesModal } from './FavoritesModal';
import type { SavedPlace } from '../types/location';

const favorite: SavedPlace = {
  id: 'place-1',
  customName: '우리집 주차장',
  originalAddress: '인천광역시 서구 검단동 검단로744번1길',
  latitude: 37.6,
  longitude: 126.7,
  accuracy: 4.2,
  altitude: null,
  timestamp: Date.now(),
  isFavorite: true,
};

const candidate: SavedPlace = {
  ...favorite,
  id: 'place-2',
  customName: '판교 사무실',
  isFavorite: false,
};

const defaultProps = {
  isOpen: true,
  places: [favorite, candidate],
  onClose: vi.fn(),
  onNavigate: vi.fn(),
  onToggleFavorite: vi.fn(),
};

describe('FavoritesModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('즐겨찾기 장소만 버튼으로 보여주고 누르면 네비로 연결한다', () => {
    render(<FavoritesModal {...defaultProps} />);

    expect(screen.getByRole('button', { name: '우리집 주차장 길안내' })).toBeDefined();
    expect(screen.queryByRole('button', { name: '판교 사무실 길안내' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '우리집 주차장 길안내' }));
    expect(defaultProps.onNavigate).toHaveBeenCalledWith(favorite);
  });

  it('편집 모드의 ✕는 즐겨찾기만 해제하고 장소 자체는 남긴다', () => {
    render(<FavoritesModal {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: '편집' }));
    fireEvent.click(screen.getByRole('button', { name: '우리집 주차장 즐겨찾기 해제' }));

    expect(defaultProps.onToggleFavorite).toHaveBeenCalledWith('place-1');
  });

  it('닫았다가 다시 열면 편집 모드가 초기화된다', () => {
    const { rerender } = render(<FavoritesModal {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: '편집' }));
    expect(screen.getByRole('button', { name: '완료' })).toBeDefined();

    rerender(<FavoritesModal {...defaultProps} isOpen={false} />);
    rerender(<FavoritesModal {...defaultProps} />);

    expect(screen.getByRole('button', { name: '편집' })).toBeDefined();
  });

  it('+ 버튼으로 저장된 장소를 즐겨찾기에 추가한다', () => {
    render(<FavoritesModal {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: '즐겨찾기 추가' }));
    fireEvent.click(screen.getByRole('button', { name: '판교 사무실 즐겨찾기에 추가' }));

    expect(defaultProps.onToggleFavorite).toHaveBeenCalledWith('place-2');
  });
});
