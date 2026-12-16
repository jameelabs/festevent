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
  type CertificateRecord,
  type CertificateTemplateId,
  type IdCardRecord,
} from '@/core/utils/credentialHtmlTemplates';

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
