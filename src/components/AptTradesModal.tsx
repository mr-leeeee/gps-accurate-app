import React, { useState } from 'react';
import { X, Building2, Search, MapPin } from 'lucide-react';
import type { SavedPlace } from '../types/location';
import { fetchAptTrades, type AptTrade } from '../services/aptTradesService';

interface AptTradesModalProps {
  place: SavedPlace | null;
  isOpen: boolean;
  onClose: () => void;
}

function lastMonth(): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const AptTradesModal: React.FC<AptTradesModalProps> = ({ place, isOpen, onClose }) => {
  const [ym, setYm] = useState(lastMonth);
  const [result, setResult] = useState<{ items: AptTrade[]; regionName: string; regionCode: string } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen || !place) return null;

  const handleSearch = async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await fetchAptTrades(place.latitude, place.longitude, ym.trim()));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : '실거래가를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-slate-900 border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl text-slate-100 max-h-[88vh] flex flex-col">
        <div className="flex items-start justify-between pb-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">아파트 실거래가</h3>
              <p className="text-xs text-slate-400 truncate max-w-[240px]">{place.customName}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="실거래가 닫기" className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-3 p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60 shrink-0">
          <p className="text-[11px] text-slate-400 flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            {place.originalAddress}
          </p>
          {result && (
            <p className="text-[11px] text-emerald-300 mt-1 font-semibold">
              조회 지역: {result.regionName || '지역 정보 없음'} ({result.regionCode})
            </p>
          )}
        </div>

        <div className="mt-3 flex gap-2 shrink-0">
          <label className="flex-1 text-xs text-slate-400">
            거래 연월
            <input
              aria-label="거래 연월"
              inputMode="numeric"
              value={ym}
              onChange={(e) => setYm(e.target.value)}
              placeholder="YYYYMM"
              className="mt-1 w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>
          <button
            onClick={handleSearch}
            disabled={loading}
            className="self-end w-32 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            {loading ? '조회 중...' : '조회'}
          </button>
        </div>

        {error && <p role="alert" className="mt-3 text-xs text-rose-400 shrink-0">{error}</p>}

        <div className="mt-3 overflow-y-auto flex-1 min-h-0">
          {result && result.items.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-6">해당 월의 실거래가가 없습니다.</p>
          )}
          {result && result.items.length > 0 && (
            <>
              <p className="text-xs text-slate-400 mb-2">총 {result.items.length}건</p>
              <ul className="space-y-1.5" aria-label="실거래가 목록">
                {result.items.map((item, i) => (
                  <li key={`${item.name}-${item.floor}-${i}`} className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-100 truncate">{item.name}</span>
                      <span className="text-sm font-bold text-emerald-400 shrink-0">
                        {item.amount === null ? '-' : `${item.amount.toLocaleString('ko-KR')}만원`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {item.district} · {item.date || '날짜 없음'} · {item.floor ?? '-'}층 · {item.area === null ? '-' : `${item.area}㎡`}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
