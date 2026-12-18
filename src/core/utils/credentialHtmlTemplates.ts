// Pure HTML/QR template builders for QR Certificates, ID Cards, and Ready-to-Go Festival Forms.
// Kept framework-agnostic so unit tests can verify XSS escaping and QR generation directly in Node.

// eslint-disable-next-line @typescript-eslint/no-require-imports
const QRCodeLib = require('qrcode') as {
  create?: (
    text: string,
    opts?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' },
  ) => { modules?: { size: number; data: Uint8Array } };
};

export type CertificateTemplateId = 'classic_gold' | 'modern_emerald' | 'minimal_slate';

export interface CertificateRecord {
  id: string;
  participantName: string;
  chestNumber: string;
  organisationName: string;
  categoryCode: string;
  itemName: string;
  awardKind: 'achievement' | 'participation';
  rank?: number | null;
  grade?: string | null;
  points?: number | null;
}

export interface IdCardRecord {
  id: string;
  fullName: string;
  codeNumber: string;
  roleLabel: string;
  organisationName: string;
  categoryCode: string;
  accentColor?: string;
}

export type ReadyFormId =
  | 'registration_form'
  | 'substitution_form'
  | 'judge_mark_sheet'
  | 'appeal_form'
  | 'stage_call_sheet';

export interface ReadyFormDefinition {
  id: ReadyFormId;
  title: string;
  subtitle: string;
  category: string;
}

export const READY_FESTIVAL_FORMS: ReadyFormDefinition[] = [
  {
    id: 'registration_form',
    title: 'Candidate Registration Form',
    subtitle: 'Printable blank registration sheet for teams collecting student entries offline.',
    category: 'Registration',
  },
  {
    id: 'substitution_form',
    title: 'Participant Substitution Form',
    subtitle: 'Official authorization slip for replacing an injured or absent participant.',
    category: 'Registration',
  },
  {
    id: 'judge_mark_sheet',
    title: 'Judge Code-Letter Mark Sheet',
    subtitle: 'Backup physical scoring grid with Code Letter, Criteria, Total, and Jury Signature.',
    category: 'Judging',
  },
  {
    id: 'appeal_form',
    title: 'Formal Appeal Application Form',
    subtitle: 'Printable appeal filing form with receipt number, grievance box, and committee decision area.',
    category: 'Operations',
  },
  {
    id: 'stage_call_sheet',
    title: 'Stage Reporting & Call Sheet',
    subtitle: 'Green-room check-in and reporting sheet for stage managers and announcers.',
    category: 'Scheduling',
  },
];

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getPublicOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://festevent.pages.dev';
}

export function buildVerifyUrl(type: 'certificate' | 'id_card', id: string, origin?: string): string {
  const base = (origin || getPublicOrigin()).replace(/\/+$/, '');
  return `${base}/verify?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`;
}

