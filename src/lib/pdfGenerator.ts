import { jsPDF } from 'jspdf';
import { amountInWordsINR } from './amountInWords';
import { formatCurrencyPlain, formatDateDisplay, safeImageSrc } from './format';
import type { Bill, CompanySettings, LorryReceipt } from '../types';

const PURPLE: [number, number, number] = [176, 22, 108]; // Magenta #B0166C
const ORANGE: [number, number, number] = [134, 25, 143]; // Deep Magenta-Plum #86198F
const NAVY: [number, number, number] = [31, 23, 34]; // Charcoal Plum #1F1722
const MUTED: [number, number, number] = [88, 74, 92]; // #584A5C
const BORDER: [number, number, number] = [180, 162, 173]; // #B4A2AD
const SOFT_BG: [number, number, number] = [252, 238, 245]; // Soft Magenta #FCEEF5
const LIGHT_GRAY: [number, number, number] = [250, 248, 249]; // Half White #FAF8F9

interface LoadedImage {
  dataUrl: string;
  format: 'PNG' | 'JPEG' | 'WEBP';
}

async function fetchImageAsDataUrl(url: string | undefined): Promise<LoadedImage | null> {
  const safe = safeImageSrc(url);
  if (!safe) return null;
  try {
    if (safe.startsWith('data:image/')) {
      const format = safe.includes('png') ? 'PNG' : safe.includes('webp') ? 'WEBP' : 'JPEG';
      return { dataUrl: safe, format };
    }
    const res = await fetch(safe);
    if (!res.ok) return null;
    const blob = await res.blob();
    const format: 'PNG' | 'JPEG' | 'WEBP' = blob.type.includes('png')
      ? 'PNG'
      : blob.type.includes('webp')
        ? 'WEBP'
        : 'JPEG';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { dataUrl, format };
  } catch {
    return null;
  }
}

function drawBox(doc: jsPDF, x: number, y: number, w: number, h: number, fill?: [number, number, number]) {
  if (fill) {
    doc.setFillColor(fill[0], fill[1], fill[2]);
    doc.rect(x, y, w, h, 'FD');
  } else {
    doc.rect(x, y, w, h, 'S');
  }
}

function labelText(doc: jsPDF, label: string, x: number, y: number) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(label.toUpperCase(), x, y);
}

function valueText(doc: jsPDF, val: string, x: number, y: number, maxW: number, size = 9, bold = false) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setFontSize(size);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  const lines = doc.splitTextToSize(val || '—', maxW);
  doc.text(lines, x, y);
  return lines.length;
}

