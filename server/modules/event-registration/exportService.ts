/**
 * Final Selected List Export Service (Stage 9 — XLSX & PDF).
 *
 * Security & Accuracy Rules:
 * - Exports strictly ONLY entries whose status === 'SELECTED' from explicitly submitted final lists.
 * - Neutralizes spreadsheet formula injection (leading =, +, -, @, \t, \r) for every XLSX cell.
 * - Produces clean downloadable binary buffers with no attendance / present-absent columns.
 */

import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import type { FinalListEntryRecord } from '../../repositories/interfaces.ts';

export interface FinalListExportMeta {
  eventId: string;
  eventName: string;
  organisingCollegeName: string;
  generatedAt: string;
  entries: FinalListEntryRecord[];
}

export function neutralizeSpreadsheetFormula(raw: string): string {
  if (/^[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

export function safeDownloadFilename(eventName: string, extension: 'xlsx' | 'pdf'): string {
  const slug = eventName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `kle-final-selected-${slug || 'event'}.${extension}`;
}

function formatTeamMembersSummary(entry: FinalListEntryRecord): string {
  if (entry.registrationType !== 'TEAM') {
    return 'Individual entry';
  }
  if (entry.members.length === 0) {
    return 'None listed';
  }
  return entry.members
    .map((m) => {
      const details = [m.registerNumber, m.semester ? `Sem ${m.semester}` : null, m.phoneNumber]
        .filter(Boolean)
        .join(', ');
      return details ? `${m.fullName} (${details})` : m.fullName;
    })
    .join('; ');
}

export async function generateFinalListXlsxBuffer(meta: FinalListExportMeta): Promise<Buffer> {
  const selectedOnly = meta.entries.filter((entry) => entry.status === 'SELECTED');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'KLE Connect';
  workbook.created = new Date(meta.generatedAt);

  const sheet = workbook.addWorksheet('Final Selected List');

  // Summary header rows
  sheet.addRow(['KLE Connect — Final Selected Participants List (Simulated Mock Data)']);
  sheet.addRow(['Event', neutralizeSpreadsheetFormula(meta.eventName)]);
  sheet.addRow(['Organising College', neutralizeSpreadsheetFormula(meta.organisingCollegeName)]);
  sheet.addRow(['Generated At', meta.generatedAt]);
  sheet.addRow(['Total Selected Entries', selectedOnly.length]);
  sheet.addRow([]);

  sheet.getRow(1).font = { bold: true, size: 13, color: { argb: 'FF102A56' } };
  for (let r = 2; r <= 5; r += 1) {
    sheet.getRow(r).getCell(1).font = { bold: true, color: { argb: 'FF102A56' } };
  }

  const headerRow = sheet.addRow([
    'Sl. No.',
    'Home College',
    'Type',
    'Team Name',
    'Participant / Leader Name',
    'Register Number',
    'Phone Number',
    'Semester',
    'Team Members',
    'Status',
    'Registered At',
  ]);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF102A56' },
  };

  selectedOnly.forEach((entry, index) => {
    sheet.addRow([
      index + 1,
      neutralizeSpreadsheetFormula(entry.homeCollegeName),
      entry.registrationType === 'TEAM' ? 'Team' : 'Individual',
      neutralizeSpreadsheetFormula(entry.teamName ?? '—'),
      neutralizeSpreadsheetFormula(entry.leaderName ?? entry.fullName),
      neutralizeSpreadsheetFormula(entry.leaderRegisterNumber ?? entry.registerNumber),
      neutralizeSpreadsheetFormula(entry.leaderPhone ?? entry.phoneNumber),
      entry.leaderSemester ?? entry.semester,
      neutralizeSpreadsheetFormula(formatTeamMembersSummary(entry)),
      'Selected',
      entry.registeredAt,
    ]);
  });

  const colWidths = [9, 28, 12, 22, 26, 18, 18, 10, 44, 12, 24];
  colWidths.forEach((width, idx) => {
    const col = sheet.getColumn(idx + 1);
    col.width = width;
    col.alignment = { vertical: 'top', wrapText: true };
  });

  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.from(raw);
}

export async function generateFinalListPdfBuffer(meta: FinalListExportMeta): Promise<Buffer> {
  const selectedOnly = meta.entries.filter((entry) => entry.status === 'SELECTED');

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 42,
      size: 'A4',
      info: {
        Title: `Final Selected List - ${meta.eventName}`,
        Author: 'KLE Connect',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fillColor('#102A56').font('Helvetica-Bold').fontSize(16);
    doc.text('KLE Connect — Final Selected Participants List');

    doc.moveDown(0.3);
    doc.fillColor('#475569').font('Helvetica').fontSize(9);
    doc.text('Simulated mock data · Only explicitly submitted Selected entries are included.');

    doc.moveDown(0.8);
    doc.fillColor('#1E293B').fontSize(10);
    doc.font('Helvetica-Bold').text('Event: ', { continued: true }).font('Helvetica').text(meta.eventName);
    doc
      .font('Helvetica-Bold')
      .text('Organising College: ', { continued: true })
      .font('Helvetica')
      .text(meta.organisingCollegeName);
    doc
      .font('Helvetica-Bold')
      .text('Total Selected Entries: ', { continued: true })
      .font('Helvetica')
      .text(String(selectedOnly.length));
    doc
      .font('Helvetica-Bold')
      .text('Generated At: ', { continued: true })
      .font('Helvetica')
      .text(meta.generatedAt);

    doc.moveDown(0.8);
    doc.strokeColor('#CBD5E1').lineWidth(1).moveTo(42, doc.y).lineTo(553, doc.y).stroke();
    doc.moveDown(0.8);

    selectedOnly.forEach((entry, index) => {
      if (doc.y > 700) {
        doc.addPage();
      }
      const heading =
        entry.registrationType === 'TEAM'
          ? `${index + 1}. Team: ${entry.teamName ?? 'Unnamed Team'} (Unified Status: Selected)`
          : `${index + 1}. ${entry.fullName} (Individual · Status: Selected)`;

      doc.fillColor('#102A56').font('Helvetica-Bold').fontSize(11).text(heading);
      doc.fillColor('#1E293B').font('Helvetica').fontSize(9.5);
      doc.text(`Home College: ${entry.homeCollegeName}`);
      doc.text(
        `${entry.registrationType === 'TEAM' ? 'Team Leader' : 'Participant'}: ${entry.leaderName ?? entry.fullName} | Reg. No.: ${entry.leaderRegisterNumber ?? entry.registerNumber} | Phone: ${entry.leaderPhone ?? entry.phoneNumber} | Semester: ${entry.leaderSemester ?? entry.semester}`,
      );

      if (entry.registrationType === 'TEAM' && entry.members.length > 0) {
        doc.text(`Team Members: ${formatTeamMembersSummary(entry)}`);
      }
      doc.fillColor('#64748B').fontSize(8.5).text(`Registered: ${entry.registeredAt}`);
      doc.moveDown(0.6);
      doc.strokeColor('#E2E8F0').lineWidth(0.5).moveTo(42, doc.y).lineTo(553, doc.y).stroke();
      doc.moveDown(0.6);
    });

    doc.end();
  });
}
