import React, { useEffect, useState } from 'react';
import { X, Plus } from 'lucide-react';
import type { SavedPlace } from '../types/location';

interface FavoritesModalProps {
  isOpen: boolean;
  places: SavedPlace[];
  onClose: () => void;
  onNavigate: (place: SavedPlace) => void;
  onToggleFavorite: (id: string) => void;
}

export const FavoritesModal: React.FC<FavoritesModalProps> = ({
  isOpen,
  places,
  onClose,
  onNavigate,
  onToggleFavorite,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  // 다시 열 때 편집/추가 모드가 남아 있지 않도록 초기화
  useEffect(() => {
    if (!isOpen) return;
    setIsEditing(false);
    setIsAdding(false);
  }, [isOpen]);

  // 열기 전 포커스로 복귀
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isAdding) setIsAdding(false);
      else if (isEditing) setIsEditing(false);
      else onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isAdding, isEditing, onClose]);

  if (!isOpen) return null;

  const favorites = places.filter((place) => place.isFavorite);
  const candidates = places.filter((place) => !place.isFavorite);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="내 장소"
      className="fixed inset-0 z-[1000] bg-slate-950 flex flex-col p-4 sm:p-6 animate-fade-in"
    >
      <header className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800 shrink-0">
        <div>
          <h3 className="text-lg font-extrabold text-white">내 장소</h3>
          <p className="text-[11px] text-slate-400">즐겨찾는 장소 {favorites.length}개</p>
        </div>
        <div className="flex items-center gap-2">
          {!isAdding && (
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              aria-pressed={isEditing}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                isEditing
                  ? 'bg-blue-600 text-white border-blue-500'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              {isEditing ? '완료' : '편집'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="내 장소 닫기"
            className="w-10 h-10 rounded-xl bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center transition focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto py-4">
        {isAdding ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-400">추가할 장소 선택</p>
            {candidates.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                추가할 수 있는 장소가 없습니다. 먼저 장소를 저장해 주세요.
              </p>
            ) : (
              candidates.map((place) => (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => onToggleFavorite(place.id)}
                  aria-label={`${place.customName} 즐겨찾기에 추가`}
                  className="w-full min-h-[56px] flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 hover:border-blue-500 text-left transition active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <Plus className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-100">
                    {place.customName}
                  </span>
                </button>
              ))
            )}
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-blue-300"
            >
              완료
            </button>
          </div>
        ) : (
          <>
            {favorites.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">
                즐겨찾는 장소가 없습니다. 아래 [+] 버튼으로 추가하세요.
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 content-start">
              {favorites.map((place) => (
                <div key={place.id} className="relative">
                  <button
                    type="button"
                    disabled={isEditing}
                    onClick={() => onNavigate(place)}
                    aria-label={`${place.customName} 길안내`}
                    className="w-full min-h-[104px] px-3 py-5 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 hover:border-blue-500 text-white text-lg font-extrabold text-center break-words shadow-md transition active:scale-[0.97] disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {place.customName}
                  </button>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(place.id)}
                      aria-label={`${place.customName} 즐겨찾기 해제`}
                      className="absolute -top-2 -right-2 z-10 w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg border-2 border-slate-950 hover:bg-rose-500 transition focus:outline-none focus:ring-2 focus:ring-rose-400"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setIsAdding(true)}
                  aria-label="즐겨찾기 추가"
                  className="min-h-[104px] rounded-2xl border-2 border-dashed border-slate-700 text-slate-400 hover:border-blue-500 hover:text-blue-300 flex flex-col items-center justify-center gap-2 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <Plus className="w-7 h-7" aria-hidden="true" />
                  <span className="text-sm font-bold">추가</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
