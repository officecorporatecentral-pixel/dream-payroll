/**
 * A4 payslip PDF. pdf-lib only — no Chromium.
 * Layout follows the on-screen slip: company, employee, month name,
 * earnings and deductions, net pay in figures and in words.
 */
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import { formatDate, formatMoney, maskAccount } from '../engine/util.js';

const NAVY = rgb(0.122, 0.227, 0.373);
const RULE = rgb(0.45, 0.48, 0.52);
const HAIR = rgb(0.75, 0.77, 0.8);
const PAPER = rgb(1, 1, 1);
const BAND = rgb(0.93, 0.95, 0.97);
const MUTED = rgb(0.33, 0.36, 0.4);
const RED = rgb(0.7, 0.08, 0.08);

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 36;

function money(n) {
  return formatMoney(n);
}

function wrap(text, font, size, width) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? line + ' ' + w : w;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

let warmed = null;

/** Load the standard fonts once per isolate so later slips skip the cold parse. */
export function warmPayslipRenderer() {
  if (!warmed) {
    warmed = (async () => {
      const doc = await PDFDocument.create();
      await doc.embedFont(StandardFonts.Helvetica);
      await doc.embedFont(StandardFonts.HelveticaBold);
    })();
  }
  return warmed;
}

/**
 * @param {object} slip from buildSlip()
 * @returns {Promise<Uint8Array>}
 */
