import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';

export type InvoicePaperSize = 'a4' | 'a4_portrait' | '80mm' | '58mm';

export interface MeasuredBlockHeights {
  p1HeaderH: number;
  contHeaderH: number;
  tableTitleH: number;
  theadH: number;
  rowHeights: number[];
  totalsH: number;
  footerH: number;
}

export interface A4InvoicePagePlan {
  pageNumber: number;
  totalPages: number;
  showFullHeader: boolean;
  itemIndices: number[];
  showTableHeader: boolean;
  showTotals: boolean;
  showSettlementAndTerms: boolean;
}

export const A4_LANDSCAPE_STAGE_WIDTH_PX = 1077;
export const A4_LANDSCAPE_WIDTH_MM = 297;
export const A4_LANDSCAPE_HEIGHT_MM = 210;
export const A4_LANDSCAPE_MARGIN_MM = 6;
export const A4_USABLE_WIDTH_MM = A4_LANDSCAPE_WIDTH_MM - A4_LANDSCAPE_MARGIN_MM * 2; // 285mm
export const A4_USABLE_HEIGHT_MM = A4_LANDSCAPE_HEIGHT_MM - A4_LANDSCAPE_MARGIN_MM * 2; // 198mm

// Corresponding pixel height of 198mm at 1077px width = 748px; reserve 32px for padding & Page X of Y footer strip
export const A4_MAX_BODY_HEIGHT_PX = 716;

export const A4_PORTRAIT_STAGE_WIDTH_PX = 794;
export const A4_PORTRAIT_WIDTH_MM = 210;
export const A4_PORTRAIT_HEIGHT_MM = 297;
export const A4_PORTRAIT_MARGIN_MM = 6;
export const A4_PORTRAIT_USABLE_WIDTH_MM = A4_PORTRAIT_WIDTH_MM - A4_PORTRAIT_MARGIN_MM * 2; // 198mm
export const A4_PORTRAIT_USABLE_HEIGHT_MM = A4_PORTRAIT_HEIGHT_MM - A4_PORTRAIT_MARGIN_MM * 2; // 285mm

// Corresponding pixel height of 285mm at 794px width = 1142px; reserve ~67px for padding & Page X of Y footer strip
export const A4_PORTRAIT_MAX_BODY_HEIGHT_PX = 1075;

export const THERMAL_STAGE_CONFIG: Record<'80mm' | '58mm', { stageWidthPx: number; rollWidthMm: number; marginMm: number }> = {
  '80mm': { stageWidthPx: 302, rollWidthMm: 80, marginMm: 2 },
  '58mm': { stageWidthPx: 218, rollWidthMm: 58, marginMm: 1.5 },
};

export async function waitForFontsAndImages(rootEl: HTMLElement): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font-readiness errors on restricted engines
    }
  }

  const images = Array.from(rootEl.querySelectorAll('img'));
  await Promise.all(
    images.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 4000);
      });
    })
  );

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

export function planA4LandscapePages(
  heights: MeasuredBlockHeights,
  maxBodyHeightPx = A4_MAX_BODY_HEIGHT_PX
): A4InvoicePagePlan[] {
  const { p1HeaderH, contHeaderH, tableTitleH, theadH, rowHeights, totalsH, footerH } = heights;
  const pages: Array<Omit<A4InvoicePagePlan, 'pageNumber' | 'totalPages'>> = [];

  const totalItems = rowHeights.length;
  let currentUsed = p1HeaderH + tableTitleH + theadH;
  let currentItems: number[] = [];
  let isFirstPage = true;

  for (let i = 0; i < totalItems; i += 1) {
    const rh = Math.max(20, rowHeights[i] || 32);
    if (currentItems.length > 0 && currentUsed + rh > maxBodyHeightPx) {
      pages.push({
        showFullHeader: isFirstPage,
        itemIndices: currentItems,
        showTableHeader: true,
        showTotals: false,
        showSettlementAndTerms: false,
      });
      isFirstPage = false;
      currentItems = [i];
      currentUsed = contHeaderH + theadH + rh;
    } else {
      currentItems.push(i);
      currentUsed += rh;
    }
  }

  // Push last item page (or empty items table page if 0 items)
  pages.push({
    showFullHeader: isFirstPage,
    itemIndices: currentItems,
    showTableHeader: true,
    showTotals: false,
    showSettlementAndTerms: false,
  });

  // Decide where Totals row goes
  let lastIdx = pages.length - 1;
  if (currentUsed + totalsH <= maxBodyHeightPx) {
    pages[lastIdx].showTotals = true;
    currentUsed += totalsH;
  } else {
    pages.push({
      showFullHeader: false,
      itemIndices: [],
      showTableHeader: true,
      showTotals: true,
      showSettlementAndTerms: false,
    });
    lastIdx = pages.length - 1;
    currentUsed = contHeaderH + theadH + totalsH;
  }

  // Decide where Settlement + Terms + Signatures go (never split across pages)
  if (currentUsed + footerH <= maxBodyHeightPx) {
    pages[lastIdx].showSettlementAndTerms = true;
  } else {
    pages.push({
      showFullHeader: false,
      itemIndices: [],
      showTableHeader: false,
      showTotals: false,
      showSettlementAndTerms: true,
    });
  }

  const totalPages = pages.length;
  return pages.map((p, idx) => ({
    ...p,
    pageNumber: idx + 1,
    totalPages,
  }));
}

