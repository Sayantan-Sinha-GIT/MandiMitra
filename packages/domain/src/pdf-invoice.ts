import type { DealInvoiceInput } from './types.js';

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a self-contained, valid PDF 1.4 deal summary & off-platform settlement receipt
 * without external binary dependencies so it runs identically on Cloudflare Workers and Node.
 */
export function generateDealInvoicePdf(deal: DealInvoiceInput): Uint8Array {
  const lines: Array<{ text: string; size: number; y: number; x?: number }> = [
    { text: 'MANDIMITRA - PRODUCE DEAL & SETTLEMENT RECEIPT', size: 15, y: 760 },
    { text: `Invoice No: ${deal.invoiceNumber}   |   Deal ID: ${deal.dealId}`, size: 10, y: 738 },
    { text: `Issued (UTC): ${deal.createdAtIso}`, size: 10, y: 722 },
    { text: '--------------------------------------------------------------------------', size: 10, y: 704 },
    { text: 'COMMODITY & COMMERCIAL TERMS', size: 12, y: 684 },
    { text: `Crop & Variety : ${deal.cropName} (${deal.variety}) - Grade ${deal.grade}`, size: 10, y: 664 },
    { text: `Agreed Quantity: ${deal.quantity} ${deal.unit}`, size: 10, y: 648 },
    { text: `Unit Rate      : INR ${deal.pricePerUnit.toLocaleString('en-IN')} / ${deal.unit}`, size: 10, y: 632 },
    { text: `Total Value    : INR ${deal.totalAmount.toLocaleString('en-IN')}`, size: 11, y: 614 },
    {
      text: `Platform Fee   : INR ${(deal.commissionInr ?? 0).toLocaleString('en-IN')} (${((deal.commissionBps ?? 150) / 100).toFixed(2)}%)`,
      size: 10,
      y: 598,
    },
    { text: `Pickup Window  : ${deal.pickupWindow}`, size: 10, y: 582 },
    {
      text: `Payment Mode   : ${deal.paymentMethod.toUpperCase()} (${deal.paymentProtectionMode === 'razorpay_route' ? 'Razorpay Route Hold' : deal.paymentProtectionMode === 'razorpay_order' ? 'Razorpay Gateway Settlement' : 'Off-Platform Settlement'})`,
      size: 10,
      y: 566,
    },
    { text: '--------------------------------------------------------------------------', size: 10, y: 548 },
    { text: 'COUNTERPARTIES', size: 12, y: 528 },
    { text: `Farmer / Seller: ${deal.farmerName} (${deal.farmerLocation})`, size: 10, y: 508 },
    { text: `Buyer / Trader : ${deal.buyerName} (${deal.buyerLocation})`, size: 10, y: 492 },
    { text: '--------------------------------------------------------------------------', size: 10, y: 474 },
    { text: 'VERIFICATION & SETTLEMENT STATUS', size: 12, y: 454 },
    {
      text: `Deal Terms Confirmed   : Farmer [${deal.farmerConfirmed ? 'YES' : 'PENDING'}]  |  Buyer [${deal.buyerConfirmed ? 'YES' : 'PENDING'}]`,
      size: 10,
      y: 434,
    },
    {
      text: `Payment Received Ack   : Farmer [${deal.paymentFarmerConfirmed ? 'YES' : 'PENDING'}]  |  Buyer [${deal.paymentBuyerConfirmed ? 'YES' : 'PENDING'}]`,
      size: 10,
      y: 418,
    },
    { text: '--------------------------------------------------------------------------', size: 10, y: 400 },
    {
      text: 'DISCLOSURE: Protection mode is displayed above before confirmation.',
      size: 9,
      y: 382,
    },
    {
      text: 'Direct settlements occur buyer-to-farmer; gateway orders run via Razorpay.',
      size: 9,
      y: 368,
    },
  ];

  const streamCommands = [
    'BT',
    ...lines.map((l) => `/F1 ${l.size} Tf 1 0 0 1 ${l.x ?? 48} ${l.y} Tm (${escapePdfText(l.text)}) Tj`),
    'ET',
  ].join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamCommands.length} >>\nstream\n${streamCommands}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