export function renderInlineQrSvg(text: string, size = 84): string {
  try {
    const qr = QRCodeLib?.create?.(text, { errorCorrectionLevel: 'M' });
    if (!qr?.modules) return '';
    const count: number = qr.modules.size;
    const data: Uint8Array = qr.modules.data;
    const margin = 2;
    const viewSize = count + margin * 2;
    let paths = '';
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (data[r * count + c]) {
          paths += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges"><rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/><path d="${paths}" fill="#111827"/></svg>`;
  } catch {
    return `<div style="width:${size}px;height:${size}px;border:1px solid #cbd5e1;display:flex;align-items:center;justify-content:center;font-size:9px;color:#475569;">QR</div>`;
  }
}

export function formatOrdinalRank(rank?: number | null): string {
  if (!rank || rank <= 0) return '';
  if (rank === 1) return '1st Place';
  if (rank === 2) return '2nd Place';
  if (rank === 3) return '3rd Place';
  return `${rank}th Place`;
}

export type CertificateBorderStyle = 'double' | 'solid' | 'minimal' | 'none';
export type CertificateFontStyle = 'classic' | 'modern' | 'editorial';
export type IdCardLayoutStyle = 'classic_band' | 'lanyard_portrait' | 'minimal_split';

export function sanitizeCssColor(value: string | undefined | null, fallback: string): string {
  const cleaned = String(value ?? '').trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

export function sanitizeSafeImageSrc(value: string | undefined | null): string | null {
  const cleaned = String(value ?? '').trim();
  if (!cleaned) return null;
  if (/[\s"'()<>\\]/.test(cleaned)) return null;
  if (/^https?:\/\/[^\s"'()<>\\]+$/i.test(cleaned)) {
    return cleaned;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(cleaned)) {
    return cleaned;
  }
  return null;
}

const TEMPLATE_THEMES: Record<
  CertificateTemplateId,
  { border: string; accent: string; softBg: string; headingColor: string }
> = {
  classic_gold: {
    border: '#B4832C',
    accent: '#9A6B19',
    softBg: '#FFFDF7',
    headingColor: '#1F2937',
  },
  modern_emerald: {
    border: '#047857',
    accent: '#065F46',
    softBg: '#F4FBF8',
    headingColor: '#0F172A',
  },
  minimal_slate: {
    border: '#1E293B',
    accent: '#0B70B8',
    softBg: '#FFFFFF',
    headingColor: '#0F172A',
  },
};

export interface CertificateDesignOptions {
  festivalName: string;
  subtitle: string;
  template: CertificateTemplateId;
  signatoryLeft: string;
  signatoryRight: string;
  issueDate: string;
  origin?: string;
  accentColor?: string;
  surfaceColor?: string;
  textColor?: string;
  borderStyle?: CertificateBorderStyle;
  fontStyle?: CertificateFontStyle;
  backgroundImageUrl?: string | null;
  showQr?: boolean;
  showSeal?: boolean;
  showDate?: boolean;
  certificateHeading?: string;
}

export function buildCertificatePrintHtml(
  records: CertificateRecord[],
  options: CertificateDesignOptions,
): string {
  const baseTheme = TEMPLATE_THEMES[options.template] || TEMPLATE_THEMES.classic_gold;
  const accentColor = sanitizeCssColor(options.accentColor, baseTheme.accent);
  const borderColor = sanitizeCssColor(options.accentColor, baseTheme.border);
  const surfaceColor = sanitizeCssColor(options.surfaceColor, baseTheme.softBg);
  const textColor = sanitizeCssColor(options.textColor, baseTheme.headingColor);
  const borderStyle: CertificateBorderStyle = options.borderStyle ?? 'double';
  const fontStyle: CertificateFontStyle = options.fontStyle ?? 'classic';
  const safeBg = sanitizeSafeImageSrc(options.backgroundImageUrl);
  const showQr = options.showQr !== false;
  const showSeal = options.showSeal !== false;
  const showDate = options.showDate !== false;

  const fontFamily =
    fontStyle === 'classic'
      ? 'Georgia, "Times New Roman", serif'
      : fontStyle === 'editorial'
      ? '"Palatino Linotype", "Book Antiqua", Palatino, serif'
      : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const outerBorderCss =
    borderStyle === 'none'
      ? 'none'
      : borderStyle === 'minimal'
      ? `2px solid ${borderColor}`
      : borderStyle === 'solid'
      ? `8px solid ${borderColor}`
      : `6px double ${borderColor}`;

  const innerBorderCss =
    borderStyle === 'double'
      ? `1.5px solid ${borderColor}`
      : borderStyle === 'solid'
      ? `1px solid ${borderColor}55`
      : 'none';

  const pages = records
    .map((rec) => {
      const verifyUrl = buildVerifyUrl('certificate', rec.id, options.origin);
      const qrSvg = showQr ? renderInlineQrSvg(verifyUrl, 84) : '';
      const certCode = `CERT-${rec.id.slice(0, 8).toUpperCase()}`;
      const isAchievement = rec.awardKind === 'achievement';
      const rankLabel = formatOrdinalRank(rec.rank);
      const gradeLabel = rec.grade ? `Grade ${rec.grade}` : '';
      const meritParts = [rankLabel, gradeLabel].filter(Boolean).join(' · ');
      const headingLabel =
        options.certificateHeading?.trim() ||
        (isAchievement ? 'CERTIFICATE OF ACHIEVEMENT' : 'CERTIFICATE OF PARTICIPATION');

      return `
        <section class="cert-page">
          <div class="cert-frame">
            ${safeBg ? `<img class="cert-bg-img" src="${escapeHtml(safeBg)}" alt="" />` : ''}
            <div class="cert-inner">
              <div class="cert-top">
                <span class="cert-kicker">${escapeHtml(options.subtitle || 'OFFICIAL FESTIVAL CERTIFICATE')}</span>
                <h1 class="cert-festival">${escapeHtml(options.festivalName)}</h1>
                <div class="cert-title">${escapeHtml(headingLabel)}</div>
              </div>

              <div class="cert-body">
                <p class="cert-lead">This is proudly presented to</p>
                <div class="cert-name">${escapeHtml(rec.participantName)}</div>
                <p class="cert-meta">
                  ${rec.chestNumber ? `Chest No. <strong>${escapeHtml(rec.chestNumber)}</strong> · ` : ''}
                  ${rec.categoryCode ? `Category <strong>${escapeHtml(rec.categoryCode.toUpperCase())}</strong> · ` : ''}
                  Representing <strong>${escapeHtml(rec.organisationName || 'Independent')}</strong>
                </p>
                <p class="cert-statement">
                  ${
                    isAchievement
                      ? `for outstanding performance in <strong>${escapeHtml(rec.itemName)}</strong>${
                          meritParts ? ` securing <strong>${escapeHtml(meritParts)}</strong>.` : '.'
                        }`
                      : `for active participation in <strong>${escapeHtml(rec.itemName || options.festivalName)}</strong>.`
                  }
                </p>
              </div>

              <div class="cert-footer">
                <div class="cert-sign">
                  <div class="sign-line"></div>
                  <div class="sign-label">${escapeHtml(options.signatoryLeft || 'Festival Director')}</div>
                </div>
                <div class="cert-center-mark">
                  ${
                    showQr
                      ? `<div class="cert-qr-box">
                          ${qrSvg}
                          <div class="cert-code">${escapeHtml(certCode)}</div>
                          <div class="cert-verify-hint">Scan QR to Verify</div>
                        </div>`
                      : showSeal
                      ? `<div class="cert-seal"><div class="cert-seal-inner">OFFICIAL<br/>SEAL</div></div>`
                      : ''
                  }
                </div>
                <div class="cert-sign">
                  <div class="sign-line"></div>
                  <div class="sign-label">${escapeHtml(options.signatoryRight || 'General Convener')}</div>
                  ${showDate ? `<div class="sign-date">${escapeHtml(options.issueDate)}</div>` : ''}
                </div>
              </div>
            </div>
          </div>
        </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(options.festivalName)} — QR Certificates</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: ${fontFamily}; background: #fff; color: ${textColor}; }
  .cert-page { width: 100%; min-height: 185mm; page-break-after: always; display: flex; align-items: stretch; }
  .cert-page:last-child { page-break-after: auto; }
  .cert-frame { position: relative; overflow: hidden; width: 100%; border: ${outerBorderCss}; padding: 14px; background: ${surfaceColor}; display: flex; }
  .cert-bg-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.22; pointer-events: none; }
  .cert-inner { position: relative; z-index: 1; width: 100%; border: ${innerBorderCss}; padding: 28px 42px; display: flex; flex-direction: column; justify-content: space-between; text-align: center; }
  .cert-kicker { display: inline-block; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: ${accentColor}; }
  .cert-festival { margin: 8px 0 4px; font-size: 32px; font-weight: 800; color: ${textColor}; letter-spacing: -0.02em; }
  .cert-title { display: inline-block; margin-top: 8px; padding: 6px 20px; border-radius: 6px; background: ${accentColor}; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.16em; }
  .cert-lead { margin: 18px 0 6px; font-size: 14px; color: #475569; }
  .cert-name { font-size: 36px; font-weight: 800; color: ${textColor}; border-bottom: 2px solid ${accentColor}; display: inline-block; padding: 4px 28px 6px; }
  .cert-meta { margin: 12px 0 10px; font-size: 14px; color: #334155; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .cert-statement { margin: 0 auto; max-width: 680px; font-size: 16px; line-height: 1.65; color: ${textColor}; }
  .cert-footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-top: 24px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .cert-sign { width: 210px; text-align: center; }
  .sign-line { border-top: 1.5px solid #475569; margin-bottom: 6px; }
  .sign-label { font-size: 13px; font-weight: 700; color: ${textColor}; }
  .sign-date { font-size: 11px; color: #64748b; margin-top: 2px; }
  .cert-center-mark { display: flex; align-items: center; justify-content: center; }
  .cert-qr-box { text-align: center; background: #fff; padding: 6px; border-radius: 8px; border: 1px solid #e2e8f0; }
  .cert-code { font-size: 9.5px; font-weight: 700; letter-spacing: 0.08em; margin-top: 4px; color: #0f172a; }
  .cert-verify-hint { font-size: 8.5px; color: #64748b; }
  .cert-seal { width: 76px; height: 76px; border-radius: 999px; border: 3px double ${accentColor}; display: flex; align-items: center; justify-content: center; color: ${accentColor}; font-size: 9px; font-weight: 800; letter-spacing: 0.1em; }
  .cert-seal-inner { text-align: center; line-height: 1.3; }
</style>
</head>
<body>${pages}</body>
</html>`;
}

export interface IdCardDesignOptions {
  festivalName: string;
  subtitle: string;
  origin?: string;
  layout?: IdCardLayoutStyle;
  headerColor?: string;
  surfaceColor?: string;
  textColor?: string;
  backgroundImageUrl?: string | null;
  showQr?: boolean;
  showCategory?: boolean;
  showRoleBadge?: boolean;
}

export function buildIdCardsPrintHtml(
  records: IdCardRecord[],
  options: IdCardDesignOptions,
): string {
  const layout: IdCardLayoutStyle = options.layout ?? 'classic_band';
  const surfaceColor = sanitizeCssColor(options.surfaceColor, '#FFFFFF');
  const textColor = sanitizeCssColor(options.textColor, '#0F172A');
  const safeBg = sanitizeSafeImageSrc(options.backgroundImageUrl);
  const showQr = options.showQr !== false;
  const showCategory = options.showCategory !== false;
  const showRoleBadge = options.showRoleBadge !== false;
  const globalAccentOverride = options.headerColor ? sanitizeCssColor(options.headerColor, '') : '';

  const cards = records
    .map((card) => {
      const verifyUrl = buildVerifyUrl('id_card', card.id, options.origin);
      const qrSvg = showQr ? renderInlineQrSvg(verifyUrl, layout === 'lanyard_portrait' ? 74 : 66) : '';
      const accent =
        globalAccentOverride ||
        sanitizeCssColor(card.accentColor, '#0B70B8');

      if (layout === 'lanyard_portrait') {
        return `
          <article class="id-card id-card--portrait">
            ${safeBg ? `<img class="id-bg-img" src="${escapeHtml(safeBg)}" alt="" />` : ''}
            <div class="id-band id-band--portrait" style="background:${escapeHtml(accent)};">
              <div class="id-slot"></div>
              <div class="id-fest">${escapeHtml(options.festivalName)}</div>
              <div class="id-sub">${escapeHtml(options.subtitle || 'OFFICIAL PASS')}</div>
            </div>
            <div class="id-body id-body--portrait">
              <div class="id-top-meta">
                ${showRoleBadge ? `<span class="id-role" style="color:${escapeHtml(accent)};">${escapeHtml(card.roleLabel)}</span>` : ''}
                ${showCategory && card.categoryCode ? `<span class="id-cat">${escapeHtml(card.categoryCode.toUpperCase())}</span>` : ''}
              </div>
              <div class="id-name id-name--portrait">${escapeHtml(card.fullName)}</div>
              <div class="id-org">${escapeHtml(card.organisationName || 'Official Delegate')}</div>
              <div class="id-code-pill">
                <span class="id-code-label">PASS / CHEST NO</span>
                <span class="id-code">${escapeHtml(card.codeNumber || card.id.slice(0, 6).toUpperCase())}</span>
              </div>
              ${showQr ? `<div class="id-qr id-qr--center">${qrSvg}</div>` : ''}
            </div>
          </article>`;
      }

      if (layout === 'minimal_split') {
        return `
          <article class="id-card id-card--minimal">
            ${safeBg ? `<img class="id-bg-img" src="${escapeHtml(safeBg)}" alt="" />` : ''}
            <div class="id-minimal-top">
              <div>
                <div class="id-minimal-sub" style="color:${escapeHtml(accent)};">${escapeHtml(options.subtitle || 'OFFICIAL PASS')}</div>
                <div class="id-minimal-fest">${escapeHtml(options.festivalName)}</div>
              </div>
              ${showCategory && card.categoryCode ? `<span class="id-cat">${escapeHtml(card.categoryCode.toUpperCase())}</span>` : ''}
            </div>
            <div class="id-minimal-divider" style="background:${escapeHtml(accent)};"></div>
            <div class="id-body">
              ${showRoleBadge ? `<div class="id-role-inline">${escapeHtml(card.roleLabel)}</div>` : ''}
              <div class="id-name">${escapeHtml(card.fullName)}</div>
              <div class="id-org">${escapeHtml(card.organisationName || 'Official Delegate')}</div>
              <div class="id-bottom">
                <div class="id-code-wrap">
                  <div class="id-code-label">CHEST / PASS NO</div>
                  <div class="id-code">${escapeHtml(card.codeNumber || card.id.slice(0, 6).toUpperCase())}</div>
                </div>
                ${showQr ? `<div class="id-qr">${qrSvg}</div>` : ''}
              </div>
            </div>
          </article>`;
      }

      return `
        <article class="id-card">
          ${safeBg ? `<img class="id-bg-img" src="${escapeHtml(safeBg)}" alt="" />` : ''}
          <div class="id-band" style="background:${escapeHtml(accent)};">
            <div class="id-fest">${escapeHtml(options.festivalName)}</div>
            <div class="id-sub">${escapeHtml(options.subtitle || 'OFFICIAL PASS')}</div>
          </div>
          <div class="id-body">
            <div class="id-role-row">
              ${showRoleBadge ? `<span class="id-role">${escapeHtml(card.roleLabel)}</span>` : '<span></span>'}
              ${showCategory && card.categoryCode ? `<span class="id-cat">${escapeHtml(card.categoryCode.toUpperCase())}</span>` : ''}
            </div>
            <div class="id-name">${escapeHtml(card.fullName)}</div>
            <div class="id-org">${escapeHtml(card.organisationName || 'Official Delegate')}</div>
            <div class="id-bottom">
              <div class="id-code-wrap">
                <div class="id-code-label">CHEST / PASS NO</div>
                <div class="id-code">${escapeHtml(card.codeNumber || card.id.slice(0, 6).toUpperCase())}</div>
              </div>
              ${showQr ? `<div class="id-qr">${qrSvg}</div>` : ''}
            </div>
          </div>
        </article>`;
    })
    .join('\n');

  const gridColumns = layout === 'lanyard_portrait' ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(options.festivalName)} — ID Cards</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: ${textColor}; background: #fff; }
  .grid { display: grid; grid-template-columns: ${gridColumns}; gap: 8mm; }
  .id-card { position: relative; border: 1.5px solid #cbd5e1; border-radius: 12px; overflow: hidden; break-inside: avoid; min-height: 62mm; display: flex; flex-direction: column; background: ${surfaceColor}; }
  .id-card--portrait { min-height: 88mm; text-align: center; }
  .id-bg-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0.14; pointer-events: none; }
  .id-band { position: relative; z-index: 1; color: #fff; padding: 10px 14px; }
  .id-band--portrait { padding: 10px 12px 14px; }
  .id-slot { width: 32px; height: 6px; border-radius: 999px; background: rgba(255,255,255,0.45); margin: 0 auto 8px; }
  .id-fest { font-size: 13px; font-weight: 800; letter-spacing: -0.01em; }
  .id-sub { font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.9; margin-top: 2px; }
  .id-minimal-top { position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; padding: 12px 14px 8px; }
  .id-minimal-sub { font-size: 8.5px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
  .id-minimal-fest { font-size: 14px; font-weight: 800; color: ${textColor}; margin-top: 2px; }
  .id-minimal-divider { position: relative; z-index: 1; height: 3px; width: 100%; }
  .id-body { position: relative; z-index: 1; padding: 12px 14px; display: flex; flex-direction: column; flex: 1; justify-content: space-between; }
  .id-body--portrait { align-items: center; gap: 6px; padding: 12px; }
  .id-top-meta { display: flex; align-items: center; justify-content: center; gap: 6px; }
  .id-role-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px; }
  .id-role { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; background: #f1f5f9; color: #0f172a; padding: 3px 8px; border-radius: 6px; }
  .id-role-inline { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin-bottom: 3px; }
  .id-cat { font-size: 10px; font-weight: 800; color: #047857; background: #ecfdf5; padding: 3px 8px; border-radius: 6px; }
  .id-name { font-size: 17px; font-weight: 800; line-height: 1.2; color: ${textColor}; }
  .id-name--portrait { font-size: 16px; margin-top: 2px; }
  .id-org { font-size: 12px; color: #475569; margin-top: 3px; }
  .id-code-pill { margin-top: 6px; padding: 6px 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0; display: flex; flex-direction: column; align-items: center; }
  .id-bottom { display: flex; align-items: flex-end; justify-content: space-between; margin-top: 10px; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
  .id-code-label { font-size: 8px; font-weight: 700; letter-spacing: 0.1em; color: #64748b; }
  .id-code { font-size: 19px; font-weight: 800; letter-spacing: 0.02em; color: ${textColor}; font-variant-numeric: tabular-nums; }
  .id-qr { line-height: 0; background: #fff; padding: 3px; border-radius: 6px; border: 1px solid #e2e8f0; }
  .id-qr--center { margin-top: 6px; }
</style>
</head>
<body><div class="grid">${cards}</div></body>
</html>`;
}

export function buildReadyFestivalFormHtml(formId: ReadyFormId, festivalName: string): string {
  const safeFest = escapeHtml(festivalName || 'Festevent');
  let formTitle = 'Official Festival Form';
  let bodyHtml = '';

  if (formId === 'registration_form') {
    formTitle = 'CANDIDATE REGISTRATION FORM';
    bodyHtml = `
      <div class="meta-grid">
        <div><strong>Team / Unit Name:</strong> ___________________________</div>
        <div><strong>Team Leader Contact:</strong> _______________________</div>
      </div>
      <table>
        <thead><tr><th>Sl</th><th>Candidate Full Name</th><th>Category</th><th>Chest No.</th><th>Programmes (Max 5)</th></tr></thead>
        <tbody>${Array.from({ length: 14 }, (_, i) => `<tr><td>${i + 1}</td><td></td><td></td><td></td><td></td></tr>`).join('')}</tbody>
      </table>
      <div class="sig-row"><span>Team Leader Signature</span><span>Registration Desk Verification</span></div>`;
  } else if (formId === 'substitution_form') {
    formTitle = 'PARTICIPANT SUBSTITUTION REQUEST';
    bodyHtml = `
      <div class="box">
        <p><strong>Team / Unit:</strong> _______________________________________________________</p>
        <p><strong>Programme &amp; Category:</strong> ____________________________________________</p>
        <p><strong>Original Participant (Chest No.):</strong> ___________________________________</p>
        <p><strong>Replacement Participant (Chest No.):</strong> ________________________________</p>
        <p><strong>Reason for Substitution:</strong></p>
        <div class="lines"></div><div class="lines"></div>
      </div>
      <div class="sig-row"><span>Team Leader Signature</span><span>Stage Convener Approval</span></div>`;
  } else if (formId === 'judge_mark_sheet') {
    formTitle = 'JUDGE CODE-LETTER SCORE SHEET';
    bodyHtml = `
      <div class="meta-grid">
        <div><strong>Programme:</strong> _______________________</div>
        <div><strong>Category:</strong> ___________ &nbsp; <strong>Stage:</strong> ___________</div>
      </div>
      <table>
        <thead><tr><th>Code Letter</th><th>Criteria 1</th><th>Criteria 2</th><th>Criteria 3</th><th>Total (100)</th><th>Remarks</th></tr></thead>
        <tbody>${Array.from({ length: 16 }, (_, i) => `<tr><td>${String.fromCharCode(65 + i)}</td><td></td><td></td><td></td><td></td><td></td></tr>`).join('')}</tbody>
      </table>
      <div class="sig-row"><span>Judge Name &amp; Signature</span><span>Tabulation Officer Verification</span></div>`;
  } else if (formId === 'appeal_form') {
    formTitle = 'FORMAL JURY APPEAL APPLICATION';
    bodyHtml = `
      <div class="box">
        <p><strong>Appeal Ref / Fee Receipt No.:</strong> _______________________________________</p>
        <p><strong>Team / Unit:</strong> _______________________________________________________</p>
        <p><strong>Programme &amp; Category:</strong> ____________________________________________</p>
        <p><strong>Participant Name &amp; Chest No.:</strong> ______________________________________</p>
        <p><strong>Detailed Grounds for Appeal:</strong></p>
        <div class="lines"></div><div class="lines"></div><div class="lines"></div>
        <p><strong>Jury Committee Decision:</strong> [ ] Approved &nbsp;&nbsp; [ ] Rejected</p>
        <div class="lines"></div>
      </div>
      <div class="sig-row"><span>Appellant (Team Leader)</span><span>Appeal Committee Chairperson</span></div>`;
  } else {
    formTitle = 'STAGE REPORTING & CALL SHEET';
    bodyHtml = `
      <div class="meta-grid">
        <div><strong>Stage / Venue:</strong> ___________________</div>
        <div><strong>Programme &amp; Time:</strong> _________________________</div>
      </div>
      <table>
        <thead><tr><th>Sl</th><th>Chest No.</th><th>Candidate Name</th><th>Team / Unit</th><th>Code</th><th>Reported (✓)</th></tr></thead>
        <tbody>${Array.from({ length: 18 }, (_, i) => `<tr><td>${i + 1}</td><td></td><td></td><td></td><td></td><td></td></tr>`).join('')}</tbody>
      </table>
      <div class="sig-row"><span>Green Room Coordinator</span><span>Stage Manager</span></div>`;
  }

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>${escapeHtml(formTitle)} — ${safeFest}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; }
  .head { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
  .fest { font-size: 20px; font-weight: 800; }
  .title { font-size: 13px; font-weight: 700; letter-spacing: 0.14em; margin-top: 4px; color: #334155; }
  .meta-grid { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 14px; font-size: 12.5px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #475569; padding: 8px 6px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .box { border: 1px solid #475569; border-radius: 8px; padding: 16px; font-size: 13px; line-height: 2; }
  .lines { border-bottom: 1px solid #94a3b8; height: 26px; margin-bottom: 6px; }
  .sig-row { display: flex; justify-content: space-between; margin-top: 36px; font-size: 12px; font-weight: 700; }
  .sig-row span { border-top: 1px solid #0f172a; padding-top: 6px; min-width: 190px; text-align: center; }
</style></head>
<body>
  <div class="head"><div class="fest">${safeFest}</div><div class="title">${escapeHtml(formTitle)}</div></div>
  ${bodyHtml}
</body></html>`;
}
