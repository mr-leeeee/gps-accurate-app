import React, { useEffect, useState } from 'react';
import { X, Building2, MapPin, CalendarRange } from 'lucide-react';
import { fetchAptTrades, fetchAptTradesPeriod, type AptTradesResult } from '../services/aptTradesService';
import { searchAndValidateAddress, type AddressSearchResult } from '../services/locationService';

export interface TradesPoint {
  latitude: number;
  longitude: number;
  address?: string;
}

interface AptTradesModalProps {
  isOpen: boolean;
  mode: 'current' | 'address' | 'map';
  location: TradesPoint | null;
  onClose: () => void;
}

function lastMonth(): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// YYYYMM ↔ input[type=month] 값(YYYY-MM)
const toMonthValue = (ym: string) => `${ym.slice(0, 4)}-${ym.slice(4, 6)}`;
const fromMonthValue = (v: string) => (v ? v.replace('-', '') : '');

export const AptTradesModal: React.FC<AptTradesModalProps> = ({ isOpen, mode, location, onClose }) => {
  const [ym, setYm] = useState(lastMonth());
  const [periodMode, setPeriodMode] = useState(false);
  const [fromYm, setFromYm] = useState(lastMonth());
  const [toYm, setToYm] = useState(lastMonth());
  const [address, setAddress] = useState('');
  const [addressLabel, setAddressLabel] = useState('');
  const [candidates, setCandidates] = useState<AddressSearchResult[]>([]);
  const [result, setResult] = useState<AptTradesResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // 좌표(현재/지도) 조회 — 기간 모드면 시작~끝, 아니면 단일 월
  useEffect(() => {
    if (!isOpen || mode === 'address' || !location) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setResult(null);
    const run = periodMode
      ? fetchAptTradesPeriod(location.latitude, location.longitude, fromYm, toYm)
      : fetchAptTrades(location.latitude, location.longitude, ym);
    run
      .then((r) => {
        if (!cancelled) setResult(r);
      })
      .catch((err: unknown) => !cancelled && setError(err instanceof Error ? err.message : '실거래가를 불러오지 못했습니다.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, location?.latitude, location?.longitude, ym, periodMode, fromYm, toYm]);

  if (!isOpen) return null;

  const handleAddressSearch = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    setCandidates([]);
    setAddressLabel('');
    try {
      const found = await searchAndValidateAddress(address.trim());
      if (found.length === 0) throw new Error('주소 또는 아파트 이름을 찾지 못했습니다.');
      setCandidates(found.slice(0, 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : '검색하지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handlePickCandidate = async (target: AddressSearchResult) => {
    setCandidates([]);
    setLoading(true);
    setError('');
    setAddressLabel(target.formattedAddress || target.displayName);
    try {
      setResult(
        periodMode
          ? await fetchAptTradesPeriod(target.latitude, target.longitude, fromYm, toYm)
          : await fetchAptTrades(target.latitude, target.longitude, ym)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '실거래가를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-slate-900 border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl text-slate-100 max-h-[88vh] flex flex-col">
        <div className="flex items-start justify-between pb-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white">아파트 실거래가</h3>
              <p className="text-xs text-slate-400 truncate max-w-[240px]">
                {mode === 'map'
                  ? '지도에서 선택한 위치'
                  : mode === 'current'
                    ? location?.address || '현재 위치'
                    : addressLabel || '주소로 조회'}
              </p>
            </div>
          </div>
          <button onClick={onClose} aria-label="실거래가 닫기" className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'address' && (
          <div className="mt-3 flex gap-2 shrink-0">
            <label className="flex-1 text-xs text-slate-400">
              주소 또는 아파트 이름
              <input
                aria-label="실거래가 조회 주소 또는 아파트 이름"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="예: 인왕산아이파크, 검단구 불로동"
                className="mt-1 w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </label>
            <button
              onClick={handleAddressSearch}
              disabled={loading}
              className="self-end w-24 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold transition"
            >
              {loading ? '검색 중' : '주소 검색'}
            </button>
          </div>
        )}

        {candidates.length > 0 && (
          <div className="mt-2 shrink-0" role="list" aria-label="검색 결과">
            {candidates.map((c, i) => (
              <button
                key={`${c.latitude}-${c.longitude}-${i}`}
                onClick={() => handlePickCandidate(c)}
                className="w-full mb-1 p-2 rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-slate-700/60 text-left text-xs text-slate-200 truncate"
              >
                {c.formattedAddress || c.displayName}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 shrink-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-400">{periodMode ? '거래 기간' : '거래 연월'}</span>
            <button
              onClick={() => setPeriodMode((p) => !p)}
              className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 transition"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              {periodMode ? '단일 월' : '기간 설정'}
            </button>
          </div>
          {periodMode ? (
            <div className="flex items-center gap-2">
              <input
                type="month"
                aria-label="검색 시작 월"
                value={toMonthValue(fromYm)}
                max={toMonthValue(toYm)}
                onChange={(e) => {
                  const v = fromMonthValue(e.target.value);
                  if (v) setFromYm(v);
                }}
                className="flex-1 min-w-0 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <span className="text-slate-500">~</span>
              <input
                type="month"
                aria-label="검색 종료 월"
                value={toMonthValue(toYm)}
                min={toMonthValue(fromYm)}
                onChange={(e) => {
                  const v = fromMonthValue(e.target.value);
                  if (v) setToYm(v);
                }}
                className="flex-1 min-w-0 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          ) : (
            <input
              type="month"
              aria-label="거래 연월"
              value={toMonthValue(ym)}
              onChange={(e) => {
                const v = fromMonthValue(e.target.value);
                if (v) setYm(v);
              }}
              className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          )}
          {loading && <span className="mt-1 inline-block text-[11px] text-emerald-300">조회 중...</span>}
        </div>

        {result && (
          <p className="mt-2 text-[11px] text-emerald-300 font-semibold shrink-0 flex items-center gap-1 flex-wrap">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            조회 지역: {result.regionName || '지역 정보 없음'} ({result.regionCode})
            {result.umdNm && <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-emerald-500/20 border border-emerald-500/30 rounded">법정동: {result.umdNm}</span>}
          </p>
        )}
        {error && <p role="alert" className="mt-2 text-xs text-rose-400 shrink-0">{error}</p>}

        <div className="mt-3 overflow-y-auto flex-1 min-h-0">
          {result && result.items.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-6">해당 기간의 실거래가가 없습니다.</p>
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