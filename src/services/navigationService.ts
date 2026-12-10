import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { logger } from '../utils/logger';

export type NavigationProvider = 'kakao' | 'naver' | 'tmap' | 'google';

interface NavigationTarget {
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
}

/**
 * 모바일 브라우저 및 스마트폰에서 딥링크(앱 스킴) 실행 시도 후 웹 폴백 연결
 */
function openWithFallback(appScheme: string, webFallback: string) {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (isMobile) {
    // 딥링크 실행 시도
    const startTime = Date.now();
    window.location.href = appScheme;

    // 앱이 미설치되어 안 열릴 경우 1.2초 후 웹 폴백 페이지로 전환
    setTimeout(() => {
      if (Date.now() - startTime < 1600) {
        window.open(webFallback, '_blank');
      }
    }, 1200);
  } else {
    // PC 웹 환경에서는 바로 새 탭으로 웹 길안내 열기
    window.open(webFallback, '_blank');
  }
}

/**
 * 카카오맵 길안내 실행
 */
export function openKakaoMap(target: NavigationTarget) {
  const encName = encodeURIComponent(target.name);
  const appScheme = `kakaomap://route?ep=${target.latitude},${target.longitude}&by=CAR`;
  const webUrl = `https://map.kakao.com/link/to/${encName},${target.latitude},${target.longitude}`;
  openWithFallback(appScheme, webUrl);
}

/**
 * 네이버 지도 길안내 실행
 */
export function openNaverMap(target: NavigationTarget) {
  const encName = encodeURIComponent(target.name);
  const appScheme = `nmap://route/car?dlat=${target.latitude}&dlng=${target.longitude}&dname=${encName}&appname=gps.smartapp`;
  const webUrl = `https://map.naver.com/v5/directions/-/-/${target.latitude},${target.longitude},${encName}/car`;
  openWithFallback(appScheme, webUrl);
}

/**
 * 티맵(TMAP) 길안내 실행
 */
export function openTMap(target: NavigationTarget) {
  const encName = encodeURIComponent(target.name);
  const appScheme = `tmap://route?rGoName=${encName}&rGoX=${target.longitude}&rGoY=${target.latitude}`;
  const webUrl = `https://tmap.co.kr`;
  openWithFallback(appScheme, webUrl);
}

/**
 * 1차 경유지 + 2차(최종) 목적지 다중 길안내 실행 (카카오맵 연동)
 */
export function openMultiStopNavigation(
  via: NavigationTarget,
  destination: NavigationTarget
) {
  const appScheme = `kakaomap://route?via=${via.latitude},${via.longitude}&ep=${destination.latitude},${destination.longitude}&by=CAR`;
  const encDest = encodeURIComponent(destination.name);
  const webUrl = `https://map.kakao.com/link/to/${encDest},${destination.latitude},${destination.longitude}`;
  openWithFallback(appScheme, webUrl);
}

/**
 * 구글 지도 길안내 실행
 */
export function openGoogleMap(target: NavigationTarget) {
  const url = `https://www.google.com/maps/dir/?api=1&destination=${target.latitude},${target.longitude}`;
  window.open(url, '_blank');
}

/**
 * Realdex 지도에서 현재 좌표 주변을 연다.
 *
 * Realdex(map.html)는 검색어를 URL로 받지 않고 전용 입력창으로 받으므로
 * `?addr=` 같은 파라미터는 서버가 무시한다. 대신 좌표를 넘기면 그 위치가
 * 중심이 되어 줌16으로 주변 단지 마커가 표시된다.
 *
 * `vshot=1`은 Realdex 측 게이트 파라미터다. 이 값이 없으면 좌표를 줘도
 * 지도가 이동하지 않아 반드시 함께 실어야 한다.
 */
export function openRealdex(target: NavigationTarget) {
  const webUrl =
    `https://realdex.kr/map.html?vshot=1` +
    `&vla=${target.latitude}&vlo=${target.longitude}&vz=16`;
  window.open(webUrl, '_blank');
}

/**
 * Realdex 검색에 적합한 주소 추출 (행정구역 제거, 도로명+번지 중심)
 * 예: "인천광역시 서구 검단동 검단로744번1길" → "검단동 검단로744번1길"
 */
