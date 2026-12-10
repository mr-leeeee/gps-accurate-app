// CP949 (EUC-KR extended) → UTF-8 디코더
// KS X 1001 (2350자) + 확장 한글 (11172자) 전체 지원

export function decodeCp949(base64: string): string {
  try {
    // base64 → Uint8Array
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    let result = '';
    for (let i = 0; i < bytes.length; i++) {
      const b1 = bytes[i];
      if (b1 < 0x80) {
        // ASCII
        result += String.fromCharCode(b1);
      } else if (i + 1 < bytes.length) {
        const b2 = bytes[i + 1];
        
        // CP949 한글 완성형 영역
        // KS X 1001: 0xB0-0xC8, 0xA1-0xFE (2350자)
        // 확장 한글: 0xC9-0xFD, 0xA1-0xFE (8822자)
        // 전체 11172자 = 0xAC00 ~ 0xD7A3
        if (b1 >= 0xb0 && b1 <= 0xfd && b2 >= 0xa1 && b2 <= 0xfe) {
          // 통합 공식: ((b1 - 0xb0) * 94 + (b2 - 0xa1)) + 0xac00
          // b1=0xb0~0xc8 -> 0xb0-0xc8 (KS X 1001)
          // b1=0xc9~0xfd -> 0xc9-0xfd (확장)
          const code = ((b1 - 0xb0) * 94 + (b2 - 0xa1)) + 0xac00;
          if (code <= 0xd7a3) { // 한글 유니코드 범위 내
            result += String.fromCharCode(code);
            i++;
            continue;
          }
        }
        
        // KS X 1001 특수문자 영역 (0xA1-0xFE, 0xA1-0xFE)
        if (b1 >= 0xa1 && b1 <= 0xfe && b2 >= 0xa1 && b2 <= 0xfe) {
          const key = (b1 << 8) | b2;
          result += CP949_SPECIAL_MAP[key] || '?';
          i++;
          continue;
        }
        
        // 그 외
        result += '?';
        i++;
      } else {
        result += '?';
      }
    }
    return result;
  } catch {
    return '';
  }
}

/** rawBase64 CP949 응답을 파싱해 정상적인 객체로 변환 */
export function parseCp949Response(base64: string): any {
  const decoded = decodeCp949(base64);
  try {
    return JSON.parse(decoded);
  } catch (e) {
    console.warn('[cp949Decoder] JSON parse failed:', e);
    console.warn('[cp949Decoder] Decoded preview:', decoded.substring(0, 500));
    return null;
  }
}

// CP949 특수문자 매핑 (KS X 1001 특수문자 영역 0xA1-0xFE, 0xA1-0xFE)
const CP949_SPECIAL_MAP: Record<number, string> = {
  // 기호/구두점 (0xA1A1~)
  0xa1a1: ' ', 0xa1a2: '。', 0xa1a3: '，', 0xa1a4: '．', 0xa1a5: '·',
  0xa1a6: '：', 0xa1a7: '；', 0xa1a8: '？', 0xa1a9: '！', 0xa1aa: '￮',
  0xa1b1: '￣', 0xa1b2: '～', 0xa1b3: '‘', 0xa1b4: '’', 0xa1b5: '“',
  0xa1b6: '”', 0xa1b7: '（', 0xa1b8: '）', 0xa1b9: '〔', 0xa1ba: '〕',
  0xa1bb: '〈', 0xa1bc: '〉', 0xa1bd: '《', 0xa1be: '》', 0xa1bf: '「',
  0xa1c0: '」', 0xa1c1: '【', 0xa1c2: '】', 0xa1c3: '±', 0xa1c4: '×',
  0xa1c5: '÷', 0xa1c6: '≠', 0xa1c7: '≤', 0xa1c8: '≥', 0xa1c9: '∞',
  0xa1d0: '￦', 0xa1d1: '＄', 0xa1d2: '￠', 0xa1d3: '￡', 0xa1d4: '％',
  0xa1e6: '°', 0xa1e7: '′', 0xa1e8: '″', 0xa1e9: '℃', 0xa1ea: 'Å',
  // 원/괄호 숫자 (0xA2A1~)
  0xa2a1: '①', 0xa2a2: '②', 0xa2a3: '③', 0xa2a4: '④', 0xa2a5: '⑤',
  0xa2a6: '⑥', 0xa2a7: '⑦', 0xa2a8: '⑧', 0xa2a9: '⑨', 0xa2aa: '⑩',
  0xa2b1: '⑪', 0xa2b2: '⑫', 0xa2b3: '⑬', 0xa2b4: '⑭', 0xa2b5: '⑮',
  0xa2b6: '⑯', 0xa2b7: '⑰', 0xa2b8: '⑱', 0xa2b9: '⑲', 0xa2ba: '⑳',
  0xa2c1: '㉠', 0xa2c2: '㉡', 0xa2c3: '㉢', 0xa2c4: '㉣', 0xa2c5: '㉤',
  0xa2c6: '㉥', 0xa2c7: '㉦', 0xa2c8: '㉧', 0xa2c9: '㉨', 0xa2ca: '㉩',
  0xa2cb: '㉪', 0xa2e1: '㈎', 0xa2e2: '㈏', 0xa2e3: '㈐', 0xa2e4: '㈑',
  0xa2e5: '㈒', 0xa2e6: '㈓', 0xa2e7: '㈔', 0xa2e8: '㈕', 0xa2e9: '㈖',
  0xa2ea: '㈗',
  // 한글 자모 (0xA3A1~)
  0xa3a1: 'ㄱ', 0xa3a2: 'ㄲ', 0xa3a3: 'ㄳ', 0xa3a4: 'ㄴ', 0xa3a5: 'ㄵ',
  0xa3a6: 'ㄶ', 0xa3a7: 'ㄷ', 0xa3a8: 'ㄸ', 0xa3a9: 'ㄹ', 0xa3aa: 'ㄺ',
  0xa3ab: 'ㄻ', 0xa3ac: 'ㄼ', 0xa3ad: 'ㄽ', 0xa3ae: 'ㄾ', 0xa3af: 'ㄿ',
  0xa3b0: 'ㅀ', 0xa3b1: 'ㅁ', 0xa3b2: 'ㅂ', 0xa3b3: 'ㅃ', 0xa3b4: 'ㅄ',
  0xa3b5: 'ㅅ', 0xa3b6: 'ㅆ', 0xa3b7: 'ㅇ', 0xa3b8: 'ㅈ', 0xa3b9: 'ㅉ',
  0xa3ba: 'ㅊ', 0xa3bb: 'ㅋ', 0xa3bc: 'ㅌ', 0xa3bd: 'ㅍ', 0xa3be: 'ㅎ',
  0xa3bf: 'ㅏ', 0xa3c0: 'ㅐ', 0xa3c1: 'ㅑ', 0xa3c2: 'ㅒ', 0xa3c3: 'ㅓ',
  0xa3c4: 'ㅔ', 0xa3c5: 'ㅕ', 0xa3c6: 'ㅖ', 0xa3c7: 'ㅗ', 0xa3c8: 'ㅘ',
  0xa3c9: 'ㅙ', 0xa3ca: 'ㅚ', 0xa3cb: 'ㅛ', 0xa3cc: 'ㅜ', 0xa3cd: 'ㅝ',
  0xa3ce: 'ㅞ', 0xa3cf: 'ㅟ', 0xa3d0: 'ㅠ', 0xa3d1: 'ㅡ', 0xa3d2: 'ㅢ', 0xa3d3: 'ㅣ',
};