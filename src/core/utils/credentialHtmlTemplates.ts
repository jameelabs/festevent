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

export function buildCertificatePrintHtml(
  records: CertificateRecord[],
  options: {
    festivalName: string;
    subtitle: string;
    template: CertificateTemplateId;
    signatoryLeft: string;
    signatoryRight: string;
    issueDate: string;
    origin?: string;
  },
): string {
  const theme = TEMPLATE_THEMES[options.template] || TEMPLATE_THEMES.classic_gold;
  const pages = records
    .map((rec) => {
      const verifyUrl = buildVerifyUrl('certificate', rec.id, options.origin);
      const qrSvg = renderInlineQrSvg(verifyUrl, 86);
      const certCode = `CERT-${rec.id.slice(0, 8).toUpperCase()}`;
      const isAchievement = rec.awardKind === 'achievement';
      const rankLabel = formatOrdinalRank(rec.rank);
      const gradeLabel = rec.grade ? `Grade ${rec.grade}` : '';
      const meritParts = [rankLabel, gradeLabel].filter(Boolean).join(' · ');

      return `
        <section class="cert-page">
          <div class="cert-frame">
            <div class="cert-inner">
              <div class="cert-top">
                <span class="cert-kicker">${escapeHtml(options.subtitle || 'OFFICIAL FESTIVAL CERTIFICATE')}</span>
                <h1 class="cert-festival">${escapeHtml(options.festivalName)}</h1>
                <div class="cert-title">${isAchievement ? 'CERTIFICATE OF ACHIEVEMENT' : 'CERTIFICATE OF PARTICIPATION'}</div>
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
                <div class="cert-qr-box">
                  ${qrSvg}
                  <div class="cert-code">${escapeHtml(certCode)}</div>
                  <div class="cert-verify-hint">Scan QR to Verify</div>
                </div>
                <div class="cert-sign">
                  <div class="sign-line"></div>
                  <div class="sign-label">${escapeHtml(options.signatoryRight || 'General Convener')}</div>
                  <div class="sign-date">${escapeHtml(options.issueDate)}</div>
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
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #fff; color: #0f172a; }
  .cert-page { width: 100%; min-height: 185mm; page-break-after: always; display: flex; align-items: stretch; }
  .cert-page:last-child { page-break-after: auto; }
  .cert-frame { width: 100%; border: 6px double ${theme.border}; padding: 14px; background: ${theme.softBg}; display: flex; }
  .cert-inner { width: 100%; border: 1.5px solid ${theme.border}; padding: 28px 42px; display: flex; flex-direction: column; justify-content: space-between; text-align: center; }
  .cert-kicker { display: inline-block; font-size: 11px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: ${theme.accent}; }
  .cert-festival { margin: 8px 0 4px; font-size: 30px; font-weight: 800; color: ${theme.headingColor}; letter-spacing: -0.02em; }
  .cert-title { display: inline-block; margin-top: 6px; padding: 6px 18px; border-radius: 999px; background: ${theme.accent}; color: #fff; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; }
  .cert-lead { margin: 18px 0 6px; font-size: 14px; color: #475569; }
  .cert-name { font-size: 34px; font-weight: 800; color: ${theme.headingColor}; border-bottom: 2px solid ${theme.border}; display: inline-block; padding: 4px 28px 6px; }
  .cert-meta { margin: 12px 0 10px; font-size: 14px; color: #334155; }
  .cert-statement { margin: 0 auto; max-width: 680px; font-size: 16px; line-height: 1.6; color: #1e293b; }
  .cert-footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-top: 24px; }
  .cert-sign { width: 210px; text-align: center; }
  .sign-line { border-top: 1.5px solid #475569; margin-bottom: 6px; }
  .sign-label { font-size: 13px; font-weight: 700; color: #0f172a; }
  .sign-date { font-size: 11px; color: #64748b; margin-top: 2px; }
  .cert-qr-box { text-align: center; }
  .cert-code { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; margin-top: 4px; color: #0f172a; }
  .cert-verify-hint { font-size: 9px; color: #64748b; }
</style>
</head>
<body>${pages}</body>
</html>`;
}

export function buildIdCardsPrintHtml(
  records: IdCardRecord[],
  options: {
    festivalName: string;
    subtitle: string;
    origin?: string;
  },
): string {
  const cards = records
    .map((card) => {
      const verifyUrl = buildVerifyUrl('id_card', card.id, options.origin);
      const qrSvg = renderInlineQrSvg(verifyUrl, 68);
      const accent = /^#[0-9a-fA-F]{3,8}$/.test(card.accentColor || '') ? card.accentColor! : '#0B70B8';
      return `
        <article class="id-card">
          <div class="id-band" style="background:${escapeHtml(accent)};">
            <div class="id-fest">${escapeHtml(options.festivalName)}</div>
            <div class="id-sub">${escapeHtml(options.subtitle || 'OFFICIAL PASS')}</div>
          </div>
          <div class="id-body">
            <div class="id-role-row">
              <span class="id-role">${escapeHtml(card.roleLabel)}</span>
              ${card.categoryCode ? `<span class="id-cat">${escapeHtml(card.categoryCode.toUpperCase())}</span>` : ''}
            </div>
            <div class="id-name">${escapeHtml(card.fullName)}</div>
            <div class="id-org">${escapeHtml(card.organisationName || 'Official Delegate')}</div>
            <div class="id-bottom">
              <div class="id-code-wrap">
                <div class="id-code-label">CHEST / PASS NO</div>
                <div class="id-code">${escapeHtml(card.codeNumber || card.id.slice(0, 6).toUpperCase())}</div>
              </div>
              <div class="id-qr">${qrSvg}</div>
            </div>
          </div>
        </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(options.festivalName)} — ID Cards</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #fff; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10mm; }
  .id-card { border: 1.5px solid #cbd5e1; border-radius: 12px; overflow: hidden; break-inside: avoid; min-height: 62mm; display: flex; flex-direction: column; }
  .id-band { color: #fff; padding: 10px 14px; }
  .id-fest { font-size: 13px; font-weight: 800; letter-spacing: -0.01em; }
  .id-sub { font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.88; margin-top: 2px; }
  .id-body { padding: 12px 14px; display: flex; flex-direction: column; flex: 1; justify-content: space-between; }
  .id-role-row { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px; }
  .id-role { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; background: #f1f5f9; color: #0f172a; padding: 3px 8px; border-radius: 999px; }
  .id-cat { font-size: 10px; font-weight: 800; color: #047857; background: #ecfdf5; padding: 3px 8px; border-radius: 6px; }
  .id-name { font-size: 17px; font-weight: 800; line-height: 1.2; color: #0f172a; }
  .id-org { font-size: 12px; color: #475569; margin-top: 3px; }
  .id-bottom { display: flex; align-items: flex-end; justify-content: space-between; margin-top: 10px; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
  .id-code-label { font-size: 8.5px; font-weight: 700; letter-spacing: 0.1em; color: #64748b; }
  .id-code { font-size: 20px; font-weight: 800; letter-spacing: 0.02em; color: #0f172a; }
  .id-qr { line-height: 0; }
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
