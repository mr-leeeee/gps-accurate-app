import React, { useState } from 'react';
import { X, Building2, Search } from 'lucide-react';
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
  const [lawdCd, setLawdCd] = useState('');
  const [ym, setYm] = useState(lastMonth);
  const [items, setItems] = useState<AptTrade[] | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen || !place) return null;

  const handleSearch = async () => {
    setLoading(true);
    setError('');
    try {
      setItems(await fetchAptTrades(lawdCd.trim(), ym.trim()));
    } catch (err) {
      setItems(null);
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

        <div className="mt-3 grid grid-cols-2 gap-2 shrink-0">
          <label className="text-xs text-slate-400">
            법정동 코드 (5자리)
            <input
              aria-label="법정동 코드"
              inputMode="numeric"
              value={lawdCd}
              onChange={(e) => setLawdCd(e.target.value)}
              placeholder="예: 11110"
              className="mt-1 w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>
          <label className="text-xs text-slate-400">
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
        </div>
        <button
          onClick={handleSearch}
          disabled={loading}
          className="mt-2 w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          {loading ? '조회 중...' : '실거래가 조회'}
        </button>
        <p className="mt-1.5 text-[11px] text-slate-500 shrink-0">
          종로구 11110 · 중구 11140 · 강남구 11680 · 서초구 11650 (공공데이터포털 법정동 코드)
        </p>

        {error && <p role="alert" className="mt-3 text-xs text-rose-400 shrink-0">{error}</p>}

        <div className="mt-3 overflow-y-auto flex-1 min-h-0">
          {items !== null && items.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-6">해당 월의 실거래가가 없습니다.</p>
          )}
          {items && items.length > 0 && (
            <>
              <p className="text-xs text-slate-400 mb-2">총 {items.length}건</p>
              <ul className="space-y-1.5" aria-label="실거래가 목록">
                {items.map((item, i) => (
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