export async function generateLRPdf(
  lr: LorryReceipt,
  settings: CompanySettings
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 10;
  const contentW = pageW - margin * 2; // 190mm

  const [logoImg, sigImg, stampImg] = await Promise.all([
    fetchImageAsDataUrl(settings.logo_url),
    fetchImageAsDataUrl(settings.signature_url),
    fetchImageAsDataUrl(settings.stamp_url),
  ]);

  let y = 10;

  // Outer frame
  doc.setDrawColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setLineWidth(0.5);
  doc.rect(margin, y, contentW, 272);

  // Accent top bar
  doc.setFillColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.rect(margin, y, contentW - 35, 3, 'F');
  doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.rect(margin + contentW - 35, y, 35, 3, 'F');
  y += 3;

  // Cancelled watermark if soft-cancelled
  if (lr.status === 'Cancelled') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(54);
    doc.setTextColor(254, 202, 202);
    doc.text('CANCELLED', pageW / 2, 160, { align: 'center', angle: 30 });
  }

  // Header band
  const headerH = 34;
  let textStartX = margin + 5;
  if (logoImg) {
    try {
      doc.addImage(logoImg.dataUrl, logoImg.format, margin + 4, y + 4, 26, 26, undefined, 'FAST');
      textStartX = margin + 34;
    } catch {
      textStartX = margin + 5;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.text((settings.company_name || 'Ammaiyappa Transport').toUpperCase(), textStartX, y + 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.text(settings.tagline || 'Fleet Owners & Transport Contractors', textStartX, y + 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const addrLines = doc.splitTextToSize(settings.address || '', contentW - (textStartX - margin) - 52);
  doc.text(addrLines.slice(0, 2), textStartX, y + 20);

  const contactParts: string[] = [];
  if (settings.phone) contactParts.push(`Ph: ${settings.phone}`);
  if (settings.email) contactParts.push(`Email: ${settings.email}`);
  if (contactParts.length) {
    doc.text(contactParts.join('  |  '), textStartX, y + 27);
  }
  if (settings.gst_number || settings.pan_number) {
    const taxParts: string[] = [];
    if (settings.gst_number) taxParts.push(`GSTIN: ${settings.gst_number}`);
    if (settings.pan_number) taxParts.push(`PAN: ${settings.pan_number}`);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(taxParts.join('  |  '), textStartX, y + 31.5);
  }

  // Right document title & LR Box
  const rightBoxX = margin + contentW - 48;
  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
  doc.setLineWidth(0.25);
  drawBox(doc, rightBoxX, y + 3, 44, 28, SOFT_BG);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.text('CONSIGNMENT NOTE', rightBoxX + 22, y + 8, { align: 'center' });
  doc.setFontSize(6.5);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text('LORRY RECEIPT (LR)', rightBoxX + 22, y + 12, { align: 'center' });

  doc.setDrawColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.line(rightBoxX + 3, y + 14.5, rightBoxX + 41, y + 14.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(lr.lr_number, rightBoxX + 22, y + 21.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(`Date: ${formatDateDisplay(lr.lr_date)}`, rightBoxX + 22, y + 27.5, { align: 'center' });

  y += headerH;
  doc.setDrawColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setLineWidth(0.4);
  doc.line(margin, y, margin + contentW, y);

  // Route & Risk Banner Strip
  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
  doc.setLineWidth(0.25);
  const stripH = 14;
  drawBox(doc, margin, y, 52, stripH, LIGHT_GRAY);
  labelText(doc, 'From', margin + 3, y + 4.5);
  valueText(doc, lr.from_location, margin + 3, y + 10.5, 46, 10, true);

  drawBox(doc, margin + 52, y, 52, stripH, LIGHT_GRAY);
  labelText(doc, 'To', margin + 55, y + 4.5);
  valueText(doc, lr.to_location, margin + 55, y + 10.5, 46, 10, true);

  drawBox(doc, margin + 104, y, 43, stripH, LIGHT_GRAY);
  labelText(doc, 'Risk Basis', margin + 107, y + 4.5);
  valueText(doc, lr.risk_type, margin + 107, y + 10.5, 37, 9, true);

  drawBox(doc, margin + 147, y, 43, stripH, SOFT_BG);
  labelText(doc, 'Payment Basis', margin + 150, y + 4.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.text(lr.payment_type.toUpperCase(), margin + 150, y + 10.5);

  y += stripH;

  // Consignor & Consignee side-by-side
  const partyH = 34;
  const halfW = contentW / 2;
  drawBox(doc, margin, y, halfW, partyH);
  labelText(doc, 'Consignor (Sender)', margin + 3, y + 5);
  valueText(doc, lr.consignor_name, margin + 3, y + 11, halfW - 6, 10, true);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const cnorAddr = doc.splitTextToSize(lr.consignor_address || '—', halfW - 6);
  doc.text(cnorAddr.slice(0, 3), margin + 3, y + 16.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(`GSTIN: ${lr.consignor_gst || '—'}`, margin + 3, y + 30.5);

  drawBox(doc, margin + halfW, y, halfW, partyH);
  labelText(doc, 'Consignee (Receiver)', margin + halfW + 3, y + 5);
  valueText(doc, lr.consignee_name, margin + halfW + 3, y + 11, halfW - 6, 10, true);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const cneeAddr = doc.splitTextToSize(lr.consignee_address || '—', halfW - 6);
  doc.text(cneeAddr.slice(0, 3), margin + halfW + 3, y + 16.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(`GSTIN: ${lr.consignee_gst || '—'}`, margin + halfW + 3, y + 30.5);

  y += partyH;

  // Vehicle & Driver Row
  const vehH = 16;
  const vCols = [
    { label: 'Vehicle Number', val: lr.vehicle_number || '—', w: 48 },
    { label: 'Vehicle Type', val: lr.vehicle_type || '—', w: 44 },
    { label: 'Driver Name', val: lr.driver_name || '—', w: 52 },
    { label: 'Driver Mobile', val: lr.driver_mobile || '—', w: 46 },
  ];
  let cx = margin;
  vCols.forEach((col) => {
    drawBox(doc, cx, y, col.w, vehH, LIGHT_GRAY);
    labelText(doc, col.label, cx + 3, y + 5);
    valueText(doc, col.val, cx + 3, y + 11.5, col.w - 6, 9, true);
    cx += col.w;
  });
  y += vehH;

  // Invoice & E-Way Bill Row
  const invH = 15;
  const iCols = [
    { label: 'Party Invoice No.', val: lr.invoice_number || '—', w: 48 },
    { label: 'Invoice Date', val: lr.invoice_date ? formatDateDisplay(lr.invoice_date) : '—', w: 38 },
    { label: 'Invoice Value (INR)', val: lr.invoice_value ? `Rs. ${formatCurrencyPlain(lr.invoice_value)}` : '—', w: 46 },
    { label: 'E-Way Bill No.', val: lr.eway_bill_number || '—', w: 58 },
  ];
  cx = margin;
  iCols.forEach((col) => {
    drawBox(doc, cx, y, col.w, invH);
    labelText(doc, col.label, cx + 3, y + 5);
    valueText(doc, col.val, cx + 3, y + 11, col.w - 6, 8.5, true);
    cx += col.w;
  });
  y += invH;

  // Goods Table Header
  const goodsTableX = margin;
  const goodsCols = [
    { label: 'No. of Pkgs', w: 22, align: 'center' as const },
    { label: 'Packing', w: 22, align: 'left' as const },
    { label: 'Description of Goods (Said to Contain)', w: 62, align: 'left' as const },
    { label: 'Actual Wt.', w: 22, align: 'right' as const },
    { label: 'Charged Wt.', w: 24, align: 'right' as const },
    { label: 'Freight Breakdown (INR)', w: 38, align: 'right' as const },
  ];
  const thH = 9;
  cx = goodsTableX;
  goodsCols.forEach((col) => {
    drawBox(doc, cx, y, col.w, thH, PURPLE);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    const tx = col.align === 'center' ? cx + col.w / 2 : col.align === 'right' ? cx + col.w - 2 : cx + 2;
    doc.text(col.label, tx, y + 6, { align: col.align });
    cx += col.w;
  });
  y += thH;

  // Goods Table Body
  const tbH = 74;
  cx = goodsTableX;
  goodsCols.forEach((col) => {
    drawBox(doc, cx, y, col.w, tbH);
    cx += col.w;
  });

  // Values inside goods cells
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(String(lr.num_packages || 0), margin + 11, y + 12, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(lr.packing_method || '—', margin + 24, y + 12);

  const descLines = doc.splitTextToSize(lr.description_of_goods || '—', 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(descLines.slice(0, 7), margin + 46, y + 10);
  if (lr.hsn_code) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text(`HSN Code: ${lr.hsn_code}`, margin + 46, y + 54);
  }
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text('Contents not verified by carrier', margin + 46, y + tbH - 5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(`${lr.actual_weight} ${lr.weight_unit}`, margin + 126, y + 12, { align: 'right' });
  doc.text(`${lr.charged_weight} ${lr.weight_unit}`, margin + 150, y + 12, { align: 'right' });

  // Freight Breakdown on right column
  const fxLeft = margin + 154;
  const fxRight = margin + contentW - 2;
  const chargeRows: Array<[string, number]> = [
    ['Freight', lr.freight_amount],
    ['Loading', lr.loading_charges],
    ['Unloading', lr.unloading_charges],
    ['Other', lr.other_charges],
  ];
  let fy = y + 10;
  chargeRows.forEach(([lbl, amt]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text(lbl, fxLeft, fy);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(formatCurrencyPlain(amt), fxRight, fy, { align: 'right' });
    doc.setDrawColor(226, 232, 240);
    doc.line(fxLeft - 2, fy + 3, fxRight + 2, fy + 3);
    fy += 11;
  });

  // Total inside right column
  doc.setDrawColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setFillColor(SOFT_BG[0], SOFT_BG[1], SOFT_BG[2]);
  doc.rect(margin + 152, y + tbH - 16, 38, 16, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.text('TOTAL (INR)', fxLeft, y + tbH - 10.5);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(formatCurrencyPlain(lr.total_amount), fxRight, y + tbH - 4, { align: 'right' });

  y += tbH;

  // Amount in words + Remarks
  const amtWordsH = 11;
  drawBox(doc, margin, y, contentW, amtWordsH, LIGHT_GRAY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text('TOTAL IN WORDS:', margin + 3, y + 7);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(amountInWordsINR(lr.total_amount), margin + 32, y + 7);
  y += amtWordsH;

  const remH = 16;
  drawBox(doc, margin, y, contentW, remH);
  labelText(doc, 'Remarks / Special Instructions', margin + 3, y + 5);
  valueText(doc, lr.remarks || '—', margin + 3, y + 11, contentW - 6, 8.5, false);
  y += remH;

  // Terms + Signatures
  const footerH = 44;
  drawBox(doc, margin, y, 108, footerH);
  labelText(doc, 'Terms & Conditions', margin + 3, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const termsText = settings.lr_terms || 'Subject to local jurisdiction only.';
  const tLines = doc.splitTextToSize(termsText, 102);
  doc.text(tLines.slice(0, 8), margin + 3, y + 10);

  if (settings.jurisdiction) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(`Subject to ${settings.jurisdiction} Jurisdiction Only`, margin + 3, y + footerH - 3.5);
  }

  // Receiver signature box
  drawBox(doc, margin + 108, y, 36, footerH);
  labelText(doc, 'Receiver Signature', margin + 111, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text('Name & Seal', margin + 126, y + footerH - 4, { align: 'center' });

  // Carrier signature & stamp box
  drawBox(doc, margin + 144, y, 46, footerH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.text(`For ${settings.company_name || 'Ammaiyappa Transport'}`, margin + 167, y + 6, {
    align: 'center',
  });

  if (stampImg) {
    try {
      doc.addImage(stampImg.dataUrl, stampImg.format, margin + 148, y + 10, 18, 18, undefined, 'FAST');
    } catch {
      // skip invalid stamp image
    }
  }
  if (sigImg) {
    try {
      doc.addImage(sigImg.dataUrl, sigImg.format, margin + 160, y + 16, 26, 16, undefined, 'FAST');
    } catch {
      // skip invalid signature image
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text('Authorized Signatory', margin + 167, y + footerH - 4, { align: 'center' });

  // Bottom notice
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(
    `Generated by ${settings.company_name || 'Ammaiyappa Transport'} Internal System  ·  LR No: ${lr.lr_number}  ·  Status: ${lr.status}`,
    pageW / 2,
    288,
    { align: 'center' }
  );

  doc.save(`${lr.lr_number}.pdf`);
}

export async function generateBillPdf(
  bill: Bill,
  settings: CompanySettings
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 10;
  const contentW = pageW - margin * 2; // 190mm

  const [logoImg, sigImg, stampImg] = await Promise.all([
    fetchImageAsDataUrl(settings.logo_url),
    fetchImageAsDataUrl(settings.signature_url),
    fetchImageAsDataUrl(settings.stamp_url),
  ]);

  let y = 10;

  // Outer border
  doc.setDrawColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setLineWidth(0.5);
  doc.rect(margin, y, contentW, 272);

  // Top accent stripe
  doc.setFillColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.rect(margin, y, contentW - 35, 3, 'F');
  doc.setFillColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.rect(margin + contentW - 35, y, 35, 3, 'F');
  y += 3;

  if (bill.status === 'Cancelled') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(54);
    doc.setTextColor(254, 202, 202);
    doc.text('CANCELLED', pageW / 2, 160, { align: 'center', angle: 30 });
  }

  // Header
  const headerH = 34;
  let textStartX = margin + 5;
  if (logoImg) {
    try {
      doc.addImage(logoImg.dataUrl, logoImg.format, margin + 4, y + 4, 26, 26, undefined, 'FAST');
      textStartX = margin + 34;
    } catch {
      textStartX = margin + 5;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.text((settings.company_name || 'Ammaiyappa Transport').toUpperCase(), textStartX, y + 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(ORANGE[0], ORANGE[1], ORANGE[2]);
  doc.text(settings.tagline || 'Fleet Owners & Transport Contractors', textStartX, y + 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const addrLines = doc.splitTextToSize(settings.address || '', contentW - (textStartX - margin) - 54);
  doc.text(addrLines.slice(0, 2), textStartX, y + 20);

  const contactParts: string[] = [];
  if (settings.phone) contactParts.push(`Ph: ${settings.phone}`);
  if (settings.email) contactParts.push(`Email: ${settings.email}`);
  if (contactParts.length) {
    doc.text(contactParts.join('  |  '), textStartX, y + 27);
  }
  if (settings.gst_number || settings.pan_number) {
    const taxParts: string[] = [];
    if (settings.gst_number) taxParts.push(`GSTIN: ${settings.gst_number}`);
    if (settings.pan_number) taxParts.push(`PAN: ${settings.pan_number}`);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(taxParts.join('  |  '), textStartX, y + 31.5);
  }

  // Invoice Title Box
  const rightBoxX = margin + contentW - 48;
  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
  doc.setLineWidth(0.25);
  drawBox(doc, rightBoxX, y + 3, 44, 28, SOFT_BG);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.text(bill.is_gst_bill ? 'TAX INVOICE' : 'FREIGHT BILL', rightBoxX + 22, y + 9, {
    align: 'center',
  });
  doc.setDrawColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.line(rightBoxX + 4, y + 12, rightBoxX + 40, y + 12);

  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(bill.bill_number, rightBoxX + 22, y + 20, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(`Date: ${formatDateDisplay(bill.bill_date)}`, rightBoxX + 22, y + 26.5, { align: 'center' });

  y += headerH;
  doc.setDrawColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.setLineWidth(0.4);
  doc.line(margin, y, margin + contentW, y);

  // Customer Details + Summary Meta
  const custH = 34;
  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
  doc.setLineWidth(0.25);
  drawBox(doc, margin, y, 118, custH);
  labelText(doc, 'Bill To (Customer)', margin + 3, y + 5);
  valueText(doc, bill.customer_name, margin + 3, y + 11, 110, 10.5, true);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const cAddr = doc.splitTextToSize(bill.customer_address || '—', 110);
  doc.text(cAddr.slice(0, 3), margin + 3, y + 16.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text(`Customer GSTIN: ${bill.customer_gst || '—'}`, margin + 3, y + 30.5);

  drawBox(doc, margin + 118, y, 72, custH, LIGHT_GRAY);
  labelText(doc, 'LR Reference(s)', margin + 121, y + 5);
  valueText(doc, bill.primary_lr_number || '—', margin + 121, y + 10.5, 66, 8.5, true);
  labelText(doc, 'Payment Terms', margin + 121, y + 21);
  valueText(doc, bill.payment_terms || 'Due on receipt', margin + 121, y + 26.5, 66, 8.5, false);

  y += custH;

  // Line Items Table
  const cols = [
    { label: 'S.No', w: 10, align: 'center' as const },
    { label: 'LR No.', w: 22, align: 'left' as const },
    { label: 'Date', w: 21, align: 'center' as const },
    { label: 'Route (From - To)', w: 46, align: 'left' as const },
    { label: 'Vehicle No.', w: 26, align: 'left' as const },
    { label: 'Description', w: 35, align: 'left' as const },
    { label: 'Amount (INR)', w: 30, align: 'right' as const },
  ];

  const thH = 9;
  let cx = margin;
  cols.forEach((col) => {
    drawBox(doc, cx, y, col.w, thH, PURPLE);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);
    const tx = col.align === 'center' ? cx + col.w / 2 : col.align === 'right' ? cx + col.w - 2 : cx + 2;
    doc.text(col.label, tx, y + 6, { align: col.align });
    cx += col.w;
  });
  y += thH;

  const items =
    bill.items && bill.items.length > 0
      ? bill.items
      : [
          {
            lr_id: null,
            lr_number: bill.primary_lr_number || '—',
            lr_date: bill.bill_date,
            from_location: bill.from_location,
            to_location: bill.to_location,
            vehicle_number: bill.vehicle_number,
            description: bill.description || 'Transportation charges',
            num_packages: 0,
            weight: 0,
            freight_charges: bill.freight_charges,
            loading_charges: bill.loading_charges,
            unloading_charges: bill.unloading_charges,
            other_charges: bill.other_charges,
            line_total: bill.subtotal,
          },
        ];

  const tableAreaH = 96;
  const rowStartY = y;
  let ry = y;
  items.slice(0, 10).forEach((item, idx) => {
    const rowH = 9;
    cx = margin;
    const route = [item.from_location, item.to_location].filter(Boolean).join(' → ') || '—';
    const cells = [
      String(idx + 1),
      item.lr_number || '—',
      item.lr_date ? formatDateDisplay(item.lr_date) : '—',
      route.slice(0, 28),
      (item.vehicle_number || '—').slice(0, 14),
      (item.description || 'Freight').slice(0, 20),
      formatCurrencyPlain(item.line_total || 0),
    ];
    cols.forEach((col, ci) => {
      doc.setFont(ci === 1 || ci === 6 ? 'courier' : 'helvetica', ci === 1 || ci === 6 ? 'bold' : 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
      const tx = col.align === 'center' ? cx + col.w / 2 : col.align === 'right' ? cx + col.w - 2 : cx + 2;
      doc.text(cells[ci], tx, ry + 6, { align: col.align });
      cx += col.w;
    });
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, ry + rowH, margin + contentW, ry + rowH);
    ry += rowH;
  });

  // Draw vertical grid lines across full tableAreaH
  doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
  cx = margin;
  cols.forEach((col) => {
    doc.rect(cx, rowStartY, col.w, tableAreaH);
    cx += col.w;
  });
  y = rowStartY + tableAreaH;

  // Charges Summary + Bank Details side-by-side
  const sumH = 52;
  drawBox(doc, margin, y, 112, sumH);
  labelText(doc, 'Bank Account Details', margin + 3, y + 5);
  const bankLines: Array<[string, string]> = [
    ['Account Name', settings.bank_account_name || settings.company_name || '—'],
    ['Bank Name', settings.bank_name || '—'],
    ['Account No.', settings.bank_account_number || '—'],
    ['IFSC Code', settings.bank_ifsc || '—'],
    ['Branch', settings.bank_branch || '—'],
  ];
  let by = y + 12;
  bankLines.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text(`${k}:`, margin + 3, by);
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(v, margin + 32, by);
    by += 6;
  });

  // Amount in words inside bottom of left summary box
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y + 40, margin + 112, y + 40);
  labelText(doc, 'Amount in Words', margin + 3, y + 44.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  const words = bill.amount_in_words || amountInWordsINR(bill.grand_total);
  const wLines = doc.splitTextToSize(words, 106);
  doc.text(wLines.slice(0, 2), margin + 3, y + 49);

  // Right Totals Breakdown
  const rx = margin + 112;
  const rw = 78;
  drawBox(doc, rx, y, rw, sumH, LIGHT_GRAY);
  const totalLines: Array<[string, number, boolean]> = [
    ['Freight Charges', bill.freight_charges, false],
    ['Loading Charges', bill.loading_charges, false],
    ['Unloading Charges', bill.unloading_charges, false],
    ['Other Charges', bill.other_charges, false],
    ['Subtotal', bill.subtotal, true],
  ];
  if (bill.is_gst_bill && bill.gst_type === 'CGST_SGST') {
    totalLines.push([`CGST (${bill.gst_percentage / 2}%)`, bill.cgst_amount, false]);
    totalLines.push([`SGST (${bill.gst_percentage / 2}%)`, bill.sgst_amount, false]);
  } else if (bill.is_gst_bill && bill.gst_type === 'IGST') {
    totalLines.push([`IGST (${bill.gst_percentage}%)`, bill.igst_amount, false]);
  }

  let ty = y + 6.5;
  totalLines.forEach(([label, amt, bold]) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(bold ? NAVY[0] : MUTED[0], bold ? NAVY[1] : MUTED[1], bold ? NAVY[2] : MUTED[2]);
    doc.text(label, rx + 3, ty);
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(formatCurrencyPlain(amt), rx + rw - 3, ty, { align: 'right' });
    ty += 5.2;
  });

  // Grand Total strip
  doc.setFillColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.rect(rx, y + sumH - 11, rw, 11, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('GRAND TOTAL (INR)', rx + 3, y + sumH - 4);
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(`Rs. ${formatCurrencyPlain(bill.grand_total)}`, rx + rw - 3, y + sumH - 4, {
    align: 'right',
  });

  y += sumH;

  // Footer Terms + Signature
  const footH = 44;
  drawBox(doc, margin, y, 128, footH);
  labelText(doc, 'Terms & Conditions', margin + 3, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const btLines = doc.splitTextToSize(settings.bill_terms || 'Subject to local jurisdiction only.', 122);
  doc.text(btLines.slice(0, 6), margin + 3, y + 10.5);
  if (bill.remarks) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(`Remarks: ${bill.remarks.slice(0, 90)}`, margin + 3, y + 36);
  }
  if (settings.jurisdiction) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
    doc.text(`Subject to ${settings.jurisdiction} Jurisdiction Only`, margin + 3, y + footH - 3);
  }

  drawBox(doc, margin + 128, y, 62, footH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(PURPLE[0], PURPLE[1], PURPLE[2]);
  doc.text(`For ${settings.company_name || 'Ammaiyappa Transport'}`, margin + 159, y + 6, {
    align: 'center',
  });

  if (stampImg) {
    try {
      doc.addImage(stampImg.dataUrl, stampImg.format, margin + 134, y + 10, 19, 19, undefined, 'FAST');
    } catch {
      // skip invalid stamp
    }
  }
  if (sigImg) {
    try {
      doc.addImage(sigImg.dataUrl, sigImg.format, margin + 154, y + 15, 28, 17, undefined, 'FAST');
    } catch {
      // skip invalid signature
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(NAVY[0], NAVY[1], NAVY[2]);
  doc.text('Authorized Signatory', margin + 159, y + footH - 4, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(
    `Generated by ${settings.company_name || 'Ammaiyappa Transport'} Internal System  ·  Bill No: ${bill.bill_number}  ·  Status: ${bill.status}`,
    pageW / 2,
    288,
    { align: 'center' }
  );

  doc.save(`${bill.bill_number}.pdf`);
}
