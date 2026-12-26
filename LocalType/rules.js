// Match patterns use the host, not the port. Never retain a path or query string.
export function hostOf(url) {
  try {
    const { protocol, hostname: h } = new URL(url);
    if (protocol !== 'https:' || h.length > 253 || !/^[a-z0-9.-]+$/.test(h)) return '';
    if (h.split('.').some(s => !s || s.length > 63 || s.startsWith('-') || s.endsWith('-'))) return '';
    if (h === 'chromewebstore.google.com' || h === 'chrome.google.com') return '';
    return h;
  } catch { return ''; }
}
export function pattern(h) {
  if (!h || hostOf(`https://${h}/`) !== h) throw Error('対象外のサイトです。');
  return `https://${h}/*`;
}
export function family(name) {
  if (typeof name !== 'string' || !name.trim() || name.length > 256 || /[\x00-\x1f\x7f]/.test(name)) throw Error('書体を選んでください。');
  return '"' + name.replace(/[^a-zA-Z0-9 -]/gu, c => '\\' + c.codePointAt(0).toString(16) + ' ') + '"';
}
export function cssFor({font, weight, spacing}) {
  if (![0,400,500,600,700].includes(weight) || !Number.isInteger(spacing) || spacing < -2 || spacing > 10) throw Error('設定値が範囲外です。');
  return `html body :not(:where(svg,svg *,code,code *,pre,pre *,kbd,samp,math,math *,i,[class*="icon" i],[class*="symbol" i],[aria-hidden="true"],[role="img"],.ytp-caption-segment)), html body {
    font-family: ${family(font)}, sans-serif !important;
    ${weight ? `font-weight: ${weight} !important;` : ''}
    ${spacing ? `letter-spacing: ${(spacing/100).toFixed(2)}em !important;` : ''}
  }`;
}