export async function renderPayslipPdf(slip) {
  await warmPayslipRenderer();
  const doc = await PDFDocument.create();
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const company = slip.company || {};
  const emp = slip.employee || {};
  const totals = slip.totals || {};

  page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: PAPER });

  let y = PAGE_H - M;
  const name = company.name || 'Company';
  const nameSize = 16;
  const nameW = bold.widthOfTextAtSize(name, nameSize);
  page.drawText(name, { x: (PAGE_W - nameW) / 2, y: y - nameSize, size: nameSize, font: bold, color: NAVY });
  y -= nameSize + 6;

  const addressLines = wrap(company.address || '', font, 9, 460).slice(0, 3);
  for (const line of addressLines) {
    const w = font.widthOfTextAtSize(line, 9);
    page.drawText(line, { x: (PAGE_W - w) / 2, y: y - 9, size: 9, font, color: MUTED });
    y -= 12;
  }
  const contact = [company.phone ? 'Ph: ' + company.phone : '', company.email || ''].filter(Boolean).join('  ·  ');
  if (contact) {
    const w = font.widthOfTextAtSize(contact, 8);
    page.drawText(contact, { x: (PAGE_W - w) / 2, y: y - 8, size: 8, font, color: MUTED });
    y -= 11;
  }
  const ids = [company.pfCode ? 'PF: ' + company.pfCode : '', company.esicCode ? 'ESIC: ' + company.esicCode : ''].filter(Boolean).join('  ·  ');
  if (ids) {
    const w = font.widthOfTextAtSize(ids, 8);
    page.drawText(ids, { x: (PAGE_W - w) / 2, y: y - 8, size: 8, font, color: MUTED });
    y -= 12;
  }

  y -= 4;
  page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 1.5, color: NAVY });
  y -= 22;
  const title = slip.title || ('Salary Slip — ' + (slip.period || ''));
  const titleW = bold.widthOfTextAtSize(title, 12);
  page.drawText(title, { x: (PAGE_W - titleW) / 2, y, size: 12, font: bold, color: NAVY });
  y -= 16;

  const leftPairs = [
    ['Employee ID', emp.employeeId || ''],
    ['Name', emp.name || ''],
    ['Designation', emp.designation || ''],
    ['Department', emp.department || ''],
    ['Date of joining', formatDate(emp.dateOfJoining || '')],
    ['Location', emp.location || ''],
  ];
  const rightPairs = [
    ['PAN', emp.pan || ''],
    ['UAN', emp.uan || ''],
    ['ESIC IP No.', emp.esicIp || ''],
    ['Bank', emp.bankName || ''],
    ['Account No.', emp.accountMasked || maskAccount(emp.accountNo || '')],
    ['Paid days', String(slip.payableDays ?? '') + ' / ' + String(slip.totalDays ?? '')],
  ];

  const colW = (PAGE_W - M * 2 - 16) / 2;
  const rowH = 13;
  const boxH = leftPairs.length * rowH + 8;
  page.drawRectangle({ x: M, y: y - boxH, width: PAGE_W - M * 2, height: boxH, borderColor: HAIR, borderWidth: 0.6 });
  function pairs(list, x0) {
    let yy = y - 16;
    for (const [k, v] of list) {
      page.drawText(k, { x: x0, y: yy, size: 8, font, color: MUTED });
      const value = String(v || '—');
      page.drawText(value.slice(0, 42), { x: x0 + 78, y: yy, size: 8, font: bold, color: rgb(0.1, 0.1, 0.12) });
      yy -= rowH;
    }
  }
  pairs(leftPairs, M + 8);
  pairs(rightPairs, M + colW + 16);
  y -= boxH + 14;

  const earnings = slip.earnings || [];
  const deductions = slip.deductions || [];
  const rows = Math.max(earnings.length, deductions.length, 1);
  const tableW = PAGE_W - M * 2;
  const half = tableW / 2;
  const headH = 16;
  const lineH = 14;

  function cellText(text, x, yy, size, f, alignRight, width) {
    const s = String(text ?? '');
    const w = f.widthOfTextAtSize(s, size);
    const xPos = alignRight ? x + width - w - 4 : x + 4;
    page.drawText(s, { x: xPos, y: yy, size, font: f, color: rgb(0.1, 0.1, 0.12) });
  }

  page.drawRectangle({ x: M, y: y - headH, width: tableW, height: headH, color: BAND, borderColor: RULE, borderWidth: 0.6 });
  cellText('Earnings', M, y - 11, 8, bold, false, half * 0.62);
  cellText('Amount', M + half * 0.62, y - 11, 8, bold, true, half * 0.38);
  cellText('Deductions', M + half, y - 11, 8, bold, false, half * 0.62);
  cellText('Amount', M + half + half * 0.62, y - 11, 8, bold, true, half * 0.38);
  y -= headH;

  for (let i = 0; i < rows; i++) {
    const bg = i % 2 === 0 ? rgb(1, 1, 1) : rgb(0.985, 0.988, 0.992);
    page.drawRectangle({ x: M, y: y - lineH, width: tableW, height: lineH, color: bg, borderColor: HAIR, borderWidth: 0.4 });
    const a = earnings[i];
    const b = deductions[i];
    if (a) {
      cellText(a.name, M, y - 10, 8, font, false, half * 0.62);
      cellText(money(a.amount), M + half * 0.62, y - 10, 8, font, true, half * 0.38);
    }
    if (b) {
      cellText(b.name, M + half, y - 10, 8, font, false, half * 0.62);
      cellText(money(b.amount), M + half + half * 0.62, y - 10, 8, font, true, half * 0.38);
    }
    y -= lineH;
  }

  page.drawRectangle({ x: M, y: y - 16, width: tableW, height: 16, color: BAND, borderColor: RULE, borderWidth: 0.6 });
  cellText('Gross earnings', M, y - 11, 8, bold, false, half * 0.62);
  cellText(money(totals.grossEarnings), M + half * 0.62, y - 11, 8, bold, true, half * 0.38);
  cellText('Total deductions', M + half, y - 11, 8, bold, false, half * 0.62);
  cellText(money(totals.totalDeductions), M + half + half * 0.62, y - 11, 8, bold, true, half * 0.38);
  y -= 28;

  if (totals.hold) {
    const note = 'Net pay ' + money(totals.netPay) + ' less amount held back ' + money(totals.hold);
    page.drawText(note, { x: M, y, size: 8, font, color: MUTED });
    y -= 14;
  }

  const netH = 36;
  page.drawRectangle({ x: M, y: y - netH, width: tableW, height: netH, borderColor: NAVY, borderWidth: 1.2, color: rgb(0.96, 0.975, 0.99) });
  const netLabel = slip.netLabel || ('Net Pay for ' + (slip.period || ''));
  page.drawText(netLabel, { x: M + 10, y: y - 15, size: 10, font, color: NAVY });
  const fig = 'Rs ' + money(totals.netPayable);
  const figW = bold.widthOfTextAtSize(fig, 14);
  page.drawText(fig, { x: PAGE_W - M - 10 - figW, y: y - 16, size: 14, font: bold, color: NAVY });
  const words = slip.words || '';
  page.drawText(words.slice(0, 110), { x: M + 10, y: y - 30, size: 8, font, color: MUTED });
  y -= netH + 16;

  if (slip.ytd) {
    const ytdLine = 'Year-to-date ' + (slip.ytd.label || '') + ': net pay Rs ' + money(slip.ytd.net) + '.';
    const note = slip.ytd.note || '';
    for (const line of wrap(ytdLine + ' ' + note, font, 8, tableW).slice(0, 3)) {
      page.drawText(line, { x: M, y, size: 8, font, color: MUTED });
      y -= 11;
    }
    y -= 6;
  }

  const foot = (slip.draft ? 'DRAFT — figures may still change. ' : '') +
    'This is a computer-generated salary slip and does not need a signature.';
  for (const line of wrap(foot, font, 8, tableW)) {
    const w = font.widthOfTextAtSize(line, 8);
    page.drawText(line, { x: (PAGE_W - w) / 2, y: 48, size: 8, font, color: MUTED });
  }

  if (slip.draft) {
    page.drawText('DRAFT', {
      x: 150, y: 380, size: 72, font: bold, color: RED, opacity: 0.12, rotate: degrees(-24),
    });
  }

  doc.setTitle(title);
  doc.setAuthor(name);
  return doc.save();
}

export function pdfToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