function extractRealdexAddress(address: string): string {
  if (!address) return '';
  const parts = address.trim().split(/\s+/).filter(Boolean);
  // 동/읍/면 찾기
  const dongIdx = parts.findIndex(p => /[동읍면]$/.test(p));
  // 시/구/군 찾기
  const sigunguIdx = parts.findIndex(p => /[시구군]$/.test(p) && !/[도광역시]$/.test(p));
  // 로/길 찾기
  const roadIdx = parts.findIndex(p => /[로길]$/.test(p));

  // 도로명 다음 토큰이 번지(숫자+번지/호)면 포함할 끝 인덱스 계산
  const roadEndIdx = (roadIdx >= 0 && roadIdx + 1 < parts.length && /^\d+/.test(parts[roadIdx + 1]))
    ? roadIdx + 1
    : roadIdx;

  if (dongIdx >= 0 && roadIdx >= 0 && dongIdx < roadIdx) {
    // 동이 있고 도로명 뒤에 있으면 동부터 도로명(번지 포함)까지
    return parts.slice(dongIdx, roadEndIdx + 1).join(' ');
  }
  if (sigunguIdx >= 0 && roadIdx >= 0 && sigunguIdx < roadIdx) {
    // 동은 없지만 구/군이 있고 도로명 뒤에 있으면 구/군부터 도로명(번지 포함)까지
    return parts.slice(sigunguIdx, roadEndIdx + 1).join(' ');
  }
  if (roadIdx >= 0) {
    // 도로명(번지 포함)부터 끝까지
    return parts.slice(roadIdx, roadEndIdx + 1).join(' ');
  }
  // 폴백: 뒤쪽 2토큰
  return parts.slice(-2).join(' ');
}

/**
 * 주소를 클립보드에 넣고 Realdex 지도를 연다. 복사 성공 여부를 반환한다.
 *
 * 순서가 중요하다. 브라우저로 전환되면 원본 탭이 백그라운드로 내려가 클립보드
 * 쓰기가 거부될 수 있으므로, 열기 전에 복사를 끝내야 한다.
 */
export async function openRealdexWithAddress(target: NavigationTarget): Promise<boolean> {
  let copied = false;
  let copiedText = '';
  if (target.address) {
    try {
      const realdexAddress = extractRealdexAddress(target.address);
      copiedText = realdexAddress;
      await navigator.clipboard.writeText(realdexAddress);
      copied = true;
      logger.info('Realdex address copied', { original: target.address, copied: realdexAddress });
    } catch (err) {
      logger.warn('Failed to copy address for Realdex', err);
      // 폴백: document.execCommand 사용 시도
      try {
        const textarea = document.createElement('textarea');
        textarea.value = copiedText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const fallbackCopied = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (fallbackCopied) {
          copied = true;
          logger.info('Realdex address copied via fallback');
        }
      } catch (fallbackErr) {
        logger.warn('Fallback copy also failed', fallbackErr);
      }
    }
  }
  openRealdex(target);
  return copied;
}

export { extractRealdexAddress };

/**
 * 공급자에 따라 길안내 실행
 */
export function navigateTo(provider: NavigationProvider, target: NavigationTarget) {
  switch (provider) {
    case 'kakao':
      openKakaoMap(target);
      break;
    case 'naver':
      openNaverMap(target);
      break;
    case 'tmap':
      openTMap(target);
      break;
    case 'google':
      openGoogleMap(target);
      break;
  }
}

/**
 * 위치 정보를 클립보드에 포맷팅하여 복사
 */
export async function copyLocationText(place: NavigationTarget): Promise<boolean> {
  const kakaoLink = `https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${place.latitude},${place.longitude}`;
  const googleLink = `https://www.google.com/maps?q=${place.latitude},${place.longitude}`;

  const text = `📍 [정밀 위치 전달: ${place.name}]
• 주소: ${place.address || '주소 미확인'}
• 좌표: 위도 ${place.latitude.toFixed(6)}, 경도 ${place.longitude.toFixed(6)}
• 카카오맵 길안내: ${kakaoLink}
• 구글지도 위치: ${googleLink}`;

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    } else {
      // 대체 클립보드 복사
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      return true;
    }
  } catch (err) {
    logger.error('Failed to copy', err);
    return false;
  }
}

/** 사용자가 공유 시트를 닫으면 Share 플러그인이 이 메시지로 거부한다 */
const SHARE_CANCELED = 'Share canceled';

const isShareCanceled = (err: unknown): boolean =>
  err instanceof Error && err.message === SHARE_CANCELED;

/**
 * 스마트폰 시스템 공유 시트 (카카오톡, 문자, 인스타 등 타 앱 전달)
 *
 * Android WebView에는 navigator.share/canShare가 존재하지 않는다. 따라서 네이티브에서는
 * Capacitor Share 플러그인을 먼저 사용하고, 웹 브라우저에서만 Web Share API를 쓴다.
 */
export async function shareLocation(place: NavigationTarget): Promise<boolean> {
  const kakaoLink = `https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${place.latitude},${place.longitude}`;
  const title = `[위치 공유] ${place.name}`;
  const text = `📍 위치: ${place.name}\n주소: ${place.address || '위성 좌표'}\n좌표: (${place.latitude.toFixed(6)}, ${place.longitude.toFixed(6)})\n카카오맵: ${kakaoLink}`;

  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({ title, text, dialogTitle: '위치 공유' });
      return true;
    } catch (err) {
      if (isShareCanceled(err)) {
        return false;
      }
      logger.warn('Native share failed, falling back to clipboard', err);
      return copyLocationText(place);
    }
  }

  if (navigator.share) {
    try {
      await navigator.share({ title, text, url: kakaoLink });
      return true;
    } catch (e) {
      if (e instanceof Error && e.name !== 'AbortError') {
        logger.warn('Share error', e);
      }
      return false;
    }
  }

  return copyLocationText(place);
}
