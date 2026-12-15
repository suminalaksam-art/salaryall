import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const OUTPUT_PATHS = [
  path.join(ROOT, 'frontend', 'public', 'SalaryPayroll_Project_Proposal.pdf'),
  path.join(ROOT, 'backend', 'assets', 'SalaryPayroll_Project_Proposal.pdf'),
  '/.aistudio/artifacts/brain/b344a880-ec49-485f-8f8b-1f155c89e9fd/SalaryPayroll_Project_Proposal.pdf',
];

const MARGIN = 72;
const PAGE_W = 595.28; // A4 width
const PAGE_H = 841.89; // A4 height
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_Y = PAGE_H - MARGIN;

function toRoman(num) {
  const vals = [
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let n = num;
  let out = '';
  for (const [v, s] of vals) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

class ProposalBuilder {
  constructor(recorded = null) {
    this.recorded = recorded;
    this.doc = new PDFDocument({
      size: 'A4',
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      autoFirstPage: false,
      info: {
        Title: 'Project Proposal on SalaryPayroll - Salary & Payroll Management System',
        Author: 'Sumina Laksam',
        Subject: 'BCA 4th Semester Project Proposal',
      },
    });
    this.pageIndex = 0; // total pages created
    this.mode = 'cover'; // 'cover' | 'roman' | 'arabic'
    this.romanCounter = 0;
    this.arabicCounter = 0;

    this.toc = [];
    this.tables = [];
    this.figures = [];
    this.currentPageLabel = '';
  }

  addPage(mode = this.mode) {
    this.mode = mode;
    this.doc.addPage({
      size: 'A4',
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    });
    this.pageIndex += 1;

    if (mode === 'roman') {
      this.romanCounter += 1;
      this.currentPageLabel = toRoman(this.romanCounter);
      this.drawTopRightPageNumber(this.currentPageLabel);
    } else if (mode === 'arabic') {
      this.arabicCounter += 1;
      this.currentPageLabel = String(this.arabicCounter);
      this.drawTopRightPageNumber(this.currentPageLabel);
    } else {
      this.currentPageLabel = '';
    }
    this.doc.y = MARGIN;
  }

  drawTopRightPageNumber(label) {
    const savedX = this.doc.x;
    const savedY = this.doc.y;
    this.doc
      .font('Times-Roman')
      .fontSize(10.5)
      .fillColor('#111111')
      .text(label, MARGIN, 36, { width: CONTENT_W, align: 'right', lineBreak: false });
    this.doc.x = savedX;
    this.doc.y = savedY;
  }

  ensureSpace(neededHeight) {
    if (this.doc.y + neededHeight > BOTTOM_Y) {
      this.addPage(this.mode);
      return true;
    }
    return false;
  }

  recordToc(title, level = 0) {
    this.toc.push({ title, level, page: this.currentPageLabel });
  }

  recordTable(title) {
    this.tables.push({ title, page: this.currentPageLabel });
  }

  recordFigure(title) {
    this.figures.push({ title, page: this.currentPageLabel });
  }

  centeredHeading(text, size = 14, spaceAfter = 16) {
    this.doc
      .font('Times-Bold')
      .fontSize(size)
      .fillColor('#111111')
      .text(text, MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
    this.doc.y += spaceAfter;
  }

  chapterHeading(chapterNum, title) {
    this.addPage('arabic');
    const full = `Chapter ${chapterNum}: ${title}`;
    this.recordToc(full, 0);
    this.centeredHeading(full, 14, 14);
  }

  sectionHeading(code, title) {
    this.ensureSpace(44);
    this.doc.y += 4;
    const full = code ? `${code} ${title}` : title;
    this.recordToc(full, 1);
    this.doc
      .font('Times-Bold')
      .fontSize(12)
      .fillColor('#111111')
      .text(full, MARGIN, this.doc.y, { width: CONTENT_W, align: 'left' });
    this.doc.y += 8;
  }

  subHeading(title, recordInToc = false) {
    this.ensureSpace(34);
    this.doc.y += 4;
    if (recordInToc) {
      this.recordToc(title, 2);
    }
    this.doc
      .font('Times-Bold')
      .fontSize(11.5)
      .fillColor('#111111')
      .text(title, MARGIN, this.doc.y, { width: CONTENT_W, align: 'left' });
    this.doc.y += 6;
  }

  para(text, opts = {}) {
    const indent = opts.indent !== undefined ? opts.indent : 26;
    const lineGap = opts.lineGap !== undefined ? opts.lineGap : 6;
    this.doc.font('Times-Roman').fontSize(11.5);
    const estH = this.doc.heightOfString(text, {
      width: CONTENT_W,
      align: 'justify',
      indent,
      lineGap,
    });
    if (this.doc.y + Math.min(estH, 54) > BOTTOM_Y) {
      this.addPage(this.mode);
    }
    this.doc
      .font('Times-Roman')
      .fontSize(11.5)
      .fillColor('#111111')
      .text(text, MARGIN, this.doc.y, {
        width: CONTENT_W,
        align: 'justify',
        indent,
        lineGap,
      });
    this.doc.y += opts.after !== undefined ? opts.after : 8;
  }

  bulletList(items) {
    const lineGap = 5;
    for (const item of items) {
      this.doc.font('Times-Roman').fontSize(11.5);
      const textWidth = CONTENT_W - 24;
      const h = this.doc.heightOfString(item, { width: textWidth, align: 'justify', lineGap });
      if (this.doc.y + h + 6 > BOTTOM_Y) {
        this.addPage(this.mode);
      }
      const startY = this.doc.y;
      this.doc.circle(MARGIN + 10, startY + 6, 1.8).fill('#111111');
      this.doc
        .font('Times-Roman')
        .fontSize(11.5)
        .fillColor('#111111')
        .text(item, MARGIN + 22, startY, {
          width: textWidth,
          align: 'justify',
          lineGap,
        });
      this.doc.y += 6;
    }
    this.doc.y += 4;
  }

  drawTable(headers, rows, colWidths, tableCaption = null) {
    if (tableCaption) {
      this.recordTable(tableCaption);
    }

    const padX = 7;
    const padY = 6;
    const headerFontSize = 10;
    const cellFontSize = 9.8;

    const measureRow = (cells, isHeader) => {
      this.doc.font(isHeader ? 'Times-Bold' : 'Times-Roman').fontSize(isHeader ? headerFontSize : cellFontSize);
      let maxH = 0;
      for (let i = 0; i < cells.length; i++) {
        const h = this.doc.heightOfString(String(cells[i] ?? ''), {
          width: colWidths[i] - padX * 2,
          lineGap: 3,
        });
        if (h > maxH) maxH = h;
      }
      return maxH + padY * 2;
    };

    const drawRow = (cells, isHeader, y) => {
      const rowH = measureRow(cells, isHeader);
      let x = MARGIN;
      for (let i = 0; i < cells.length; i++) {
        const w = colWidths[i];
        this.doc.save();
        if (isHeader) {
          this.doc.rect(x, y, w, rowH).fillAndStroke('#D9EAD3', '#4B5563');
        } else {
          this.doc.rect(x, y, w, rowH).strokeColor('#4B5563').lineWidth(0.6).stroke();
        }
        this.doc.restore();

        this.doc
          .font(isHeader ? 'Times-Bold' : 'Times-Roman')
          .fontSize(isHeader ? headerFontSize : cellFontSize)
          .fillColor('#111111')
          .text(String(cells[i] ?? ''), x + padX, y + padY, {
            width: w - padX * 2,
            align: isHeader ? 'center' : i === 0 ? 'center' : 'left',
            lineGap: 3,
          });
        x += w;
      }
      return rowH;
    };

    const headerH = measureRow(headers, true);
    const firstRowH = rows.length > 0 ? measureRow(rows[0], false) : 0;
    this.ensureSpace(headerH + firstRowH + 8);

    let curY = this.doc.y + 4;
    curY += drawRow(headers, true, curY);

    for (const row of rows) {
      const rH = measureRow(row, false);
      if (curY + rH > BOTTOM_Y) {
        this.addPage(this.mode);
        curY = this.doc.y;
        curY += drawRow(headers, true, curY);
      }
      curY += drawRow(row, false, curY);
    }
    this.doc.y = curY + 12;
  }

  drawLeaderLines(entries) {
    for (const entry of entries) {
      if (this.doc.y + 20 > BOTTOM_Y) {
        this.addPage('roman');
      }
      const y = this.doc.y;
      const isMain = entry.level === 0;
      const indent = entry.level === 2 ? 12 : 0;
      const fontName = isMain ? 'Times-Bold' : 'Times-Roman';
      this.doc.font(fontName).fontSize(11);

      const pageStr = String(entry.page || '0');
      const titleStr = entry.title;
      const pageW = this.doc.widthOfString(pageStr);
      const titleW = this.doc.widthOfString(titleStr);
      const maxTitleW = CONTENT_W - indent - pageW - 24;
      const clippedTitleW = Math.min(titleW, maxTitleW);

      this.doc.fillColor('#111111').text(titleStr, MARGIN + indent, y, {
        width: maxTitleW + 4,
        lineBreak: false,
      });

      const dotStart = MARGIN + indent + clippedTitleW + 4;
      const dotEnd = MARGIN + CONTENT_W - pageW - 4;
      if (dotEnd > dotStart + 6) {
        const dotUnit = this.doc.widthOfString('.');
        const count = Math.floor((dotEnd - dotStart) / dotUnit);
        if (count > 0) {
          this.doc
            .font('Times-Roman')
            .fontSize(11)
            .fillColor('#444444')
            .text('.'.repeat(count), dotStart, y, { lineBreak: false });
        }
      }

      this.doc
        .font(fontName)
        .fontSize(11)
        .fillColor('#111111')
        .text(pageStr, MARGIN + CONTENT_W - pageW - 2, y, {
          width: pageW + 2,
          align: 'right',
          lineBreak: false,
        });

      this.doc.y = y + 20;
    }
  }

  // ---- Vector Diagrams ----
  drawUseCaseDiagram() {
    this.ensureSpace(275);
    const startY = this.doc.y + 6;
    const boxX = MARGIN + 95;
    const boxW = CONTENT_W - 190;
    const boxH = 225;

    // Boundary box
    this.doc.save();
    this.doc.rect(boxX, startY, boxW, boxH).strokeColor('#111111').lineWidth(1.4).stroke();
    this.doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor('#111111')
      .text('SalaryPayroll System', boxX, startY + 8, { width: boxW, align: 'center' });

    const useCases = [
      'Secure Login (Role-Based)',
      'Manage Employees & Pay',
      'Track Daily Attendance',
      'Apply / Review Leave',
      'Run Payroll & Tax Slabs',
      'Download PDF Payslips',
    ];

    const ellipseCx = boxX + boxW / 2;
    const ellipseRx = 86;
    const ellipseRy = 12;
    const ucYs = [];

    useCases.forEach((label, idx) => {
      const cy = startY + 40 + idx * 31;
      ucYs.push(cy);
      this.doc
        .ellipse(ellipseCx, cy, ellipseRx, ellipseRy)
        .fillAndStroke('#FFFFFF', '#111111');
      this.doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#111111')
        .text(label, ellipseCx - ellipseRx + 6, cy - 4, {
          width: (ellipseRx - 6) * 2,
          align: 'center',
        });
    });

    // Stick figure helper
    const drawActor = (cx, cy, label) => {
      this.doc.circle(cx, cy - 18, 7).strokeColor('#111111').lineWidth(1.2).stroke();
      this.doc.moveTo(cx, cy - 11).lineTo(cx, cy + 8).stroke();
      this.doc.moveTo(cx - 11, cy - 4).lineTo(cx + 11, cy - 4).stroke();
      this.doc.moveTo(cx, cy + 8).lineTo(cx - 9, cy + 22).stroke();
      this.doc.moveTo(cx, cy + 8).lineTo(cx + 9, cy + 22).stroke();
      this.doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#111111')
        .text(label, cx - 42, cy + 26, { width: 84, align: 'center' });
    };

    const leftActorX = MARGIN + 42;
    const rightActorX = MARGIN + CONTENT_W - 42;
    const actorY = startY + 110;

    drawActor(leftActorX, actorY, 'Admin / HR');
    drawActor(rightActorX, actorY, 'Employee');

    // Admin associations (all 6)
    for (const cy of ucYs) {
      this.doc
        .moveTo(leftActorX + 14, actorY - 2)
        .lineTo(ellipseCx - ellipseRx, cy)
        .strokeColor('#333333')
        .lineWidth(0.8)
        .stroke();
    }

    // Employee associations (Login, Attendance, Leave, Payslips)
    for (const idx of [0, 2, 3, 5]) {
      this.doc
        .moveTo(rightActorX - 14, actorY - 2)
        .lineTo(ellipseCx + ellipseRx, ucYs[idx])
        .strokeColor('#333333')
        .lineWidth(0.8)
        .stroke();
    }
    this.doc.restore();

    this.doc.y = startY + boxH + 10;
    const caption = 'Figure 1: Use Case Diagram of SalaryPayroll';
    this.recordFigure(caption);
    this.doc
      .font('Times-Italic')
      .fontSize(10)
      .fillColor('#111111')
      .text(caption, MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
    this.doc.y += 16;
  }

  drawArchitectureDiagram() {
    this.ensureSpace(260);
    const startY = this.doc.y + 6;
    const boxW = CONTENT_W - 60;
    const boxX = MARGIN + 30;

    this.doc.save();
    this.doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor('#111111')
      .text('Three-Tier Architecture of SalaryPayroll', MARGIN, startY, {
        width: CONTENT_W,
        align: 'center',
      });

    const tiers = [
      {
        title: 'PRESENTATION LAYER — FRONTEND',
        sub: 'React 19 · Vite · Tailwind CSS · Recharts · Electron Desktop',
        detail: 'SalaryPayroll Login · Admin Bento Dashboard · Employee Portal · Payslip Modal',
        y: startY + 22,
      },
      {
        title: 'APPLICATION LAYER — BACKEND',
        sub: 'Node.js · Express.js REST API · Zod Validation',
        detail: 'JWT Auth · bcryptjs · Payroll & Tax Engine · PDFKit Payslips · Audit Logger',
        y: startY + 98,
      },
      {
        title: 'DATABASE LAYER — PERSISTENT STORAGE',
        sub: 'SQLite (sql.js) Relational Database · ACID Transactions',
        detail: 'users · employees · salary_structures · tax_slabs · attendance · leave_requests · payroll · payslips',
        y: startY + 174,
      },
    ];

    for (const t of tiers) {
      this.doc
        .roundedRect(boxX, t.y, boxW, 54, 6)
        .fillAndStroke('#FFFFFF', '#111111');
      this.doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#111111')
        .text(t.title, boxX + 8, t.y + 8, { width: boxW - 16, align: 'center' });
      this.doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#333333')
        .text(t.sub, boxX + 8, t.y + 22, { width: boxW - 16, align: 'center' });
      this.doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#444444')
        .text(t.detail, boxX + 8, t.y + 35, { width: boxW - 16, align: 'center' });
    }

    // Bidirectional arrows between tiers
    const midX = boxX + boxW / 2;
    for (const [y1, y2] of [
      [startY + 76, startY + 98],
      [startY + 152, startY + 174],
    ]) {
      this.doc.moveTo(midX, y1).lineTo(midX, y2).strokeColor('#111111').lineWidth(1.2).stroke();
      // top arrow
      this.doc.moveTo(midX - 4, y1 + 5).lineTo(midX, y1).lineTo(midX + 4, y1 + 5).stroke();
      // bottom arrow
      this.doc.moveTo(midX - 4, y2 - 5).lineTo(midX, y2).lineTo(midX + 4, y2 - 5).stroke();
    }

    this.doc.restore();
    this.doc.y = startY + 236;
    const caption = 'Figure 2: Three-Tier Architecture of SalaryPayroll';
    this.recordFigure(caption);
    this.doc
      .font('Times-Italic')
      .fontSize(10)
      .fillColor('#111111')
      .text(caption, MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
    this.doc.y += 16;
  }

  drawDfdDiagram() {
    this.ensureSpace(225);
    const startY = this.doc.y + 6;
    this.doc.save();
    this.doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor('#111111')
      .text('Data Flow Diagram (Level 0)', MARGIN, startY, {
        width: CONTENT_W,
        align: 'center',
      });

    const boxY = startY + 24;
    // Left external entities
    this.doc.rect(MARGIN + 4, boxY + 8, 108, 44).fillAndStroke('#FFFFFF', '#111111');
    this.doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#111111')
      .text('Administrator / HR', MARGIN + 8, boxY + 15, { width: 100, align: 'center' });
    this.doc
      .font('Helvetica')
      .fontSize(7.2)
      .text('Staff, payroll runs,\nleave reviews, tax setup', MARGIN + 8, boxY + 27, {
        width: 100,
        align: 'center',
      });

    this.doc.rect(MARGIN + 4, boxY + 96, 108, 44).fillAndStroke('#FFFFFF', '#111111');
    this.doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor('#111111')
      .text('Employee', MARGIN + 8, boxY + 103, { width: 100, align: 'center' });
    this.doc
      .font('Helvetica')
      .fontSize(7.2)
      .text('Sign in, check-in,\nleave requests, payslips', MARGIN + 8, boxY + 115, {
        width: 100,
        align: 'center',
      });

    // Center process
    const procX = MARGIN + 168;
    const procY = boxY + 46;
    this.doc.roundedRect(procX, procY, 118, 56, 8).fillAndStroke('#E8F4EA', '#111111');
    this.doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#111111')
      .text('SALARYPAYROLL', procX + 6, procY + 14, { width: 106, align: 'center' });
    this.doc
      .font('Helvetica')
      .fontSize(7.3)
      .text('Web & Desktop System\n(React + Express API)', procX + 6, procY + 28, {
        width: 106,
        align: 'center',
      });

    // Right Data Stores
    const dsX = MARGIN + 340;
    const stores = [
      ['D1: Users & Employees', 'Auth, profiles, pay grades', boxY + 2],
      ['D2: Attendance & Leaves', 'Daily logs, leave balances', boxY + 54],
      ['D3: Payroll & Payslips', 'Cycles, tax, PDF slips', boxY + 106],
    ];
    for (const [title, sub, sy] of stores) {
      this.doc.rect(dsX, sy, 108, 38).fillAndStroke('#FFFFFF', '#111111');
      this.doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#111111').text(title, dsX + 4, sy + 7, { width: 100, align: 'center' });
      this.doc.font('Helvetica').fontSize(7).fillColor('#444444').text(sub, dsX + 4, sy + 20, { width: 100, align: 'center' });
    }

    // Flows left -> center
    this.doc.moveTo(MARGIN + 112, boxY + 30).lineTo(procX, procY + 18).strokeColor('#222222').lineWidth(0.9).stroke();
    this.doc.moveTo(MARGIN + 112, boxY + 118).lineTo(procX, procY + 38).stroke();
    // Flows center -> right
    this.doc.moveTo(procX + 118, procY + 14).lineTo(dsX, boxY + 21).stroke();
    this.doc.moveTo(procX + 118, procY + 28).lineTo(dsX, boxY + 73).stroke();
    this.doc.moveTo(procX + 118, procY + 42).lineTo(dsX, boxY + 125).stroke();

    this.doc.restore();
    this.doc.y = boxY + 156;
    const caption = 'Figure 3: Data Flow Diagram (Level 0)';
    this.recordFigure(caption);
    this.doc
      .font('Times-Italic')
      .fontSize(10)
      .fillColor('#111111')
      .text(caption, MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
    this.doc.y += 16;
  }

  drawErDiagram() {
    this.ensureSpace(220);
    const startY = this.doc.y + 6;
    this.doc.save();
    this.doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor('#111111')
      .text('Entity Relationship Overview of SalaryPayroll', MARGIN, startY, {
        width: CONTENT_W,
        align: 'center',
      });

    const y1 = startY + 22;
    const y2 = startY + 104;

    const entities = [
      { x: MARGIN + 4, y: y1, w: 126, h: 60, name: 'USERS', fields: 'PK id\nemail, password_hash\nrole, is_active' },
      { x: MARGIN + 162, y: y1, w: 132, h: 60, name: 'EMPLOYEES', fields: 'PK id | FK user_id\nemployee_code, hire_date\nFK department_id, designation_id' },
      { x: MARGIN + 324, y: y1, w: 124, h: 60, name: 'SALARY_STRUCTURES', fields: 'PK id | FK employee_id\nbasic_salary, allowances\nprovident_fund_percent' },
      { x: MARGIN + 4, y: y2, w: 126, h: 60, name: 'ATTENDANCE', fields: 'PK id | FK employee_id\nattendance_date, status\ncheck_in, check_out' },
      { x: MARGIN + 162, y: y2, w: 132, h: 60, name: 'PAYROLL', fields: 'PK id | FK employee_id\npay_month, pay_year\ngross_salary, tax, net_salary' },
      { x: MARGIN + 324, y: y2, w: 124, h: 60, name: 'PAYSLIPS', fields: 'PK id | FK payroll_id\npayslip_number\ngenerated_at' },
    ];

    for (const ent of entities) {
      this.doc.rect(ent.x, ent.y, ent.w, ent.h).fillAndStroke('#FFFFFF', '#111111');
      this.doc.moveTo(ent.x, ent.y + 16).lineTo(ent.x + ent.w, ent.y + 16).stroke();
      this.doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#111111').text(ent.name, ent.x + 4, ent.y + 4, { width: ent.w - 8, align: 'center' });
      this.doc.font('Helvetica').fontSize(6.8).fillColor('#333333').text(ent.fields, ent.x + 5, ent.y + 20, { width: ent.w - 10, align: 'center', lineGap: 2 });
    }

    // Connectors
    this.doc.strokeColor('#222222').lineWidth(0.9);
    // USERS -> EMPLOYEES (1:1)
    this.doc.moveTo(MARGIN + 130, y1 + 30).lineTo(MARGIN + 162, y1 + 30).stroke();
    this.doc.font('Helvetica').fontSize(6.8).fillColor('#111111').text('1:1', MARGIN + 135, y1 + 20);
    // EMPLOYEES -> SALARY_STRUCTURES (1:N)
    this.doc.moveTo(MARGIN + 294, y1 + 30).lineTo(MARGIN + 324, y1 + 30).stroke();
    this.doc.text('1:N', MARGIN + 301, y1 + 20);
    // EMPLOYEES -> PAYROLL (1:N)
    this.doc.moveTo(MARGIN + 228, y1 + 60).lineTo(MARGIN + 228, y2).stroke();
    this.doc.text('1:N', MARGIN + 232, y1 + 68);
    // EMPLOYEES -> ATTENDANCE (1:N)
    this.doc.moveTo(MARGIN + 162, y1 + 52).lineTo(MARGIN + 130, y2 + 12).stroke();
    // PAYROLL -> PAYSLIPS (1:1)
    this.doc.moveTo(MARGIN + 294, y2 + 30).lineTo(MARGIN + 324, y2 + 30).stroke();
    this.doc.text('1:1', MARGIN + 301, y2 + 20);

    this.doc.restore();
    this.doc.y = y2 + 72;
    const caption = 'Figure 4: Entity Relationship Overview of SalaryPayroll';
    this.recordFigure(caption);
    this.doc
      .font('Times-Italic')
      .fontSize(10)
      .fillColor('#111111')
      .text(caption, MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
    this.doc.y += 16;
  }

  build() {
    // ================= COVER PAGE =================
    this.addPage('cover');
    this.doc.y = 88;
    this.doc
      .font('Times-Bold')
      .fontSize(13.5)
      .fillColor('#111111')
      .text('Project Proposal on SalaryPayroll – Salary & Payroll Management System', MARGIN, this.doc.y, {
        width: CONTENT_W,
        align: 'center',
      });

    this.doc.y = 195;
    this.doc.font('Times-Bold').fontSize(12).text('Submitted By', MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
    this.doc.y += 28;
    this.doc.font('Times-Roman').fontSize(12).text('Sumina Laksam', MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
    this.doc.y += 120;

    const coverMeta = [
      'Department of Computer Application, Gomendra Multiple College',
      'Affiliated to Purbanchal University',
      'BCA 4th Semester Project Proposal',
      'Supervisor: Mr. Kushal Niroula',
    ];
    for (const line of coverMeta) {
      this.doc.font('Times-Roman').fontSize(12).text(line, MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });
      this.doc.y += 28;
    }

    this.doc.y += 38;
    this.doc.font('Times-Roman').fontSize(12).text('December 2026', MARGIN, this.doc.y, { width: CONTENT_W, align: 'center' });

    // ================= CERTIFICATE OF APPROVAL (i) =================
    this.addPage('roman');
    this.recordToc('Certificate of Approval', 0);
    this.centeredHeading('Certificate of Approval', 14, 18);

    this.para(
      'This is to certify that the project proposal entitled “SalaryPayroll – Salary & Payroll Management System” submitted by Sumina Laksam, student of Bachelor in Computer Application (BCA), 4th Semester, at Gomendra Multiple College, has been approved as a bonafide work carried out in partial fulfilment of the requirements for the degree of Bachelor in Computer Application (BCA) under the affiliation of Purbanchal University.'
    );
    this.para(
      'This proposal has been examined and evaluated and is found to be satisfactory in terms of scope, objectives, and methodology as per the academic standards set by the institution.'
    );
    this.para(
      'We hereby recommend this proposal for further development and implementation as a part of the final project work.'
    );

    const sigY = 475;
    this.doc.font('Times-Roman').fontSize(11);
    // Left Supervisor
    this.doc.text('..................................................', MARGIN + 10, sigY, { width: 190, align: 'center' });
    this.doc.text('Mr. Kushal Niroula', MARGIN + 10, sigY + 16, { width: 190, align: 'center' });
    this.doc.text('Project Supervisor', MARGIN + 10, sigY + 32, { width: 190, align: 'center' });
    this.doc.text('Gomendra Multiple College, Birtamode', MARGIN + 10, sigY + 48, { width: 190, align: 'center' });

    // Right Program Coordinator
    this.doc.text('..................................................', MARGIN + CONTENT_W - 200, sigY, { width: 190, align: 'center' });
    this.doc.text('Mr. Vimal Rajbanshi', MARGIN + CONTENT_W - 200, sigY + 16, { width: 190, align: 'center' });
    this.doc.text('Program Co-ordinator', MARGIN + CONTENT_W - 200, sigY + 32, { width: 190, align: 'center' });
    this.doc.text('Gomendra Multiple College, Birtamode', MARGIN + CONTENT_W - 200, sigY + 48, { width: 190, align: 'center' });

    // Bottom Center Chief
    const chiefY = 635;
    this.doc.text('..................................................', MARGIN, chiefY, { width: CONTENT_W, align: 'center' });
    this.doc.text('Dr. Rupak Khanal', MARGIN, chiefY + 16, { width: CONTENT_W, align: 'center' });
    this.doc.text('College Chief', MARGIN, chiefY + 32, { width: CONTENT_W, align: 'center' });
    this.doc.text('Gomendra Multiple College, Birtamode', MARGIN, chiefY + 48, { width: CONTENT_W, align: 'center' });

    // ================= ACKNOWLEDGEMENT (ii) =================
    this.addPage('roman');
    this.recordToc('Acknowledgement', 0);
    this.centeredHeading('Acknowledgement', 14, 18);

    this.para(
      'We would like to express our sincere gratitude to everyone who supported and guided us in preparing this project proposal titled “SalaryPayroll – Salary & Payroll Management System.” This proposal would not have been possible without the support, guidance, and encouragement of the people around us.'
    );
    this.para(
      'First and foremost, we are deeply thankful to our respected teacher, Mr. Jhalnath Chapagain, and our project supervisor, Mr. Kushal Niroula, for their valuable guidance, patience, and constructive feedback. Their suggestions and explanations helped us understand the project requirements and shape the ideas presented in this proposal.'
    );
    this.para(
      'We would also like to thank our friends and classmates for sharing helpful ideas, suggestions, and motivation throughout the preparation of this project.'
    );
    this.para(
      'Furthermore, we are grateful to Gomendra Multiple College for providing the learning environment, resources, and opportunities that helped us develop our academic and technical knowledge.'
    );

    // ================= ABSTRACT (iii) =================
    this.addPage('roman');
    this.recordToc('Abstract', 0);
    this.centeredHeading('Abstract', 14, 18);

    this.para(
      'In modern organizations, small businesses, and growing institutions, managing employee compensation, daily attendance, leave balances, tax deductions, and monthly payslips is a critical administrative responsibility. Many organizations still rely on manual registers, disconnected spreadsheets, and paper receipts. These informal methods often cause calculation mistakes, delayed disbursements, inconsistent tax deductions, and difficulty retrieving historical salary records.'
    );
    this.para(
      'This proposal presents SalaryPayroll, a full-stack web and desktop salary management application designed to centralize payroll operations and employee self-service on a single secure platform. The application is planned using React, TypeScript, Vite, and Tailwind CSS for the frontend, Node.js and Express.js for the REST API backend, PDFKit for generating downloadable payslips, and SQLite (via sql.js) for persistent relational database storage.'
    );
    this.para(
      'The proposed system organizes workforce data across sixteen normalized SQLite tables, covering user accounts, employee profiles, departments, designations, salary structures, progressive tax slabs, attendance logs, leave requests, payroll cycles, bonuses, deductions, payments, PDF payslips, and audit logs. Role-based access separates Administrator and Employee portals. Passwords are hashed using bcryptjs, authenticated sessions are managed using JSON Web Tokens (JWT), inputs are validated with Zod, and database updates use parameterized queries inside ACID transactions.'
    );
    this.para(
      'The expected outcome is a responsive, warm, and reliable payroll management application featuring interactive dashboards, automated gross-to-net salary computation, instant PDF payslip downloads, and CSV reporting. Optional future extensions such as direct bank transfer API integration, biometric attendance sync, and multi-currency support are identified beyond the initial version.'
    );

    // ================= TABLE OF CONTENTS (iv...) =================
    this.addPage('roman');
    this.recordToc('Table of Contents', 0);
    this.centeredHeading('Table of Contents', 14, 14);
    const tocEntries = this.recorded ? this.recorded.toc : this.placeholderTocEntries();
    this.drawLeaderLines(tocEntries);

    // ================= LIST OF TABLES =================
    this.addPage('roman');
    this.recordToc('List of Tables', 0);
    this.centeredHeading('List of Tables', 14, 14);
    const tableEntries = this.recorded
      ? this.recorded.tables.map((t) => ({ title: t.title, level: 0, page: t.page }))
      : this.placeholderTableEntries();
    this.drawLeaderLines(tableEntries);

    // ================= LIST OF FIGURES =================
    this.addPage('roman');
    this.recordToc('List of Figures', 0);
    this.centeredHeading('List of Figures', 14, 14);
    const figureEntries = this.recorded
      ? this.recorded.figures.map((f) => ({ title: f.title, level: 0, page: f.page }))
      : this.placeholderFigureEntries();
    this.drawLeaderLines(figureEntries);

    // ================= CHAPTER 1: INTRODUCTION =================
    this.chapterHeading(1, 'Introduction');

    this.sectionHeading('1.1', 'Background of the Project');
    this.para(
      'Salary and payroll administration is a core business function for any organization employing full-time or part-time staff. Every pay cycle requires collecting accurate attendance logs, verifying approved and unpaid leave days, applying basic salary and allowances, adding overtime or bonuses, calculating progressive income tax withholdings, and issuing clear payslips to employees.'
    );
    this.para(
      'In many small and medium organizations, payroll processing is still performed manually using spreadsheets, calculator sheets, and separate messaging apps for leave approvals. While spreadsheets can hold basic tables, they lack role-based security, audit trails, automated unpaid-leave deductions, and standardized PDF payslip generation. As staff headcount grows, manual payroll workflows become error-prone and time-consuming.'
    );
    this.para(
      'SalaryPayroll is proposed as an integrated web and desktop application that unifies human resource administration and automated payroll processing. Planned with React and Tailwind CSS on the frontend, Node.js and Express.js on the backend, and SQLite (sql.js) for local persistent storage, the system provides a secure SalaryPayroll Login screen leading into dedicated portals for Administrators and Employees.'
    );
    this.para(
      'Administrators can onboard employees, configure departments, designations, and tax slabs, review leave applications, generate monthly payroll cycles, finalize salaries, record disbursements, and monitor system audit logs. Employees can sign in to view interactive leave balances, check in daily, submit leave requests, inspect compensation history, and download finalized PDF payslips.'
    );

    this.sectionHeading('1.2', 'Problem Statement');
    this.para(
      'Organizations that manage salaries without dedicated payroll software face recurring operational difficulties. Attendance records, leave requests, bonus approvals, and salary adjustments are frequently scattered across paper registers, chats, and separate spreadsheet files.'
    );
    this.para(
      'Calculating gross pay, unpaid leave deductions (loss of pay), provident fund contributions, and progressive income tax slabs manually increases the risk of human error. Even a small formula mistake in a spreadsheet can lead to underpayment, overpayment, or employee dissatisfaction. Furthermore, without immutable finalization and audit logging, administrators cannot easily verify who modified a salary record or when a payment was recorded.'
    );
    this.para(
      'Employees also face inconvenience when they have no self-service portal to check remaining leave days, track approval status for leave applications, log daily check-ins, or download official PDF payslips for banking and tax purposes. Therefore, a structured, secure, and user-friendly SalaryPayroll system is proposed to replace fragmented manual workflows.'
    );

    this.sectionHeading('1.3', 'Objectives of the Project');
    this.para(
      'The primary objective is to design and develop a reliable, secure, and intuitive salary management system named SalaryPayroll using React, TypeScript, Node.js, Express.js, PDFKit, and SQLite.'
    );
    this.bulletList([
      'Provide a clean, role-based SalaryPayroll Login interface supporting Admin and Employee authentication with password visibility toggle and JWT session security.',
      'Build a responsive frontend dashboard using React, Vite, Tailwind CSS, and Recharts featuring interactive KPI cards, compensation trend charts, and an integrated activity calendar.',
      'Develop a REST API using Node.js and Express.js with Zod input validation to manage employees, departments, designations, salary structures, attendance, leaves, and payroll.',
      'Implement a centralized SQLite relational database with 16 normalized tables and parameterized SQL queries executed inside ACID transactions.',
      'Automate monthly payroll generation including basic salary, allowances, overtime pay, bonuses, progressive tax slab calculation, and unpaid leave deductions.',
      'Enable payroll finalization so approved figures become immutable and automatically generate unique numbered PDF payslips via PDFKit.',
      'Allow employees to check in daily, request or cancel leaves, track leave balances, and preview or download PDF payslips.',
      'Provide CSV export capabilities across payroll, employee, attendance, leave, and audit log views alongside automated audit trail logging.',
    ]);

    this.sectionHeading('1.4', 'Scope of the Project');
    this.para(
      'SalaryPayroll is designed as a full-stack web and optional Electron desktop application covering end-to-end organizational payroll and employee self-service workflows. The scope includes the following modules:'
    );
    this.bulletList([
      'Authentication & Role Routing: Secure login using bcryptjs password hashing and JWT tokens, separating Admin HR operations from Employee self-service.',
      'Admin Bento Dashboard: Displays active staff ratios, recent payroll cycles, latest net payroll disbursement, pending leave queues, active tax slabs, monthly payroll trends, and a live schedule calendar.',
      'Employee & Salary Management: Onboarding new staff, updating profiles, assigning departments and designations, toggling active status, and configuring basic pay plus housing, transport, medical, and provident fund structures.',
      'Attendance & Leave Tracking: Recording daily check-in/check-out status, overtime hours, annual leave balances, and administrator approval or rejection of leave requests.',
      'Payroll Cycle & Adjustments: Generating draft monthly payrolls, applying bonuses or deductions, adjusting working days, finalizing payroll runs, and recording payments.',
      'Payslips, Reports & Audit Logs: Generating downloadable PDF payslips, exporting CSV spreadsheets, and recording every sensitive action in an audit log.',
    ]);

    this.sectionHeading('1.5', 'Limitations');
    this.bulletList([
      'The initial version uses an embedded SQLite database (sql.js) suitable for single-organization local or desktop deployment rather than multi-tenant cloud clustering.',
      'Payment recording logs disbursement references (bank transfer, cheque, cash) internally rather than connecting directly to live banking payment gateways.',
      'Daily attendance relies on web portal check-in or administrator entry; direct hardware biometric scanner integration is outside the initial scope.',
      'The accuracy of computed payroll depends on timely employee onboarding, accurate salary structures, and verified attendance and leave entries.',
      'The initial release is developed for academic demonstration and small-to-medium organization workflows and may require dedicated cloud database scaling for enterprise deployment.',
    ]);

    // ================= CHAPTER 2: LITERATURE REVIEW =================
    this.chapterHeading(2, 'Literature Review / Existing System');

    this.sectionHeading('2.1', 'Study of Existing System');
    this.para(
      'At present, many small enterprises, schools, and local offices manage staff payroll using manual attendance registers combined with Microsoft Excel or Google Sheets templates. Each month, an accountant or manager manually counts present days, checks leave notes from emails or messaging apps, types numbers into cells, and calculates salaries one employee at a time.'
    );
    this.para(
      'Payslips are often printed manually, copied into Word templates, or omitted altogether. When employees need proof of income or want to verify deductions, administrative staff must search through old folders or spreadsheet tabs. SalaryPayroll replaces these fragmented steps with a single relational database and guided workflow.'
    );

    this.sectionHeading('2.2', 'Drawbacks of Existing System');
    this.bulletList([
      'High risk of human calculation errors when computing tax slabs, overtime pay, and unpaid leave deductions manually.',
      'Time-consuming monthly repetition of copying employee salaries, allowances, and deductions across spreadsheets.',
      'Lack of role-based access control, exposing sensitive salary files to accidental edits or unauthorized viewing.',
      'No automated audit trail to track who generated, adjusted, or finalized a payroll record.',
      'Difficulty generating uniform, tamper-resistant PDF payslips for every staff member on payday.',
      'Employees have no self-service portal to inspect leave balances, check attendance logs, or download payslips independently.',
    ]);

    this.sectionHeading('2.3', 'Proposed System');
    this.para(
      'SalaryPayroll is proposed as an organized, full-stack payroll management platform built around a clean layered architecture. The frontend single-page application uses React, TypeScript, Vite, and Tailwind CSS to deliver a warm, responsive user interface with zero clutter. The backend uses Node.js and Express.js to expose authenticated REST endpoints protected by JWT verification and Zod schema validation.'
    );
    this.para(
      'All operational records—including users, employees, departments, designations, salary structures, tax slabs, attendance, leave requests, payroll cycles, bonuses, deductions, payments, payslips, and audit logs—are persisted in an embedded SQLite database. Once a payroll cycle is finalized, SalaryPayroll locks monetary values and generates unique numbered PDF payslips using PDFKit.'
    );

    this.sectionHeading('2.4', 'Advantages of Proposed System');
    this.bulletList([
      'Eliminates manual spreadsheet arithmetic through automated gross, tax, unpaid-leave, and net pay calculations.',
      'Centralizes attendance, leave balances, salary structures, and payroll runs in a single normalized database.',
      'Protects account access with bcryptjs password hashing, JWT authentication, and strict role-based authorization.',
      'Prevents accidental double-processing using unique database constraints on monthly payroll periods and atomic ACID transactions.',
      'Provides one-click PDF payslip previews/downloads and sanitized CSV exports safe against spreadsheet formula injection.',
      'Offers an Employee Portal for daily check-in, leave requests, and instant access to payslip history.',
    ]);

    // ================= CHAPTER 3: SYSTEM REQUIREMENTS =================
    this.chapterHeading(3, 'System Requirements');

    this.sectionHeading('3.1', 'Hardware Requirements');
    this.para(
      'SalaryPayroll is lightweight and designed to run smoothly on standard desktop or laptop computers without specialized server hardware. The hardware requirements for development and execution are listed in Table 1.'
    );
    this.drawTable(
      ['Hardware Component', 'Minimum Requirement', 'Recommended Requirement'],
      [
        ['Processor', 'Dual-core Intel or AMD, 1.8 GHz or higher', 'Modern multi-core processor (i5 / Ryzen 5 or above)'],
        ['RAM', '4 GB', '8 GB or higher'],
        ['Storage', '2 GB free disk space', 'SSD with 5 GB+ free space for packages and SQLite backups'],
        ['Input / Output', 'Keyboard, mouse/touchpad, 1280×720 display', 'Standard desktop or laptop (1920×1080 display)'],
        ['Network', 'Localhost / LAN connection for multi-device use', 'Stable internet/LAN connection for package setup & updates'],
      ],
      [130, 155, 166],
      'Table 1: Hardware Requirements'
    );

    this.sectionHeading('3.2', 'Software Requirements');
    this.para(
      'The application relies exclusively on reliable, open-source technologies and packages. The software environment is summarized in Table 2.'
    );
    this.drawTable(
      ['Software', 'Purpose / Requirement'],
      [
        ['Operating System', 'Windows 10/11, Linux (Ubuntu/Debian), or macOS'],
        ['Runtime', 'Node.js v20+ with npm and tsx TypeScript runner'],
        ['Frontend', 'React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons'],
        ['Backend', 'Node.js and Express.js v5 for REST API routing and middleware'],
        ['Database', 'Embedded SQLite 3 powered by sql.js (zero external DB server required)'],
        ['PDF & Security', 'PDFKit for payslips; bcryptjs, jsonwebtoken, helmet, cors, zod'],
        ['Desktop Wrapper', 'Electron & electron-builder (optional desktop installer packaging)'],
        ['Code Editor & VCS', 'Visual Studio Code, Git, and GitHub'],
      ],
      [140, 311],
      'Table 2: Software Requirements'
    );

    this.sectionHeading('3.3', 'Functional Requirements');
    this.para(
      'Functional requirements define the core capabilities and user interactions expected from SalaryPayroll, as listed in Table 3.'
    );
    this.drawTable(
      ['No.', 'Functional Requirement', 'Description'],
      [
        ['1', 'Role-Based Login', 'Admin and Employee users sign in securely via SalaryPayroll Login with email and password.'],
        ['2', 'Employee Onboarding', 'Admin creates employee accounts, assigns codes, departments, designations, and initial salary structures.'],
        ['3', 'Salary & Tax Setup', 'Admin manages progressive annual tax slabs, allowances, and provident fund percentages.'],
        ['4', 'Attendance Logging', 'Employees check in daily; Admins mark or update attendance statuses and overtime hours.'],
        ['5', 'Leave Management', 'Employees submit and cancel leave requests; Admins approve or reject them with automatic balance updates.'],
        ['6', 'Payroll Generation', 'Admin generates monthly draft payrolls computing gross pay, tax deductions, and loss-of-pay deductions.'],
        ['7', 'Adjustments & Finalize', 'Admin applies bonuses/deductions, locks finalized payroll figures, and records disbursement payments.'],
        ['8', 'PDF Payslips', 'System generates unique numbered PDF payslips viewable in-app and downloadable as PDF files.'],
        ['9', 'CSV Data Exports', 'Authorized users export payroll cycles, trends, staff lists, attendance, leaves, and audit logs to CSV.'],
        ['10', 'Audit Trail Logging', 'System records sensitive mutations (login, onboarding, payroll actions, status changes) with timestamps.'],
      ],
      [34, 130, 287],
      'Table 3: Functional Requirements'
    );

    this.sectionHeading('3.4', 'Non-Functional Requirements');
    this.bulletList([
      'Usability: Clean, warm visual hierarchy with clear labels, readable tabular numerals, and intuitive sidebar navigation.',
      'Responsiveness: Adaptive Bento dashboard layout and collapsible navigation drawer for desktop, tablet, and mobile screens.',
      'Security: Bcrypt password hashing, signed JWT authentication, rate-limited auth routes, Helmet headers, Zod input validation, and parameterized SQL queries.',
      'Data Integrity: Foreign key enforcement (PRAGMA foreign_keys = ON), unique period constraints, and atomic ACID database transactions.',
      'Reliability: Graceful validation error banners and safe atomic temporary-file writes when persisting the SQLite database file.',
      'Maintainability: Modular separation between controllers, models, payroll/PDF services, middleware, and React page components.',
    ]);

    // ================= CHAPTER 4: SYSTEM ANALYSIS =================
    this.chapterHeading(4, 'System Analysis');

    this.sectionHeading('4.1', 'Feasibility Study');
    this.subHeading('Technical Feasibility');
    this.para(
      'The project is technically feasible because React, TypeScript, Node.js, Express.js, PDFKit, and SQLite (sql.js) are mature, well-documented technologies. Unlike external database servers that require separate installation and port configuration, sql.js runs embedded inside Node.js and persists cleanly to a single local database file, simplifying setup across Windows, Linux, and macOS.'
    );
    this.subHeading('Economic Feasibility');
    this.para(
      'The project is economically feasible because every framework, compiler, library, and development tool used in SalaryPayroll is free and open source. No commercial database licenses, proprietary reporting engines, or paid hosting plans are required to develop, test, and run the application.'
    );
    this.subHeading('Operational Feasibility');
    this.para(
      'The system is operationally feasible for both HR administrators and employees. Familiar login forms, guided modals, status badges, one-click PDF downloads, and an interactive calendar allow staff with basic computer skills to adopt the application with minimal training.'
    );

    this.sectionHeading('4.2', 'System Flow / Workflow');
    this.para(
      'The operational workflow begins on the SalaryPayroll Login screen, where an Administrator or Employee selects their role and authenticates. Once authenticated, the backend issues a JWT token used on all subsequent API requests.'
    );
    this.para(
      'Administrators configure organizational departments, designations, and tax slabs, onboard employees with base salary structures, review leave requests, and trigger monthly payroll generation. The payroll engine pulls attendance records, approved unpaid leaves, bonuses, deductions, and progressive tax slabs inside a database transaction to compute net pay. Once finalized, payslips become available for instant PDF download.'
    );
    this.drawTable(
      ['Step', 'User / System Action', 'Expected Result'],
      [
        ['1', 'Open SalaryPayroll in browser or desktop app', 'SalaryPayroll Login screen is displayed.'],
        ['2', 'Authenticate as Admin or Employee', 'Credentials verified; JWT issued; role dashboard opens.'],
        ['3', 'Admin onboards staff & salary structures', 'Records saved in users, employees, and salary_structures.'],
        ['4', 'Employees log attendance & leave requests', 'Entries stored in attendance and leave_requests tables.'],
        ['5', 'Admin reviews pending leave applications', 'Leave status updated and balances recalculated atomically.'],
        ['6', 'Admin generates monthly payroll cycle', 'Gross salary, tax, and unpaid-leave deductions computed.'],
        ['7', 'Admin finalizes cycle & records payment', 'Payroll locked; unique PDF payslip numbers generated.'],
        ['8', 'Employee opens Payslips & exports PDF', 'PDFKit streams formatted payslip statement for download.'],
      ],
      [42, 195, 214]
    );

    this.sectionHeading('4.3', 'Use Case Diagram and Description');
    this.para(
      'The primary actors interacting with SalaryPayroll are the Administrator (HR / Payroll Manager) and the Employee. Figure 1 illustrates the core use cases supported by each actor inside the system boundary.'
    );
    this.drawUseCaseDiagram();
    this.para(
      'The Administrator manages organizational setup, employee profiles, salary structures, leave approvals, payroll generation, finalization, payment recording, and audit inspection. The Employee signs in, views dashboard metrics, logs daily attendance, submits leave requests, updates basic contact info, and downloads finalized PDF payslips.'
    );

    // ================= CHAPTER 5: SYSTEM DESIGN =================
    this.chapterHeading(5, 'System Design');

    this.sectionHeading('5.1', 'Architecture Diagram');
    this.para(
      'SalaryPayroll follows a clean three-tier client–server architecture separating presentation, business logic, and relational data storage so each layer remains modular and testable.'
    );
    this.para(
      'Presentation Layer (Frontend): Built with React 19, TypeScript, Vite, and Tailwind CSS. It provides the login view, Admin Bento Dashboard, Employee Portal, modal forms, Recharts visualizations, and CSV export triggers.'
    );
    this.para(
      'Application Layer (Backend): Built with Node.js and Express.js. It handles JWT verification, role authorization, Zod request validation, progressive tax and payroll calculation services, PDFKit payslip streaming, and audit logging.'
    );
    this.para(
      'Data Access & Database Layer: Uses sql.js with parameterized queries and atomic transactions persisted to salaryall.db.'
    );
    this.drawArchitectureDiagram();

    this.sectionHeading('5.2', 'Data Flow Diagram (Level 0)');
    this.para(
      'The Level 0 Data Flow Diagram depicts SalaryPayroll as a central processing system exchanging data between external actors (Administrator and Employee) and persistent database stores covering accounts, attendance, leaves, and payroll records.'
    );
    this.drawDfdDiagram();

    this.sectionHeading('5.3', 'Entity Relationship Diagram');
    this.para(
      'The relational schema connects user login credentials to employee profiles, salary structures, daily attendance logs, leave balances, payroll runs, and generated payslips using strict primary and foreign key constraints, as shown in Figure 4.'
    );
    this.drawErDiagram();

    this.sectionHeading('5.4', 'Database Design (Tables and Schema)');
    this.subHeading('5.4.1 Database Schema', true);
    this.para(
      'SQLite 3 (via sql.js) serves as the relational database engine with foreign key enforcement enabled. All monetary columns use fixed precision DECIMAL(12, 2) formatting, and status columns enforce valid values via SQL CHECK constraints.'
    );

    this.subHeading('5.4.2 Planned SQLite Database Tables', true);
    this.drawTable(
      ['Table Name', 'Main Purpose', 'Important Keys'],
      [
        ['users', 'Stores login credentials, roles, and active status.', 'id (PK), email (UNIQUE)'],
        ['employees', 'Stores personal, department, designation, and bank info.', 'id (PK), user_id (FK), employee_code'],
        ['departments & designations', 'Organizational departments and job title hierarchy.', 'id (PK), name / title (UNIQUE)'],
        ['salary_structures', 'Base pay, allowances, and provident fund rate.', 'id (PK), employee_id (FK)'],
        ['tax_slabs', 'Progressive annual income tax brackets.', 'id (PK), slab_name (UNIQUE)'],
        ['attendance', 'Daily check-in, check-out, status, and overtime.', 'id (PK), UNIQUE(employee_id, date)'],
        ['leave_types, balances, requests', 'Leave categories, yearly quotas, and approval queue.', 'id (PK), employee_id (FK)'],
        ['payroll, bonuses, deductions', 'Monthly gross-to-net cycles and adjustments.', 'id (PK), UNIQUE(emp, month, year)'],
        ['payments & payslips', 'Disbursement references and numbered PDF slip metadata.', 'id (PK), payroll_id (FK)'],
        ['audit_logs', 'Immutable activity history across system operations.', 'id (PK), user_id (FK)'],
      ],
      [150, 175, 126],
      'Table 4: Planned SQLite Database Tables'
    );

    this.subHeading('5.4.3 Detailed Column Specifications', true);
    this.drawTable(
      ['Table', 'Column', 'Data Type', 'Description / Constraint'],
      [
        ['users', 'id', 'INTEGER', 'Primary key; auto increment.'],
        ['users', 'email', 'TEXT', 'Unique login email; NOT NULL.'],
        ['users', 'password_hash', 'TEXT', 'Bcrypt hashed password; NOT NULL.'],
        ['users', 'role', 'TEXT', "CHECK (role IN ('admin', 'employee'))."],
        ['employees', 'id', 'INTEGER', 'Primary key; auto increment.'],
        ['employees', 'user_id', 'INTEGER', 'Unique FK referencing users(id).'],
        ['employees', 'employee_code', 'TEXT', 'Unique staff identifier (e.g., EMP-001).'],
        ['employees', 'department_id', 'INTEGER', 'FK referencing departments(id).'],
        ['salary_structures', 'basic_salary', 'DECIMAL(12,2)', 'Base monthly salary; NOT NULL.'],
        ['salary_structures', 'provident_fund_percent', 'DECIMAL(5,2)', 'Employee PF deduction percentage.'],
        ['attendance', 'attendance_date', 'TEXT', 'ISO date YYYY-MM-DD; unique per staff/day.'],
        ['attendance', 'status', 'TEXT', 'present, absent, half_day, late, holiday, on_leave.'],
        ['leave_requests', 'total_days', 'DECIMAL(5,2)', 'Requested leave duration in days.'],
        ['leave_requests', 'status', 'TEXT', 'pending, approved, rejected, cancelled.'],
        ['payroll', 'gross_salary', 'DECIMAL(12,2)', 'Basic + allowances + overtime + bonuses.'],
        ['payroll', 'tax_deduction', 'DECIMAL(12,2)', 'Computed from active tax_slabs brackets.'],
        ['payroll', 'net_salary', 'DECIMAL(12,2)', 'Gross minus tax, LOP, and other deductions.'],
        ['payroll', 'status', 'TEXT', 'draft, finalized, or paid.'],
        ['payslips', 'payslip_number', 'TEXT', 'Unique reference code for PDF statement.'],
        ['audit_logs', 'action', 'TEXT', 'Recorded event name and JSON details.'],
      ],
      [96, 114, 78, 163],
      'Table 5: Detailed Database Column Specifications'
    );

    this.subHeading('5.4.4 Normalization', true);
    this.para(
      'First Normal Form (1NF): Every table stores atomic scalar values in each column with no repeating attribute groups. Bonuses, deductions, attendance entries, and leave requests each reside in dedicated child tables.'
    );
    this.para(
      'Second Normal Form (2NF): Every table defines a single-column surrogate primary key (id), ensuring all non-key attributes depend completely on the primary key.'
    );
    this.para(
      'Third Normal Form (3NF): Transitive dependencies are eliminated by separating departments, designations, tax slabs, salary structures, and user authentication accounts from employee and payroll records.'
    );

    this.subHeading('5.4.5 Database Constraints and Security', true);
    this.bulletList([
      'Primary & Foreign Keys: Enforced via PRAGMA foreign_keys = ON to prevent orphaned child records.',
      'Unique Constraints: Prevent duplicate emails, employee codes, daily attendance entries, and duplicate monthly payroll rows.',
      'Check Constraints: Validate role, employment_status, attendance status, leave status, payroll status, and payment method.',
      'ACID Transactions: Leave approvals and payroll finalization wrap multi-table updates in serialized BEGIN IMMEDIATE ... COMMIT blocks.',
      'Parameterized SQL Queries: All SQL statements bind parameters rather than concatenating user input.',
    ]);

    this.sectionHeading('5.5', 'UML / Module Design');
    this.para(
      'The codebase is cleanly partitioned into functional modules so authentication, payroll math, PDF rendering, and frontend views remain independent:'
    );
    this.drawTable(
      ['Module', 'Main Responsibilities'],
      [
        ['Authentication Module', 'Role-based login, password hashing (bcryptjs), JWT signing and middleware verification.'],
        ['Employee & Org Module', 'Staff onboarding, profile updates, departments, designations, salary structures, tax slabs.'],
        ['Attendance & Leave Module', 'Daily check-in/out tracking, leave balance tracking, request submission, and admin review.'],
        ['Payroll Engine Module', 'Monthly draft calculation, overtime, bonuses, deductions, progressive tax, finalization.'],
        ['Payslip & Export Module', 'PDFKit payslip streaming and CSV spreadsheet export with formula-injection protection.'],
        ['Database & Audit Module', 'SQLite connection management, ACID transactions, disk persistence, and audit logging.'],
      ],
      [145, 306]
    );

    // ================= CHAPTER 6: IMPLEMENTATION =================
    this.chapterHeading(6, 'System Design and Implementation');

    this.sectionHeading('6.1', 'Technology Stack');
    this.drawTable(
      ['Technology', 'Role in the Project'],
      [
        ['React 19 & TypeScript', 'Builds type-safe, modular UI components for Admin and Employee views.'],
        ['Vite & Tailwind CSS v4', 'Provides fast bundling and a cohesive warm coral-and-apricot design system.'],
        ['Recharts & Lucide Icons', 'Renders interactive compensation area charts and crisp navigation icons.'],
        ['Node.js & Express.js v5', 'Powers the backend server and RESTful API endpoints.'],
        ['SQLite (sql.js)', 'Maintains persistent relational records in a portable single-file database.'],
        ['PDFKit', 'Generates printable, itemized PDF salary statements on demand.'],
        ['bcryptjs & jsonwebtoken', 'Secures passwords and authenticates stateless API sessions.'],
        ['Zod & Helmet', 'Validates API request payloads and enforces HTTP security headers.'],
        ['Electron', 'Optional cross-platform desktop packaging for Windows, Linux, and macOS.'],
      ],
      [145, 306]
    );

    this.sectionHeading('6.2', 'Module Description');
    this.subHeading('Authentication Module');
    this.para(
      'Handles initial administrator bootstrap, credential verification on the SalaryPayroll Login screen, password changes, and JWT authorization middleware across protected endpoints.'
    );
    this.subHeading('Employee & Salary Structure Module');
    this.para(
      'Allows administrators to create employee records alongside their user account in one atomic transaction, assign departments and job designations, and maintain versioned salary structures.'
    );
    this.subHeading('Attendance & Leave Module');
    this.para(
      'Tracks daily attendance status and overtime hours. Employees submit leave applications validated against leave types, while administrators review pending requests and automatically update remaining leave balances.'
    );
    this.subHeading('Payroll & Tax Engine Module');
    this.para(
      'Computes working days, unpaid leave deductions, basic salary, allowances, overtime, bonuses, and annualized progressive tax slab deductions. Draft rows can be adjusted before finalization locks the figures.'
    );
    this.subHeading('Payslip PDF & Reporting Module');
    this.para(
      'Uses PDFKit to generate structured payslips displaying employee details, itemized earnings, itemized deductions, and net disbursement pay, while ExportTable converts operational tables into downloadable CSV files.'
    );
    this.subHeading('Database & Audit Module');
    this.para(
      'Initializes schema.sql and seed.sql automatically on startup, enforces foreign keys, serializes ACID transactions, and persists changes atomically to disk while logging key actions to audit_logs.'
    );

    this.sectionHeading('6.3', 'Interface Design');
    this.para(
      'The user interface adopts a warm, approachable modern design using an apricot sidebar (#FFB86A), coral-orange interactive highlights (#FF6B35), soft neutral surfaces (#FAF8F5), and high-contrast dark typography (#18181B).'
    );
    this.bulletList([
      'SalaryPayroll Login: Clean white authentication card over a dotted apricot backdrop with Admin/Employee role toggle, email/password inputs, and show/hide password eye icon.',
      'Admin Bento Dashboard: Active Staff donut ring, Recent Payrolls split card, Leave Queue card, Tax Slabs summary, Monthly Payroll Trend chart, and interactive Activity Calendar.',
      'Employee Portal: Leave Balance donut card, My Pay Stubs split card, Today’s Attendance one-click check-in card, Payslip Documents preview, Compensation History chart, and personal schedule calendar.',
      'Dedicated Management Views: Streamlined tabs for Employees, Payroll Cycle, Attendance & Leaves, Departments & Tax, and Audit Logs.',
    ]);

    // ================= CHAPTER 7: TESTING =================
    this.chapterHeading(7, 'Testing');

    this.sectionHeading('7.1', 'Testing Strategy');
    this.para(
      'Testing verifies that all core modules of SalaryPayroll operate reliably both independently and together across the React frontend, Express API, and SQLite database.'
    );
    this.bulletList([
      'Unit Testing: Verify progressive tax slab calculation, unpaid leave deductions, password hashing, and Zod validation schemas.',
      'Integration Testing: Confirm frontend API requests properly update SQLite tables and return expected status codes.',
      'Functional Testing: Validate login, employee onboarding, attendance check-in, leave approval, payroll generation, finalization, and PDF downloads.',
      'Security Testing: Verify role-based access guards prevent employees from accessing admin payroll routes and confirm invalid tokens are rejected.',
      'Responsive Testing: Inspect dashboard cards, tables, and mobile drawer navigation across desktop and smaller viewports.',
    ]);

    this.sectionHeading('7.2', 'Test Cases');
    this.drawTable(
      ['Test ID', 'Test Scenario', 'Test Input / Action', 'Expected Result'],
      [
        ['TC-01', 'Admin login', 'Enter valid admin email & password.', 'Authenticated; Admin dashboard opens.'],
        ['TC-02', 'Invalid login', 'Enter wrong password on login page.', 'System displays invalid credentials error.'],
        ['TC-03', 'Password visibility', 'Click eye icon in password field.', 'Password text toggles visible / hidden.'],
        ['TC-04', 'Onboard employee', 'Submit valid staff & salary details.', 'Employee, user, and salary saved atomically.'],
        ['TC-05', 'Duplicate email', 'Onboard staff with existing email.', 'System rejects with conflict error message.'],
        ['TC-06', 'Daily check-in', 'Employee clicks Check In Today.', 'Attendance row created with check-in time.'],
        ['TC-07', 'Apply & approve leave', 'Submit leave; Admin clicks Approve.', 'Status becomes approved; balance deducted.'],
        ['TC-08', 'Generate payroll', 'Select month/year & run generation.', 'Draft payroll rows created with tax & net pay.'],
        ['TC-09', 'Finalize payroll', 'Admin finalizes generated cycle.', 'Records locked; payslip numbers assigned.'],
        ['TC-10', 'Download PDF payslip', 'Click View & Download PDF.', 'PDFKit downloads valid .pdf salary slip.'],
        ['TC-11', 'CSV export', 'Click Export button on dashboard/table.', 'Sanitized .csv report downloads cleanly.'],
        ['TC-12', 'Role protection', 'Employee calls admin payroll endpoint.', 'API rejects request with HTTP 403 Forbidden.'],
      ],
      [48, 102, 145, 156],
      'Table 6: Test Cases'
    );

    this.sectionHeading('7.3', 'Expected Test Results');
    this.para(
      'All valid administrative and employee workflows are expected to persist accurately in SQLite and reflect immediately on the dashboard. Invalid inputs, unauthorized role requests, and duplicate submissions must be rejected cleanly with descriptive user-facing error messages.'
    );

    this.sectionHeading('7.4', 'Error Handling');
    this.para(
      'Centralized Express error middleware catches validation errors, database constraint violations, and unexpected runtime faults, returning safe JSON error messages without exposing stack traces, SQL internals, or password hashes to the client interface.'
    );

    // ================= CHAPTER 8: EXPECTED RESULTS =================
    this.chapterHeading(8, 'Expected Results and Discussion');

    this.sectionHeading('8.1', 'Expected Output Screens');
    this.bulletList([
      'SalaryPayroll Login Screen: Role-selectable authentication form with warm apricot backdrop and password toggle.',
      'Admin Bento Dashboard: Visual workforce overview, payroll trend curve, leave queue alert, and interactive schedule calendar.',
      'Payroll Cycle Screen: Draft generation, bonus/deduction adjustments, finalization controls, and payment logging.',
      'Employee Portal & Payslip Modal: Self-service attendance check-in, leave requests, compensation chart, and instant PDF payslip viewer.',
    ]);

    this.sectionHeading('8.2', 'Expected Performance');
    this.para(
      'Because SQLite runs embedded in-process via sql.js without network database latency, common queries such as login verification, employee filtering, dashboard loading, and monthly payroll generation for dozens or hundreds of staff complete within milliseconds on standard hardware.'
    );

    this.sectionHeading('8.3', 'Expected User Feedback');
    this.para(
      'Users are expected to find the warm, unified design clear and effortless to navigate. Replacing multi-sheet manual calculations with guided forms, live calendar indicators, and one-click PDF payslips directly reduces administrative workload and improves salary transparency.'
    );

    this.sectionHeading('8.4', 'Expected Outcomes');
    this.bulletList([
      'Accurate, automated calculation of gross salary, progressive tax withholdings, unpaid leave deductions, and net pay.',
      'Centralized, normalized storage of HR, attendance, leave, and financial payroll records in SQLite.',
      'Tamper-resistant finalized payslips generated cleanly in standard PDF format.',
      'Clear separation between Admin control and Employee self-service backed by JWT security.',
      'Practical full-stack engineering experience spanning React, TypeScript, Express.js, SQLite, PDFKit, and Electron.',
    ]);

    // ================= CHAPTER 9: CONCLUSION =================
    this.chapterHeading(9, 'Conclusion and Future Scope');

    this.sectionHeading('9.1', 'Conclusion');
    this.para(
      'SalaryPayroll provides a complete, modern solution for managing employee compensation, attendance, leaves, taxes, and payslips within a unified full-stack application. By automating error-prone calculations and centralizing records inside a relational SQLite database, the system replaces informal manual spreadsheets with an auditable, secure, and user-friendly workflow.'
    );
    this.para(
      'Built on React, TypeScript, Node.js, Express.js, and PDFKit, the modular architecture delivers immediate value for day-to-day payroll administration while keeping the codebase well-structured for academic review and future expansion.'
    );

    this.sectionHeading('9.2', 'Future Enhancements');
    this.bulletList([
      'Direct Bank Transfer Integration: Connect payment disbursements to local banking or digital wallet APIs.',
      'Biometric & QR Attendance Sync: Import daily check-in logs automatically from hardware scanners or QR terminals.',
      'Multi-Currency & Multi-Branch Payroll: Support organizations operating across multiple currencies and regional tax regimes.',
      'Email Payslip Delivery: Automatically email encrypted PDF payslips to employees upon cycle finalization.',
      'Cloud PostgreSQL Sync: Optional cloud database connector for distributed multi-office enterprises.',
    ]);

    // ================= PROJECT TIMELINE =================
    this.addPage('arabic');
    this.recordToc('Project Timeline', 0);
    this.centeredHeading('Project Timeline', 14, 14);
    this.para(
      'The proposed development work is organized into an eight-week schedule. The timeline may be adjusted according to project milestones and academic review feedback.'
    );
    this.drawTable(
      ['Activity', 'Planned Duration', 'Main Work'],
      [
        ['Requirement Analysis', '1 Week', 'Identify payroll rules, tax formulas, roles, and system features.'],
        ['System Design', '1 Week', 'Design 3-tier architecture, DFDs, ER schema, and UI wireframes.'],
        ['Backend & Database', '2 Weeks', 'Implement SQLite schema, auth, attendance, leaves, and payroll engine.'],
        ['Frontend & PDF UI', '2 Weeks', 'Build Login, Bento Dashboards, Employee Portal, and PDFKit slips.'],
        ['Testing & Debugging', '1 Week', 'Verify test cases, security roles, CSV/PDF exports, and responsiveness.'],
        ['Documentation & Review', '1 Week', 'Finalize project report, diagrams, and presentation materials.'],
        ['Final Submission', 'Scheduled', 'Final evaluation and submission of complete project deliverables.'],
      ],
      [130, 95, 226],
      'Table 7: Project Timeline'
    );

    // ================= REFERENCES =================
    this.addPage('arabic');
    this.recordToc('References', 0);
    this.centeredHeading('References', 14, 16);

    const refs = [
      '1. React Documentation. https://react.dev. Used for building modular components, state hooks, and context providers.',
      '2. Node.js Documentation. https://nodejs.org/en/docs. Used for server runtime APIs, file system persistence, and ES modules.',
      '3. Express.js Documentation. https://expressjs.com. Used for REST API routing, middleware chaining, and error handling.',
      '4. SQLite Documentation & sql.js. https://www.sqlite.org/docs.html. Used for relational schema design, constraints, and transactions.',
      '5. PDFKit Documentation. https://pdfkit.org. Used for programmatic generation of downloadable PDF salary payslips.',
      '6. Vite & Tailwind CSS Documentation. https://vite.dev and https://tailwindcss.com. Used for frontend tooling and responsive styling.',
      '7. JSON Web Token Introduction. https://jwt.io/introduction. Used for designing stateless role-based session authentication.',
      '8. Class Notes and Lecturer Guidance. Course lectures and supervision sessions at Gomendra Multiple College supported the planning and structure of this project.',
    ];
    for (const r of refs) {
      this.para(r, { indent: 0, lineGap: 6, after: 10 });
    }

    return { toc: this.toc, tables: this.tables, figures: this.figures };
  }

  placeholderTocEntries() {
    return [
      { title: 'Certificate of Approval', level: 0, page: 'i' },
      { title: 'Acknowledgement', level: 0, page: 'ii' },
      { title: 'Abstract', level: 0, page: 'iii' },
      { title: 'Table of Contents', level: 0, page: 'iv' },
      { title: 'List of Tables', level: 0, page: 'vii' },
      { title: 'List of Figures', level: 0, page: 'viii' },
      { title: 'Chapter 1: Introduction', level: 0, page: '1' },
      { title: '1.1 Background of the Project', level: 1, page: '1' },
      { title: '1.2 Problem Statement', level: 1, page: '2' },
      { title: '1.3 Objectives of the Project', level: 1, page: '2' },
      { title: '1.4 Scope of the Project', level: 1, page: '3' },
      { title: '1.5 Limitations', level: 1, page: '4' },
      { title: 'Chapter 2: Literature Review / Existing System', level: 0, page: '5' },
      { title: '2.1 Study of Existing System', level: 1, page: '5' },
      { title: '2.2 Drawbacks of Existing System', level: 1, page: '5' },
      { title: '2.3 Proposed System', level: 1, page: '6' },
      { title: '2.4 Advantages of Proposed System', level: 1, page: '6' },
      { title: 'Chapter 3: System Requirements', level: 0, page: '7' },
      { title: '3.1 Hardware Requirements', level: 1, page: '7' },
      { title: '3.2 Software Requirements', level: 1, page: '7' },
      { title: '3.3 Functional Requirements', level: 1, page: '8' },
      { title: '3.4 Non-Functional Requirements', level: 1, page: '9' },
      { title: 'Chapter 4: System Analysis', level: 0, page: '10' },
      { title: '4.1 Feasibility Study', level: 1, page: '10' },
      { title: '4.2 System Flow / Workflow', level: 1, page: '10' },
      { title: '4.3 Use Case Diagram and Description', level: 1, page: '11' },
      { title: 'Chapter 5: System Design', level: 0, page: '12' },
      { title: '5.1 Architecture Diagram', level: 1, page: '12' },
      { title: '5.2 Data Flow Diagram (Level 0)', level: 1, page: '13' },
      { title: '5.3 Entity Relationship Diagram', level: 1, page: '14' },
      { title: '5.4 Database Design (Tables and Schema)', level: 1, page: '14' },
      { title: '5.4.1 Database Schema', level: 2, page: '14' },
      { title: '5.4.2 Planned SQLite Database Tables', level: 2, page: '15' },
      { title: '5.4.3 Detailed Column Specifications', level: 2, page: '15' },
      { title: '5.4.4 Normalization', level: 2, page: '16' },
      { title: '5.4.5 Database Constraints and Security', level: 2, page: '17' },
      { title: '5.5 UML / Module Design', level: 1, page: '17' },
      { title: 'Chapter 6: System Design and Implementation', level: 0, page: '18' },
      { title: '6.1 Technology Stack', level: 1, page: '18' },
      { title: '6.2 Module Description', level: 1, page: '19' },
      { title: '6.3 Interface Design', level: 1, page: '20' },
      { title: 'Chapter 7: Testing', level: 0, page: '21' },
      { title: '7.1 Testing Strategy', level: 1, page: '21' },
      { title: '7.2 Test Cases', level: 1, page: '21' },
      { title: '7.3 Expected Test Results', level: 1, page: '22' },
      { title: '7.4 Error Handling', level: 1, page: '22' },
      { title: 'Chapter 8: Expected Results and Discussion', level: 0, page: '23' },
      { title: '8.1 Expected Output Screens', level: 1, page: '23' },
      { title: '8.2 Expected Performance', level: 1, page: '23' },
      { title: '8.3 Expected User Feedback', level: 1, page: '24' },
      { title: '8.4 Expected Outcomes', level: 1, page: '24' },
      { title: 'Chapter 9: Conclusion and Future Scope', level: 0, page: '25' },
      { title: '9.1 Conclusion', level: 1, page: '25' },
      { title: '9.2 Future Enhancements', level: 1, page: '25' },
      { title: 'Project Timeline', level: 0, page: '26' },
      { title: 'References', level: 0, page: '27' },
    ];
  }

  placeholderTableEntries() {
    return Array.from({ length: 7 }, (_, i) => ({
      title: `Table ${i + 1}: Placeholder`,
      level: 0,
      page: '1',
    }));
  }

  placeholderFigureEntries() {
    return Array.from({ length: 4 }, (_, i) => ({
      title: `Figure ${i + 1}: Placeholder`,
      level: 0,
      page: '1',
    }));
  }
}

async function generate() {
  // Pass 1: measure exact page numbers
  const pass1 = new ProposalBuilder(null);
  pass1.doc.on('data', () => {});
  const recorded = pass1.build();
  pass1.doc.end();

  // Pass 2: render final PDF with exact TOC, List of Tables, List of Figures page numbers
  const pass2 = new ProposalBuilder(recorded);
  const chunks = [];
  await new Promise((resolve, reject) => {
    pass2.doc.on('data', (c) => chunks.push(c));
    pass2.doc.on('end', resolve);
    pass2.doc.on('error', reject);
    pass2.build();
    pass2.doc.end();
  });

  const pdfBuffer = Buffer.concat(chunks);
  for (const outPath of OUTPUT_PATHS) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, pdfBuffer);
    console.log(`[proposal] Wrote ${outPath} (${pdfBuffer.length} bytes, ${pass2.pageIndex} pages)`);
  }
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
