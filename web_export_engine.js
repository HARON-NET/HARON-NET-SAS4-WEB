/* HARON NET Web — Native Export Engine (Real XLSX OOXML RTL + Print PDF A4 RTL)
   Supports: Debts Ledger Export & Subscriber Activation Receipt Export */
(function () {
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function makeZipStore(files) {
    const te = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const now = new Date();
    const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

    for (const f of files) {
      const nameBytes = te.encode(f.name);
      const dataBytes = typeof f.content === "string" ? te.encode(f.content) : f.content;
      const crc = crc32(dataBytes);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      localParts.push(lh, dataBytes);
      centralParts.push(ch);
      offset += lh.length + dataBytes.length;
    }

    let cdSize = 0;
    for (const c of centralParts) cdSize += c.length;

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const out = new Uint8Array(offset + cdSize + 22);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(eocd, pos);
    return out;
  }

  function escXml(v) {
    return String(v == null ? "" : v)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  function escHtmlSafe(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function colLetter(n) {
    let s = "";
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function fmtMoney(v) {
    return Math.round(Number(v || 0)).toLocaleString("en-US");
  }

  function nowDisplay() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}  ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function nowStamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }

  function buildXlsxBytes(sheetNameRaw, colWidths, rows, merges, freezeTopRows) {
    const sheetName = escXml(String(sheetNameRaw || "Report").replace(/[\[\]:*?/\\]/g, " ").trim().slice(0, 31) || "Report");
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
    const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
  <fonts count="7">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><sz val="10"/><color rgb="FF475569"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFB45309"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FF047857"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFB91C1C"/><name val="Arial"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0369A1"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left style="thin"><color rgb="FFE2E8F0"/></left><right style="thin"><color rgb="FFE2E8F0"/></right><top style="thin"><color rgb="FFE2E8F0"/></top><bottom style="thin"><color rgb="FFE2E8F0"/></bottom><diagonal/></border>
    <border><left style="thin"><color rgb="FFF59E0B"/></left><right style="thin"><color rgb="FFF59E0B"/></right><top style="medium"><color rgb="FFF59E0B"/></top><bottom style="medium"><color rgb="FFF59E0B"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1" applyBorder="1"><alignment horizontal="right" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="center" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="center" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyAlignment="1" applyBorder="1"><alignment horizontal="right" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="right" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="2" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="right" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="4" fillId="6" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="center" vertical="center" readingOrder="2" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyBorder="1"><alignment horizontal="center" vertical="center" readingOrder="2" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

    const colsXml = colWidths.length
      ? `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Number(w).toFixed(1)}" customWidth="1"/>`).join("")}</cols>`
      : "";
    const rowsXml = rows.map((row, r0) => {
      const rn = r0 + 1;
      const cellsXml = row.cells.map((cell, c0) => {
        const ref = colLetter(c0 + 1) + rn;
        if (cell.t === "n") return `<c r="${ref}" s="${cell.s}"><v>${Math.round(Number(cell.v || 0))}</v></c>`;
        if (cell.t === "f") return `<c r="${ref}" s="${cell.s}"><f>${escXml(cell.f)}</f><v>${Math.round(Number(cell.v || 0))}</v></c>`;
        return `<c r="${ref}" t="inlineStr" s="${cell.s}"><is><t xml:space="preserve">${escXml(cell.v)}</t></is></c>`;
      }).join("");
      return `<row r="${rn}" ht="${Number(row.h || 22).toFixed(1)}" customHeight="1">${cellsXml}</row>`;
    }).join("");
    const mergesXml = merges && merges.length
      ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`
      : "";
    const paneXml = freezeTopRows > 0
      ? `<pane ySplit="${freezeTopRows}" topLeftCell="A${freezeTopRows + 1}" activePane="bottomLeft" state="frozen"/>`
      : "";

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView tabSelected="1" rightToLeft="1" workbookViewId="0">${paneXml}</sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="22"/>
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
  ${mergesXml}
  <pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup orientation="landscape" paperSize="9"/>
</worksheet>`;

    return makeZipStore([
      { name: "[Content_Types].xml", content: contentTypes },
      { name: "_rels/.rels", content: rootRels },
      { name: "xl/_rels/workbook.xml.rels", content: wbRels },
      { name: "xl/workbook.xml", content: workbookXml },
      { name: "xl/styles.xml", content: stylesXml },
      { name: "xl/worksheets/sheet1.xml", content: sheetXml }
    ]);
  }

  async function downloadOrShareXlsx(bytes, filename, shareTitle) {
    const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const blob = new Blob([bytes], { type: mime });
    try {
      const file = new File([blob], filename, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
        try {
          await navigator.share({ title: shareTitle, files: [file] });
          return;
        } catch (e) {
          if (e && e.name === "AbortError") return;
        }
      }
    } catch (_) {}
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function printHtmlAsPdf(docTitle, bodyHtml) {
    const fullHtml = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escHtmlSafe(docTitle)}</title>
<style>
  @page { size: A4; margin: 11mm; }
  * { box-sizing: border-box; }
  body { font-family: "Cairo", "Segoe UI", Tahoma, Arial, sans-serif; color: #0F172A; background: #fff; margin: 0; padding: 14px; direction: rtl; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .banner { background: #0F172A; color: #fff; padding: 16px 18px; border-radius: 12px; margin-bottom: 12px; }
  .banner h1 { margin: 0 0 5px; font-size: 18px; font-weight: 800; }
  .banner p { margin: 0; font-size: 11.5px; color: #CBD5E1; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 10px; }
  .kpi { border: 1px solid #E2E8F0; background: #F8FAFC; border-radius: 10px; padding: 9px 10px; text-align: center; }
  .kpi.amber { background: #FFFBEB; border-color: #FCD34D; }
  .kpi span { display: block; font-size: 10.5px; color: #64748B; font-weight: 700; }
  .kpi b { display: block; font-size: 15px; margin-top: 3px; }
  .kpi.amber b { color: #B45309; }
  .comp-bar { background: #F0F9FF; border: 1px solid #BAE6FD; border-radius: 8px; padding: 7px 10px; font-size: 11px; color: #0369A1; font-weight: 700; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  thead { display: table-header-group; }
  th { background: #0369A1; color: #fff; padding: 7px 6px; font-weight: 800; border: 1px solid #0284C7; }
  td { padding: 6px; border: 1px solid #E2E8F0; vertical-align: middle; }
  tbody tr:nth-child(even) { background: #F8FAFC; }
  .money { color: #B45309; font-weight: 800; text-align: center; white-space: nowrap; }
  .tot-row td { background: #FEF3C7 !important; border-color: #F59E0B !important; font-weight: 800; font-size: 12px; }
  .badge { border-radius: 10px; padding: 10px 14px; text-align: center; font-weight: 800; font-size: 13px; margin-bottom: 12px; }
  .badge.paid { background: #ECFDF5; color: #047857; border: 1px solid #6EE7B7; }
  .badge.debt { background: #FFFBEB; color: #B45309; border: 1px solid #FCD34D; }
  .kv-tbl td:first-child { width: 38%; background: #F8FAFC; font-weight: 800; color: #475569; }
  .kv-tbl td:last-child { font-weight: 700; }
  .foot { margin-top: 14px; padding-top: 8px; border-top: 1px solid #CBD5E1; font-size: 10px; color: #64748B; text-align: center; }
  .noprint { text-align: center; margin-bottom: 12px; }
  .noprint button { background: #0284C7; color: #fff; border: none; border-radius: 999px; padding: 10px 20px; font-family: inherit; font-weight: 800; font-size: 13px; cursor: pointer; }
  @media print { .noprint { display: none !important; } body { padding: 0; } }
</style></head><body>
<div class="noprint"><button onclick="window.print()">🖨 طباعة / حفظ بصيغة PDF</button></div>
${bodyHtml}
<div class="foot">تم إصدار المستند إلكترونياً عبر نظام HARON NET PRO · ${escHtmlSafe(nowDisplay())}</div>
</body></html>`;

    const w = window.open("", "_blank");
    if (w && w.document) {
      try { w.opener = null; } catch (_) {}
      w.document.open();
      w.document.write(fullHtml);
      w.document.close();
      setTimeout(() => { try { w.focus(); w.print(); } catch (_) {} }, 350);
      return;
    }
    let fr = document.getElementById("haronPrintFrame");
    if (!fr) {
      fr = document.createElement("iframe");
      fr.id = "haronPrintFrame";
      fr.style.cssText = "position:fixed;right:-9999px;bottom:-9999px;width:0;height:0;border:0";
      document.body.appendChild(fr);
    }
    fr.contentDocument.open();
    fr.contentDocument.write(fullHtml);
    fr.contentDocument.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (_) {} }, 350);
  }

  function readLocalDebtNote(uid) {
    try {
      const pk = (window.HaronDebtEngine && typeof window.HaronDebtEngine.currentPageCacheKey === "function")
        ? window.HaronDebtEngine.currentPageCacheKey() : "";
      if (!pk) return "";
      const obj = JSON.parse(localStorage.getItem("cloud_debts_lww_" + pk) || "{}");
      return String((obj && obj[String(uid)] && obj[String(uid)].note) || "").trim();
    } catch (_) { return ""; }
  }

  function currentPortalLabel() {
    if (window.HaronMultiPortal && window.HaronMultiPortal.getState().enabled) return "متعدد الشركات";
    const pType = (localStorage.getItem("sas4_portal_type") || "sas4").toLowerCase();
    const url = localStorage.getItem("sas4_login_url") || "";
    if (typeof window.__haronResolveCompanyName === "function") return window.__haronResolveCompanyName(url, pType);
    return pType === "ftth" ? "الوطني FTTH" : (pType === "earthlink" ? "إيرثلنك" : "SAS4");
  }

  function buildDebtRowsFromSubs() {
    const subs = Array.isArray(window.allSubs) ? window.allSubs : [];
    const defPortal = currentPortalLabel();
    const rawQ = String(document.getElementById("searchBox")?.value || "").trim().toLowerCase();
    const all = subs.filter((s) => Number(s && (s.loan || s.loanBalance) || 0) > 0.001).map((s) => {
      const ph = (typeof window.getEffectiveWebPhone === "function") ? window.getEffectiveWebPhone(s) : String(s.phone || "").trim();
      const stTxt = s.isOnline ? "متصل" : (s.isActive ? "غير متصل" : "منتهي");
      return {
        id: s.id,
        fullName: String(s.fullName || s.username || "—"),
        username: String(s.username || "—"),
        phone: ph || "—",
        companyName: String(s.sourceCompanyName || defPortal),
        profileName: String(s.profile || "—"),
        statusText: stTxt,
        expiration: String(s.expiration || "—").slice(0, 10),
        debtAmount: Number(s.loan || s.loanBalance || 0),
        note: readLocalDebtNote(s.id) || "—"
      };
    });
    const flt = rawQ
      ? all.filter((r) => [r.fullName, r.username, r.phone, r.companyName, r.note].some((x) => String(x).toLowerCase().includes(rawQ)))
      : all;
    return { all, flt, rawQ, portalLabel: defPortal };
  }

  function buildDebtsXlsxWeb(rows, portalLabel, filterLabel, showComp) {
    const headers = showComp
      ? ["#", "اسم المشترك", "اسم المستخدم", "رقم الهاتف", "الشركة", "الباقة", "الحالة / الانتهاء", "مبلغ الدين (IQD)", "الملاحظة"]
      : ["#", "اسم المشترك", "اسم المستخدم", "رقم الهاتف", "الباقة", "الحالة / الانتهاء", "مبلغ الدين (IQD)", "الملاحظة"];
    const widths = showComp ? [6, 24, 18, 16, 16, 16, 18, 17, 26] : [6, 26, 20, 17, 17, 19, 18, 28];
    const colCnt = headers.length;
    const lastCol = colLetter(colCnt);
    const debtColIdx = showComp ? 8 : 7;
    const debtColL = colLetter(debtColIdx);
    const total = rows.reduce((a, r) => a + Number(r.debtAmount || 0), 0);

    const out = [
      { h: 30, cells: [{ t: "s", v: "كشف ديون المشتركين — HARON NET PRO", s: 1 }] },
      { h: 24, cells: [{ t: "s", v: `البوابة: ${portalLabel}   |   النطاق: ${filterLabel}   |   التاريخ: ${nowDisplay()}   |   عدد المدينين: ${rows.length}   |   الإجمالي: ${fmtMoney(total)} IQD`, s: 2 }] },
      { h: 8, cells: [{ t: "s", v: "", s: 0 }] },
      { h: 26, cells: headers.map((h) => ({ t: "s", v: h, s: 3 })) }
    ];
    const firstRow = 5;
    rows.forEach((r, i) => {
      const st = i % 2 === 0 ? 4 : 5;
      const sn = i % 2 === 0 ? 6 : 7;
      const cells = showComp
        ? [
            { t: "n", v: i + 1, s: st }, { t: "s", v: r.fullName, s: st }, { t: "s", v: r.username, s: st },
            { t: "s", v: r.phone, s: st }, { t: "s", v: r.companyName, s: st }, { t: "s", v: r.profileName, s: st },
            { t: "s", v: `${r.statusText} (${r.expiration})`, s: st }, { t: "n", v: r.debtAmount, s: sn }, { t: "s", v: r.note, s: st }
          ]
        : [
            { t: "n", v: i + 1, s: st }, { t: "s", v: r.fullName, s: st }, { t: "s", v: r.username, s: st },
            { t: "s", v: r.phone, s: st }, { t: "s", v: r.profileName, s: st },
            { t: "s", v: `${r.statusText} (${r.expiration})`, s: st }, { t: "n", v: r.debtAmount, s: sn }, { t: "s", v: r.note, s: st }
          ];
      out.push({ h: 22, cells });
    });
    const lastRow = firstRow + rows.length - 1;
    const totCells = [];
    for (let c = 1; c <= colCnt; c++) {
      if (c === 1) totCells.push({ t: "s", v: `الإجمالي (${rows.length} مشترك)`, s: 8 });
      else if (c === debtColIdx) totCells.push(rows.length ? { t: "f", f: `SUM(${debtColL}${firstRow}:${debtColL}${lastRow})`, v: total, s: 9 } : { t: "n", v: 0, s: 9 });
      else totCells.push({ t: "s", v: "", s: 8 });
    }
    const totRowNum = out.length + 1;
    out.push({ h: 26, cells: totCells });
    const merges = [`A1:${lastCol}1`, `A2:${lastCol}2`];
    if (debtColIdx > 2) merges.push(`A${totRowNum}:${colLetter(debtColIdx - 1)}${totRowNum}`);
    return buildXlsxBytes("كشف الديون", widths, out, merges, 4);
  }

  function buildDebtsPdfHtml(rows, portalLabel, filterLabel, showComp) {
    const total = rows.reduce((a, r) => a + Number(r.debtAmount || 0), 0);
    const avg = rows.length ? total / rows.length : 0;
    let compBar = "";
    if (showComp) {
      const map = {};
      rows.forEach((r) => {
        const k = r.companyName || portalLabel;
        if (!map[k]) map[k] = { c: 0, s: 0 };
        map[k].c++; map[k].s += r.debtAmount;
      });
      const ks = Object.keys(map);
      if (ks.length > 1) {
        compBar = `<div class="comp-bar">توزيع الشركات: ${ks.map((k) => `${escHtmlSafe(k)}: ${map[k].c} (${fmtMoney(map[k].s)} IQD)`).join(" &nbsp;|&nbsp; ")}</div>`;
      }
    }
    const ths = showComp
      ? `<th>#</th><th>اسم المشترك</th><th>اليوزرنيم</th><th>الهاتف</th><th>الشركة</th><th>الباقة</th><th>الحالة / الانتهاء</th><th>الدين (IQD)</th><th>الملاحظة</th>`
      : `<th>#</th><th>اسم المشترك</th><th>اليوزرنيم</th><th>الهاتف</th><th>الباقة</th><th>الحالة / الانتهاء</th><th>الدين (IQD)</th><th>الملاحظة</th>`;
    const trs = rows.map((r, i) => `<tr>
      <td style="text-align:center">${i + 1}</td>
      <td><b>${escHtmlSafe(r.fullName)}</b></td>
      <td dir="ltr">${escHtmlSafe(r.username)}</td>
      <td dir="ltr" style="text-align:center">${escHtmlSafe(r.phone)}</td>
      ${showComp ? `<td>${escHtmlSafe(r.companyName)}</td>` : ""}
      <td>${escHtmlSafe(r.profileName)}</td>
      <td style="text-align:center">${escHtmlSafe(r.statusText)}<br><small dir="ltr">${escHtmlSafe(r.expiration)}</small></td>
      <td class="money" dir="ltr">${fmtMoney(r.debtAmount)}</td>
      <td>${escHtmlSafe(r.note)}</td>
    </tr>`).join("");
    const span = showComp ? 7 : 6;
    return `
      <div class="banner"><h1>كشف ديون المشتركين — HARON NET PRO</h1><p>البوابة: ${escHtmlSafe(portalLabel)} &nbsp;·&nbsp; النطاق: ${escHtmlSafe(filterLabel)} &nbsp;·&nbsp; التاريخ: ${escHtmlSafe(nowDisplay())}</p></div>
      <div class="kpis">
        <div class="kpi"><span>عدد المدينين</span><b>${rows.length} مشترك</b></div>
        <div class="kpi amber"><span>إجمالي الديون</span><b dir="ltr">${fmtMoney(total)} IQD</b></div>
        <div class="kpi"><span>متوسط الدين</span><b dir="ltr">${fmtMoney(avg)} IQD</b></div>
      </div>
      ${compBar}
      <table><thead><tr>${ths}</tr></thead><tbody>${trs}
      <tr class="tot-row"><td colspan="${span}">الإجمالي الكلي (${rows.length} مشترك)</td><td class="money" dir="ltr">${fmtMoney(total)} IQD</td><td></td></tr>
      </tbody></table>`;
  }

  function buildReceiptXlsxWeb(rec, includeTotalDebt) {
    const stStr = rec.isPaid ? "مدفوع (واصل)" : "غير مدفوع (دين)";
    const stStyle = rec.isPaid ? 10 : 11;
    const amt = Number(rec.amount || rec.addedDebt || 0);
    const rNo = "HN-" + nowStamp();
    const out = [
      { h: 30, cells: [{ t: "s", v: "وصل تفعيل / تجديد اشتراك — HARON NET PRO", s: 1 }] },
      { h: 24, cells: [{ t: "s", v: `رقم الوصل: ${rNo}   |   التاريخ: ${nowDisplay()}`, s: 2 }] },
      { h: 25, cells: [{ t: "s", v: "البند", s: 3 }, { t: "s", v: "التفاصيل", s: 3 }] },
      { h: 23, cells: [{ t: "s", v: "اسم المشترك", s: 4 }, { t: "s", v: rec.subscriberName || rec.username || "—", s: 4 }] },
      { h: 23, cells: [{ t: "s", v: "اسم المستخدم (Username)", s: 5 }, { t: "s", v: rec.username || "—", s: 5 }] },
      { h: 23, cells: [{ t: "s", v: "رقم الهاتف", s: 4 }, { t: "s", v: rec.phone || "—", s: 4 }] },
      { h: 23, cells: [{ t: "s", v: "الشركة / البوابة", s: 5 }, { t: "s", v: rec.portalName || currentPortalLabel(), s: 5 }] },
      { h: 23, cells: [{ t: "s", v: "الباقة المفعّلة", s: 4 }, { t: "s", v: rec.planName || "—", s: 4 }] },
      { h: 23, cells: [{ t: "s", v: "تاريخ الانتهاء الجديد", s: 5 }, { t: "s", v: rec.expiryDate || "—", s: 5 }] },
      { h: 24, cells: [{ t: "s", v: "حالة الدفع", s: 4 }, { t: "s", v: stStr, s: stStyle }] },
      { h: 24, cells: [{ t: "s", v: "مبلغ الاشتراك (IQD)", s: 5 }, { t: "n", v: amt, s: 7 }] }
    ];
    if (!rec.isPaid && Number(rec.addedDebt || 0) > 0) {
      out.push({ h: 24, cells: [{ t: "s", v: "الدين المضاف لهذه العملية (IQD)", s: 4 }, { t: "n", v: Number(rec.addedDebt), s: 6 }] });
    }
    if (includeTotalDebt && Number(rec.totalDebt || 0) > 0.5) {
      out.push({ h: 26, cells: [{ t: "s", v: "إجمالي الدين المتبقي بذمة المشترك (IQD)", s: 8 }, { t: "n", v: Number(rec.totalDebt), s: 9 }] });
    }
    if (rec.note) {
      out.push({ h: 23, cells: [{ t: "s", v: "ملاحظة", s: 4 }, { t: "s", v: rec.note, s: 4 }] });
    }
    return buildXlsxBytes("وصل التفعيل", [28, 36], out, ["A1:B1", "A2:B2"], 0);
  }

  function buildReceiptPdfHtml(rec, includeTotalDebt) {
    const rNo = "HN-" + nowStamp();
    const amt = Number(rec.amount || rec.addedDebt || 0);
    const pairs = [
      ["اسم المشترك", rec.subscriberName || rec.username || "—"],
      ["اسم المستخدم (Username)", rec.username || "—"],
      ["رقم الهاتف", rec.phone || "—"],
      ["الشركة / البوابة", rec.portalName || currentPortalLabel()],
      ["الباقة المفعّلة", rec.planName || "—"],
      ["تاريخ الانتهاء الجديد", rec.expiryDate || "—"],
      ["مبلغ الاشتراك", amt > 0 ? fmtMoney(amt) + " IQD" : "—"]
    ];
    if (!rec.isPaid && Number(rec.addedDebt || 0) > 0) pairs.push(["الدين المضاف لهذه العملية", "+" + fmtMoney(rec.addedDebt) + " IQD"]);
    if (includeTotalDebt && Number(rec.totalDebt || 0) > 0.5) pairs.push(["إجمالي الدين المتبقي بذمة المشترك", fmtMoney(rec.totalDebt) + " IQD"]);
    if (rec.note) pairs.push(["ملاحظة", rec.note]);

    return `
      <div class="banner"><h1>وصل تفعيل / تجديد اشتراك</h1><p>${escHtmlSafe(rec.portalName || currentPortalLabel())} &nbsp;·&nbsp; رقم الوصل: ${rNo} &nbsp;·&nbsp; ${escHtmlSafe(nowDisplay())}</p></div>
      <div class="badge ${rec.isPaid ? "paid" : "debt"}">${rec.isPaid ? "✓ تم استلام المبلغ (واصل · مدفوع)" : "⏳ غير مدفوع — مسجّل كدين على الحساب"}</div>
      <table class="kv-tbl"><tbody>${pairs.map(([k, v]) => `<tr><td>${escHtmlSafe(k)}</td><td class="${k.includes("الدين") ? "money" : ""}">${escHtmlSafe(v)}</td></tr>`).join("")}</tbody></table>`;
  }

  function ensureExportModal() {
    let m = document.getElementById("haronExportModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "haronExportModal";
      m.className = "modal-bg";
      m.style.zIndex = "10080";
      m.addEventListener("click", (e) => { if (e.target === m) m.style.display = "none"; });
      document.body.appendChild(m);
    }
    return m;
  }

  window.openWebDebtExportModal = function () {
    const data = buildDebtRowsFromSubs();
    if (!data.all.length) {
      if (typeof window.elToast === "function") window.elToast("لا يوجد مشتركين أصحاب ديون للتصدير");
      else alert("لا يوجد مشتركين أصحاب ديون حالياً للتصدير");
      return;
    }
    const hasDistinctFlt = data.flt.length > 0 && data.flt.length !== data.all.length;
    let useFlt = false;
    let sortAmt = true;
    const modal = ensureExportModal();

    function getRows() {
      const base = (useFlt && hasDistinctFlt ? data.flt : data.all).slice();
      if (sortAmt) base.sort((a, b) => (b.debtAmount - a.debtAmount) || a.fullName.localeCompare(b.fullName, "ar"));
      else base.sort((a, b) => a.fullName.localeCompare(b.fullName, "ar"));
      return base;
    }

    function render() {
      const list = getRows();
      const total = list.reduce((a, r) => a + r.debtAmount, 0);
      modal.style.display = "flex";
      modal.innerHTML = `
        <div class="card m3-sheet-box" style="width:100%;max-width:430px;padding:18px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <b style="font-size:17px;color:var(--m-text)">تصدير كشف الديون</b>
            <button type="button" class="m3-circle-x" onclick="document.getElementById('haronExportModal').style.display='none'">✕</button>
          </div>
          <div style="padding:10px 12px;border-radius:14px;background:rgba(245,158,11,0.14);color:var(--m-amber,#FBBF24);font-size:12.5px;font-weight:800;margin-bottom:12px">
            عدد المدينين: ${list.length} مشترك &nbsp;·&nbsp; الإجمالي: <span dir="ltr">${fmtMoney(total)} IQD</span>
          </div>
          ${hasDistinctFlt ? `
          <div style="font-size:12px;color:var(--m-muted);font-weight:700;margin-bottom:6px">نطاق التصدير</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
            <button type="button" id="expScopeAll" class="m3-seg-pill ${!useFlt ? "on" : ""}">كل المدينين (${data.all.length})</button>
            <button type="button" id="expScopeFlt" class="m3-seg-pill ${useFlt ? "on" : ""}">المفلتر حالياً (${data.flt.length})</button>
          </div>` : ""}
          <div style="font-size:12px;color:var(--m-muted);font-weight:700;margin-bottom:6px">ترتيب المشتركين</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px">
            <button type="button" id="expSortAmt" class="m3-seg-pill ${sortAmt ? "on" : ""}">الأعلى ديناً أولاً</button>
            <button type="button" id="expSortAlpha" class="m3-seg-pill ${!sortAmt ? "on" : ""}">أبجدي (أ ← ي)</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <button type="button" id="expGoPdf" class="btn" style="background:#EF4444;color:#fff;border-radius:999px;font-weight:800">📄 تصدير PDF</button>
            <button type="button" id="expGoXlsx" class="btn btn-green" style="border-radius:999px;font-weight:800">📊 تصدير Excel</button>
          </div>
        </div>`;

      document.getElementById("expScopeAll")?.addEventListener("click", () => { useFlt = false; render(); });
      document.getElementById("expScopeFlt")?.addEventListener("click", () => { useFlt = true; render(); });
      document.getElementById("expSortAmt")?.addEventListener("click", () => { sortAmt = true; render(); });
      document.getElementById("expSortAlpha")?.addEventListener("click", () => { sortAmt = false; render(); });
      document.getElementById("expGoPdf")?.addEventListener("click", () => {
        const rows = getRows();
        const showComp = new Set(rows.map((r) => r.companyName)).size > 1 || (window.HaronMultiPortal && window.HaronMultiPortal.getState().enabled);
        const scopeLbl = (useFlt && hasDistinctFlt) ? `بحث: ${data.rawQ}` : "كل المدينين";
        modal.style.display = "none";
        printHtmlAsPdf(`كشف ديون المشتركين — ${data.portalLabel}`, buildDebtsPdfHtml(rows, data.portalLabel, scopeLbl, showComp));
      });
      document.getElementById("expGoXlsx")?.addEventListener("click", async () => {
        const rows = getRows();
        const showComp = new Set(rows.map((r) => r.companyName)).size > 1 || (window.HaronMultiPortal && window.HaronMultiPortal.getState().enabled);
        const scopeLbl = (useFlt && hasDistinctFlt) ? `بحث: ${data.rawQ}` : "كل المدينين";
        const bytes = buildDebtsXlsxWeb(rows, data.portalLabel, scopeLbl, showComp);
        modal.style.display = "none";
        await downloadOrShareXlsx(bytes, `HARON_Debts_${nowStamp()}.xlsx`, `كشف ديون المشتركين — ${data.portalLabel}`);
      });
    }
    render();
  };

  window.openWebActivationExportModal = function (rec) {
    if (!rec) return;
    const modal = ensureExportModal();
    const amt = Number(rec.amount || rec.addedDebt || 0);
    const hasTotDebt = Number(rec.totalDebt || 0) > 0.5;
    const stTxt = rec.isPaid ? "مدفوع (واصل)" : "غير مدفوع (دين)";
    const waPh = (typeof window.normalizeWebWaPhone === "function") ? window.normalizeWebWaPhone(rec.phone || "") : "";
    const waMsg = `مرحباً ${rec.subscriberName || rec.username}،\nتم تفعيل/تجديد اشتراك الإنترنت بنجاح ✅\nالباقة: ${rec.planName || "—"}\nتاريخ الانتهاء: ${rec.expiryDate || "—"}\nحالة الدفع: ${stTxt}` +
      (hasTotDebt ? `\nإجمالي الدين المتبقي: ${fmtMoney(rec.totalDebt)} IQD` : "");

    modal.style.display = "flex";
    modal.innerHTML = `
      <div class="card m3-sheet-box" style="width:100%;max-width:430px;padding:18px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <b style="font-size:17px;color:var(--m-green,#34D399)">✓ تم التفعيل — تصدير الوصل</b>
          <button type="button" class="m3-circle-x" onclick="document.getElementById('haronExportModal').style.display='none'">✕</button>
        </div>
        <div style="padding:10px 12px;border-radius:14px;background:var(--m-card,#121926);border:1px solid var(--m-border);font-size:12.5px;line-height:1.7;margin-bottom:10px">
          <b>${escHtmlSafe(rec.subscriberName || rec.username)}</b> <small dir="ltr" style="color:var(--m-muted)">(${escHtmlSafe(rec.username || "")})</small><br>
          الباقة: <b>${escHtmlSafe(rec.planName || "—")}</b> · الحالة: <b style="color:${rec.isPaid ? "var(--m-green)" : "var(--m-amber)"}">${stTxt}</b><br>
          الانتهاء: <b dir="ltr">${escHtmlSafe(rec.expiryDate || "—")}</b>${amt > 0 ? ` · المبلغ: <b dir="ltr">${fmtMoney(amt)} IQD</b>` : ""}
        </div>
        ${hasTotDebt ? `
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--m-text);margin-bottom:12px;cursor:pointer">
          <input id="expRecIncDebt" type="checkbox" checked style="width:17px;height:17px;margin:0">
          تضمين إجمالي الدين المتبقي (${fmtMoney(rec.totalDebt)} IQD) في الوصل
        </label>` : ""}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
          <button type="button" id="expRecPdf" class="btn" style="background:#EF4444;color:#fff;border-radius:999px;font-weight:800">📄 تصدير PDF</button>
          <button type="button" id="expRecXlsx" class="btn btn-green" style="border-radius:999px;font-weight:800">📊 تصدير Excel</button>
        </div>
        ${waPh ? `<a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/${waPh}?text=${encodeURIComponent(waMsg)}" style="display:block;text-align:center;text-decoration:none;border-radius:999px;color:var(--m-green)">💬 إرسال الوصل عبر واتساب</a>` : ""}
      </div>`;

    document.getElementById("expRecPdf")?.addEventListener("click", () => {
      const inc = !!document.getElementById("expRecIncDebt")?.checked;
      modal.style.display = "none";
      printHtmlAsPdf(`وصل تفعيل — ${rec.subscriberName || rec.username}`, buildReceiptPdfHtml(rec, inc));
    });
    document.getElementById("expRecXlsx")?.addEventListener("click", async () => {
      const inc = !!document.getElementById("expRecIncDebt")?.checked;
      const bytes = buildReceiptXlsxWeb(rec, inc);
      const tok = String(rec.username || rec.subscriberName || "user").replace(/[^\w\u0600-\u06FF-]+/g, "_").slice(0, 24);
      modal.style.display = "none";
      await downloadOrShareXlsx(bytes, `HARON_Receipt_${tok}_${nowStamp()}.xlsx`, `وصل تفعيل — ${rec.subscriberName || rec.username}`);
    });
  };

  // تصدير داخلي للاختبار الذاتي
  window.HaronExportEngine = {
    buildDebtsXlsxWeb,
    buildReceiptXlsxWeb,
    openDebtModal: window.openWebDebtExportModal,
    openActivationModal: window.openWebActivationExportModal
  };
})();
