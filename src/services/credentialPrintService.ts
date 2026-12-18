import { Platform } from 'react-native';
import * as Print from 'expo-print';

export {
  buildCertificatePrintHtml,
  buildIdCardsPrintHtml,
  buildVerifyUrl,
  escapeHtml,
  formatOrdinalRank,
  getPublicOrigin,
  renderInlineQrSvg,
  sanitizeCssColor,
  sanitizeSafeImageSrc,
  type CertificateBorderStyle,
  type CertificateDesignOptions,
  type CertificateFontStyle,
  type CertificateRecord,
  type CertificateTemplateId,
  type IdCardDesignOptions,
  type IdCardLayoutStyle,
  type IdCardRecord,
} from '@/core/utils/credentialHtmlTemplates';

export function downloadHtmlDocument(html: string, filename: string): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'document.html';
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName.endsWith('.html') ? safeName : `${safeName}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function printHtmlDocument(html: string): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      throw new Error('Unable to initialize print preview in this browser.');
    }
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();
    await new Promise((resolve) => setTimeout(resolve, 250));
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
    return;
  }

  await Print.printAsync({ html });
}