export async function exportRenderedInvoicePagesToPdf(params: {
  pageElements: HTMLElement[];
  paperSize: InvoicePaperSize;
  invoiceNo: string;
}): Promise<void> {
  const { pageElements, paperSize, invoiceNo } = params;
  if (pageElements.length === 0) {
    throw new Error('No rendered invoice pages found for PDF export');
  }

  const safeName = String(invoiceNo || 'INVOICE').replace(/[^A-Za-z0-9_-]/g, '_');

  if (paperSize === 'a4' || paperSize === 'a4_portrait') {
    const isPortrait = paperSize === 'a4_portrait';
    const orientation = isPortrait ? 'portrait' : 'landscape';
    const stageWidthPx = isPortrait ? A4_PORTRAIT_STAGE_WIDTH_PX : A4_LANDSCAPE_STAGE_WIDTH_PX;
    const marginMm = isPortrait ? A4_PORTRAIT_MARGIN_MM : A4_LANDSCAPE_MARGIN_MM;
    const usableWMm = isPortrait ? A4_PORTRAIT_USABLE_WIDTH_MM : A4_USABLE_WIDTH_MM;
    const usableHMm = isPortrait ? A4_PORTRAIT_USABLE_HEIGHT_MM : A4_USABLE_HEIGHT_MM;

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    for (let i = 0; i < pageElements.length; i += 1) {
      const el = pageElements[i];
      await waitForFontsAndImages(el);
      const canvas = await html2canvas(el, {
        scale: 2.4,
        backgroundColor: '#FFFFFF',
        useCORS: true,
        logging: false,
        windowWidth: stageWidthPx,
      });

      if (i > 0) {
        pdf.addPage('a4', orientation);
      }

      const imgData = canvas.toDataURL('image/png');
      const imgRatio = canvas.height / canvas.width;
      let drawW = usableWMm;
      let drawH = drawW * imgRatio;
      if (drawH > usableHMm) {
        drawH = usableHMm;
        drawW = drawH / imgRatio;
      }
      const xOffset = marginMm + (usableWMm - drawW) / 2;
      pdf.addImage(imgData, 'PNG', xOffset, marginMm, drawW, drawH, undefined, 'FAST');
    }

    pdf.save(`${safeName}${isPortrait ? '_Portrait' : ''}.pdf`);
    return;
  }

  // Thermal 80mm / 58mm single continuous roll PDF matching preview 1:1
  const thermalCfg = THERMAL_STAGE_CONFIG[paperSize];
  const el = pageElements[0];
  await waitForFontsAndImages(el);
  const canvas = await html2canvas(el, {
    scale: 2.5,
    backgroundColor: '#FFFFFF',
    useCORS: true,
    logging: false,
    windowWidth: thermalCfg.stageWidthPx,
  });

  const usableW = thermalCfg.rollWidthMm - thermalCfg.marginMm * 2;
  const contentH = (canvas.height / canvas.width) * usableW;
  const rollH = Math.max(80, Math.ceil(contentH + thermalCfg.marginMm * 2));

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [thermalCfg.rollWidthMm, rollH],
    compress: true,
  });

  const imgData = canvas.toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', thermalCfg.marginMm, thermalCfg.marginMm, usableW, contentH, undefined, 'FAST');
  pdf.save(`${safeName}_${paperSize}.pdf`);
}
