// pdf-generator.js - Self-Contained High-DPI 1-Page A4 PDF Generator for Elite Appliance Service
// Produces standards-compliant PDF 1.4 Blob/File directly in the browser (zero external dependencies)
// Guarantees identical corporate invoice design, enlarged QR code, and permanent authorized signature on mobile & desktop.

(function (global) {
  'use strict';

  const A4_WIDTH_PT = 595.28;
  const A4_HEIGHT_PT = 841.89;
  const CANVAS_W = 1654; // 200 DPI A4 width
  const CANVAS_H = 2339; // 200 DPI A4 height

  function formatINR(val) {
    const num = parseFloat(val) || 0;
    const parts = num.toFixed(2).split('.');
    let integerPart = parts[0];
    const decimalPart = parts[1];
    const lastThree = integerPart.substring(integerPart.length - 3);
    const otherNumbers = integerPart.substring(0, integerPart.length - 3);
    if (otherNumbers !== '') {
      integerPart = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
    } else {
      integerPart = lastThree;
    }
    return `₹ ${integerPart}.${decimalPart}`;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '-';
    const parts = String(dateStr).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return String(dateStr);
  }

  function normalizeStatus(status) {
    const s = String(status || 'UNPAID').trim().toUpperCase();
    if (s === 'PAID') return 'PAID';
    if (s === 'PARTIAL' || s === 'PARTIALLY PAID') return 'PARTIALLY PAID';
    return 'UNPAID';
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapTextLines(ctx, text, maxWidth) {
    if (!text) return [];
    const paragraphs = String(text).split(/\r?\n/);
    const lines = [];
    for (const para of paragraphs) {
      const words = para.split(/\s+/);
      let current = '';
      for (const word of words) {
        if (!word) continue;
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          if (current) lines.push(current);
          current = word;
        }
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  function drawImageContain(ctx, img, boxX, boxY, boxW, boxH, alignX = 'center', alignY = 'center') {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    let dx = boxX + (boxW - drawW) / 2;
    let dy = boxY + (boxH - drawH) / 2;
    if (alignX === 'right') dx = boxX + (boxW - drawW);
    if (alignX === 'left') dx = boxX;
    if (alignY === 'bottom') dy = boxY + (boxH - drawH);
    if (alignY === 'top') dy = boxY;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  // Build standards-compliant PDF 1.4 binary wrapping a high-DPI JPEG page
  function buildPdfFromJpeg(jpegBytes, imgWidth, imgHeight) {
    const encoder = new TextEncoder();
    const parts = [];
    const offsets = [0]; // Object 0 is free
    let byteOffset = 0;

    function pushBytes(arr) {
      parts.push(arr);
      byteOffset += arr.length;
    }

    function pushStr(str) {
      pushBytes(encoder.encode(str));
    }

    // Header (with binary comment marker per PDF spec)
    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    // Obj 1: Catalog
    offsets.push(byteOffset);
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // Obj 2: Pages
    offsets.push(byteOffset);
    pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    // Obj 3: Page
    offsets.push(byteOffset);
    pushStr(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    );

    // Obj 4: JPEG Image XObject
    offsets.push(byteOffset);
    pushStr(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    );
    pushBytes(jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // Obj 5: Content Stream placing Image full A4
    const contentStream = `q\n${A4_WIDTH_PT} 0 0 ${A4_HEIGHT_PT} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);
    offsets.push(byteOffset);
    pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream\nendobj\n');

    // Cross-reference table
    const xrefOffset = byteOffset;
    pushStr(`xref\n0 ${offsets.length}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }

    // Trailer
    pushStr(
      `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    );

    // Concatenate into single Uint8Array
    const totalLength = parts.reduce((sum, p) => sum + p.length, 0);
    const pdfBytes = new Uint8Array(totalLength);
    let pos = 0;
    for (const p of parts) {
      pdfBytes.set(p, pos);
      pos += p.length;
    }
    return pdfBytes;
  }

  async function generateInvoicePdf(invoice, settings) {
    const s = settings || {};
    const inv = invoice || {};

    // Ensure fonts are ready if supported
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) {}
    }

    // Load Logo, Payment QR, and Permanent Authorized Signature in parallel
    const [logoImg, qrImg, sigImg] = await Promise.all([
      loadImage(s.logo_url || '/assets/logo.png'),
      loadImage(s.qr_url || '/assets/payment_qr.jpg'),
      loadImage(s.signature_url || '/assets/signature.png')
    ]);

    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d');

    const FONT = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
    const MONO = '"JetBrains Mono", Consolas, monospace';

    // Crisp White A4 Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const M = 78; // Left/Right margin (~10mm at 200 DPI)
    const W = CANVAS_W - M * 2; // Printable width = 1498px
    let y = 62;

    // 1. Top Corporate Accent Gradient Bar
    const topGrad = ctx.createLinearGradient(M, y, M + W, y);
    topGrad.addColorStop(0, '#1e3a8a');
    topGrad.addColorStop(0.5, '#2563eb');
    topGrad.addColorStop(1, '#0284c7');
    ctx.fillStyle = topGrad;
    roundRect(ctx, M, y, W, 12, 6);
    ctx.fill();
    y += 34;

    // 2. Top Header: Company Details (Left) & Logo + INVOICE (Right)
    const headerStartY = y;
    const leftBlockW = W * 0.58;

    ctx.fillStyle = '#1e3a8a';
    ctx.font = `800 44px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(s.company_name || 'Elite Appliance Service', M, y);
    y += 56;

    ctx.fillStyle = '#334155';
    ctx.font = `500 24px ${FONT}`;
    const addrText = s.address || '#31, 6th Cross, 8th Main,\nK.N. Extension,\nBangalore - 560022.';
    const addrLines = wrapTextLines(ctx, addrText, leftBlockW);
    for (const line of addrLines) {
      ctx.fillText(line, M, y);
      y += 33;
    }
    y += 6;

    // Phone & Email
    ctx.font = `500 24px ${FONT}`;
    ctx.fillStyle = '#475569';
    ctx.fillText('Phone:', M, y);
    ctx.font = `700 24px ${FONT}`;
    ctx.fillStyle = '#0f172a';
    ctx.fillText(s.phone || '9986492155', M + 96, y);
    y += 34;

    ctx.font = `500 24px ${FONT}`;
    ctx.fillStyle = '#475569';
    ctx.fillText('Email:', M, y);
    ctx.font = `700 24px ${FONT}`;
    ctx.fillStyle = '#0f172a';
    ctx.fillText(s.email || 'eliteapplianceservice06@gmail.com', M + 96, y);
    y += 42;

    // Non-GST Badge
    const nonGstText = 'REGULAR NON-GST INVOICE';
    ctx.font = `700 19px ${FONT}`;
    const badgeW = ctx.measureText(nonGstText).width + 36;
    ctx.fillStyle = '#ecfdf5';
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 2;
    roundRect(ctx, M, y, badgeW, 38, 19);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#065f46';
    ctx.fillText(nonGstText, M + 18, y + 9);
    y += 52;

    // Right Block: Logo + INVOICE Title
    const rightBlockX = M + W - 460;
    if (logoImg) {
      drawImageContain(ctx, logoImg, rightBlockX, headerStartY, 460, 130, 'right', 'top');
    }
    ctx.fillStyle = '#1e40af';
    ctx.font = `900 62px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('INVOICE', M + W, headerStartY + 148);
    ctx.textAlign = 'left';

    const headerBottomY = Math.max(y, headerStartY + 230);
    y = headerBottomY + 14;

    // Divider line
    ctx.strokeStyle = '#1e40af';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(M + W, y);
    ctx.stroke();
    y += 28;

    // 3. Customer Meta & Invoice Details Boxes (Side by Side)
    const billToW = W * 0.58;
    const invMetaW = W * 0.39;
    const invMetaX = M + W - invMetaW;

    const custLines = [];
    custLines.push(`Phone: ${inv.customer_phone || '-'}`);
    if (inv.customer_email) custLines.push(`Email: ${inv.customer_email}`);
    if (inv.customer_address) {
      ctx.font = `500 23px ${FONT}`;
      const wrappedAddr = wrapTextLines(ctx, `Address: ${inv.customer_address}`, billToW - 50);
      custLines.push(...wrappedAddr);
    }

    const metaRows = [
      { label: 'Invoice No:', val: inv.invoice_number || '-' },
      { label: 'Date:', val: formatDate(inv.invoice_date) }
    ];
    if (inv.due_date) {
      metaRows.push({ label: 'Due Date:', val: formatDate(inv.due_date) });
    }
    const statusText = normalizeStatus(inv.status);

    const billToHeight = 96 + custLines.length * 32 + 18;
    const metaHeight = 46 + metaRows.length * 42 + 52;
    const metaBoxH = Math.max(billToHeight, metaHeight, 195);

    // Billed To Box
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    roundRect(ctx, M, y, billToW, metaBoxH, 10);
    ctx.fill();
    ctx.stroke();

    // Royal blue left accent bar
    ctx.fillStyle = '#1e40af';
    roundRect(ctx, M, y, 9, metaBoxH, 4);
    ctx.fill();

    let by = y + 22;
    ctx.fillStyle = '#1e40af';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('BILLED TO', M + 28, by);
    by += 32;

    ctx.fillStyle = '#0f172a';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(inv.customer_name || 'Valued Customer', M + 28, by);
    by += 40;

    ctx.fillStyle = '#334155';
    ctx.font = `500 23px ${FONT}`;
    for (const cl of custLines) {
      ctx.fillText(cl, M + 28, by);
      by += 32;
    }

    // Invoice Details Box
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    roundRect(ctx, invMetaX, y, invMetaW, metaBoxH, 10);
    ctx.fill();
    ctx.stroke();

    let my = y + 28;
    for (const mr of metaRows) {
      ctx.font = `600 23px ${FONT}`;
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'left';
      ctx.fillText(mr.label, invMetaX + 24, my);

      ctx.font = `800 24px ${FONT}`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'right';
      ctx.fillText(mr.val, invMetaX + invMetaW - 24, my);
      my += 42;
    }

    // Status Row with Color Badge (PAID Green / UNPAID Red / PARTIALLY PAID Orange)
    ctx.font = `600 23px ${FONT}`;
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'left';
    ctx.fillText('Status:', invMetaX + 24, my + 4);

    let stBg = '#fef2f2', stBorder = '#fecaca', stColor = '#b91c1c';
    if (statusText === 'PAID') {
      stBg = '#ecfdf5'; stBorder = '#a7f3d0'; stColor = '#047857';
    } else if (statusText === 'PARTIALLY PAID') {
      stBg = '#fff7ed'; stBorder = '#fdba74'; stColor = '#c2410c';
    }

    ctx.font = `800 19px ${FONT}`;
    const stLabel = `● ${statusText}`;
    const stW = ctx.measureText(stLabel).width + 32;
    const stX = invMetaX + invMetaW - 24 - stW;
    ctx.fillStyle = stBg;
    ctx.strokeStyle = stBorder;
    ctx.lineWidth = 2;
    roundRect(ctx, stX, my - 2, stW, 38, 19);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = stColor;
    ctx.textAlign = 'center';
    ctx.fillText(stLabel, stX + stW / 2, my + 8);
    ctx.textAlign = 'left';

    y += metaBoxH + 30;

    // 4. Items Table (Auto-compact if many rows so invoice ALWAYS fits on 1 page)
    const items = Array.isArray(inv.items) ? inv.items : [];
    const maxTableSpace = CANVAS_H - y - 760; // Reserve space for totals + footer
    const compact = items.length > 8;
    const rowFontSize = compact ? 20 : 24;
    const rowLineHeight = compact ? 26 : 32;
    const rowPadY = compact ? 12 : 18;

    const colSlW = 95;
    const colQtyW = 125;
    const colRateW = 240;
    const colAmtW = 260;
    const colDescW = W - colSlW - colQtyW - colRateW - colAmtW;

    const colX = {
      sl: M,
      desc: M + colSlW,
      qty: M + colSlW + colDescW,
      rate: M + colSlW + colDescW + colQtyW,
      amt: M + colSlW + colDescW + colQtyW + colRateW
    };

    // Table Header
    const thH = 56;
    const thGrad = ctx.createLinearGradient(M, y, M + W, y);
    thGrad.addColorStop(0, '#1e3a8a');
    thGrad.addColorStop(1, '#1e40af');
    ctx.fillStyle = thGrad;
    ctx.fillRect(M, y, W, thH);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 21px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText('SL NO', colX.sl + colSlW / 2, y + thH / 2);
    ctx.textAlign = 'left';
    ctx.fillText('ITEM DESCRIPTION', colX.desc + 18, y + thH / 2);
    ctx.textAlign = 'right';
    ctx.fillText('QTY', colX.qty + colQtyW - 18, y + thH / 2);
    ctx.fillText('RATE (₹)', colX.rate + colRateW - 18, y + thH / 2);
    ctx.fillText('AMOUNT (₹)', colX.amt + colAmtW - 18, y + thH / 2);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    y += thH;

    // Table Rows
    const tableStartY = y;
    items.forEach((item, idx) => {
      ctx.font = `700 ${rowFontSize}px ${FONT}`;
      const descLines = wrapTextLines(ctx, item.item_name || '-', colDescW - 36);
      const rowH = Math.max(54, descLines.length * rowLineHeight + rowPadY * 2);

      // Guard against overflow past footer
      if (y - tableStartY + rowH > maxTableSpace && idx > 0) {
        return;
      }

      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(M, y, W, rowH);
      }

      // Cell borders
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(M, y, W, rowH);
      [colX.desc, colX.qty, colX.rate, colX.amt].forEach((vx) => {
        ctx.beginPath();
        ctx.moveTo(vx, y);
        ctx.lineTo(vx, y + rowH);
        ctx.stroke();
      });

      const midY = y + rowPadY;

      // SL NO
      ctx.fillStyle = '#334155';
      ctx.font = `600 ${rowFontSize}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(idx + 1), colX.sl + colSlW / 2, midY);

      // Item Description
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${rowFontSize}px ${FONT}`;
      ctx.textAlign = 'left';
      descLines.forEach((dl, li) => {
        ctx.fillText(dl, colX.desc + 18, midY + li * rowLineHeight);
      });

      // Qty
      ctx.fillStyle = '#1e293b';
      ctx.font = `600 ${rowFontSize}px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(String(item.quantity), colX.qty + colQtyW - 18, midY);

      // Rate
      ctx.fillText(formatINR(item.price_per_unit), colX.rate + colRateW - 18, midY);

      // Amount
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 ${rowFontSize}px ${FONT}`;
      ctx.fillText(formatINR(item.amount), colX.amt + colAmtW - 18, midY);

      ctx.textAlign = 'left';
      y += rowH;
    });

    y += 32;

    // 5. Summary Section: Amount in Words (Left) & Totals Box (Right)
    const wordsW = W * 0.54;
    const totalsW = W * 0.43;
    const totalsX = M + W - totalsW;

    const grandTotal = parseFloat(inv.grand_total) || 0;
    const subtotal = parseFloat(inv.subtotal) || grandTotal;
    const discount = parseFloat(inv.discount) || 0;
    const amountReceived = parseFloat(inv.amount_received) || 0;
    const balanceDue = parseFloat(inv.balance_due) || 0;

    const wordsStr =
      typeof global.amountInIndianWords === 'function'
        ? global.amountInIndianWords(grandTotal)
        : `Rupees ${Math.round(grandTotal)} Only`;

    ctx.font = `italic 800 25px ${FONT}`;
    const wordsLines = wrapTextLines(ctx, wordsStr, wordsW - 48);

    let notesLines = [];
    if (inv.notes && inv.notes.trim()) {
      ctx.font = `500 21px ${FONT}`;
      notesLines = wrapTextLines(ctx, inv.notes.trim(), wordsW - 48);
    }

    const totalRows = [
      { label: 'Subtotal:', val: formatINR(subtotal), type: 'normal' }
    ];
    if (discount > 0) {
      totalRows.push({ label: 'Discount:', val: `- ${formatINR(discount)}`, type: 'normal' });
    }
    totalRows.push({ label: 'Total Invoice Amount:', val: formatINR(grandTotal), type: 'grand' });
    totalRows.push({ label: 'Amount Received:', val: formatINR(amountReceived), type: 'received' });
    totalRows.push({ label: 'Balance Due:', val: formatINR(balanceDue), type: 'balance' });

    const totalsBoxH = totalRows.reduce((sum, r) => sum + (r.type === 'grand' ? 68 : 54), 0);
    const wordsContentH = 74 + wordsLines.length * 34 + (notesLines.length ? 46 + notesLines.length * 28 : 0);
    const summaryH = Math.max(totalsBoxH, wordsContentH, 210);

    // Words Box
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    roundRect(ctx, M, y, wordsW, summaryH, 10);
    ctx.fill();
    ctx.stroke();

    let wy = y + 26;
    ctx.fillStyle = '#64748b';
    ctx.font = `800 19px ${FONT}`;
    ctx.fillText('AMOUNT IN WORDS', M + 24, wy);
    wy += 32;

    ctx.fillStyle = '#1e3a8a';
    ctx.font = `italic 800 25px ${FONT}`;
    for (const wl of wordsLines) {
      ctx.fillText(wl, M + 24, wy);
      wy += 34;
    }

    if (notesLines.length) {
      wy += 16;
      ctx.fillStyle = '#64748b';
      ctx.font = `800 18px ${FONT}`;
      ctx.fillText('NOTES / TERMS:', M + 24, wy);
      wy += 26;
      ctx.fillStyle = '#475569';
      ctx.font = `500 21px ${FONT}`;
      for (const nl of notesLines) {
        ctx.fillText(nl, M + 24, wy);
        wy += 28;
      }
    }

    // Totals Box
    ctx.save();
    roundRect(ctx, totalsX, y, totalsW, totalsBoxH, 10);
    ctx.clip();

    let ty = y;
    for (const row of totalRows) {
      const rh = row.type === 'grand' ? 68 : 54;
      if (row.type === 'grand') {
        const gGrad = ctx.createLinearGradient(totalsX, ty, totalsX + totalsW, ty);
        gGrad.addColorStop(0, '#1e3a8a');
        gGrad.addColorStop(1, '#1e40af');
        ctx.fillStyle = gGrad;
        ctx.fillRect(totalsX, ty, totalsW, rh);
      } else if (row.type === 'balance') {
        ctx.fillStyle = balanceDue > 0 ? '#fff1f2' : '#f0fdf4';
        ctx.fillRect(totalsX, ty, totalsW, rh);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(totalsX, ty, totalsW, rh);
      }

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(totalsX, ty + rh);
      ctx.lineTo(totalsX + totalsW, ty + rh);
      ctx.stroke();

      ctx.textBaseline = 'middle';
      if (row.type === 'grand') {
        ctx.fillStyle = '#dbeafe';
        ctx.font = `800 24px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(row.label, totalsX + 22, ty + rh / 2);

        ctx.fillStyle = '#ffffff';
        ctx.font = `900 31px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.fillText(row.val, totalsX + totalsW - 22, ty + rh / 2);
      } else if (row.type === 'balance') {
        const balColor = balanceDue > 0 ? '#b91c1c' : '#047857';
        ctx.fillStyle = balColor;
        ctx.font = `800 24px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(row.label, totalsX + 22, ty + rh / 2);

        ctx.font = `900 27px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.fillText(row.val, totalsX + totalsW - 22, ty + rh / 2);
      } else if (row.type === 'received') {
        ctx.fillStyle = '#334155';
        ctx.font = `700 23px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(row.label, totalsX + 22, ty + rh / 2);

        ctx.fillStyle = '#047857';
        ctx.font = `800 25px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.fillText(row.val, totalsX + totalsW - 22, ty + rh / 2);
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = `600 23px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(row.label, totalsX + 22, ty + rh / 2);

        ctx.fillStyle = '#0f172a';
        ctx.font = `800 24px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.fillText(row.val, totalsX + totalsW - 22, ty + rh / 2);
      }

      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ty += rh;
    }
    ctx.restore();

    // Outer border of Totals Box
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    roundRect(ctx, totalsX, y, totalsW, totalsBoxH, 10);
    ctx.stroke();

    y += summaryH + 34;

    // 6. Footer Section: Enlarged Payment QR Code (Left) & Permanent Authorized Signature (Right)
    // Pin nicely near bottom if there's plenty of room, or flow right below totals
    const footerH = 310;
    const preferredFooterY = Math.max(y, CANVAS_H - 96 - footerH);
    const footerY = Math.min(preferredFooterY, CANVAS_H - 72 - footerH);

    // Top divider
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(M, footerY);
    ctx.lineTo(M + W, footerY);
    ctx.stroke();

    const fContentY = footerY + 26;
    const qrBlockW = W * 0.65;
    const sigBlockX = M + qrBlockW + 34;
    const sigBlockW = W - qrBlockW - 34;
    const qrCardH = 264;

    // QR Payment Card
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    roundRect(ctx, M, fContentY, qrBlockW, qrCardH, 12);
    ctx.fill();
    ctx.stroke();

    // QR Holder Frame
    const qrFrameX = M + 22;
    const qrFrameY = fContentY + 20;
    const qrFrameW = 195;
    const qrFrameH = 224;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    roundRect(ctx, qrFrameX, qrFrameY, qrFrameW, qrFrameH, 10);
    ctx.fill();
    ctx.stroke();

    if (qrImg) {
      drawImageContain(ctx, qrImg, qrFrameX + 8, qrFrameY + 8, qrFrameW - 16, qrFrameH - 16, 'center', 'center');
    }

    // UPI Payment Info Lines
    const infoX = qrFrameX + qrFrameW + 28;
    const infoW = qrBlockW - (qrFrameW + 72);
    let iy = fContentY + 24;

    ctx.fillStyle = '#1e40af';
    ctx.font = `800 23px ${FONT}`;
    ctx.fillText('INSTANT UPI PAYMENT', infoX, iy);
    iy += 34;

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(infoX, iy);
    ctx.lineTo(infoX + infoW, iy);
    ctx.stroke();
    iy += 18;

    ctx.fillStyle = '#64748b';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('UPI ID:', infoX, iy + 5);

    const upiVal = s.upi_id || 'vv1366315@oksbi';
    ctx.font = `800 22px ${MONO}`;
    const upiW = ctx.measureText(upiVal).width + 24;
    ctx.fillStyle = '#dbeafe';
    roundRect(ctx, infoX + infoW - upiW, iy - 2, upiW, 38, 6);
    ctx.fill();
    ctx.fillStyle = '#1e40af';
    ctx.textAlign = 'right';
    ctx.fillText(upiVal, infoX + infoW - 12, iy + 6);
    ctx.textAlign = 'left';
    iy += 50;

    ctx.fillStyle = '#475569';
    ctx.font = `500 21px ${FONT}`;
    const scanLines = wrapTextLines(
      ctx,
      'Scan the QR code using Google Pay, PhonePe, Paytm, or any UPI app to complete instant payment.',
      infoW
    );
    for (const sl of scanLines) {
      ctx.fillText(sl, infoX, iy);
      iy += 28;
    }

    iy = fContentY + qrCardH - 42;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(infoX, iy - 10);
    ctx.lineTo(infoX + infoW, iy - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#047857';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('✓ Supported: Google Pay • PhonePe • Paytm • BHIM', infoX, iy);

    // Authorized Signatory Box (Right) with Permanent Signature Image
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`For ${s.company_name || 'Elite Appliance Service'}`, sigBlockX + sigBlockW, fContentY + 12);

    // Draw Permanent Signature cleanly above signature line without distortion
    const sigImgBoxW = Math.min(360, sigBlockW - 10);
    const sigImgBoxH = 128;
    const sigImgBoxX = sigBlockX + sigBlockW - sigImgBoxW;
    const sigImgBoxY = fContentY + 56;
    if (sigImg) {
      drawImageContain(ctx, sigImg, sigImgBoxX, sigImgBoxY, sigImgBoxW, sigImgBoxH, 'right', 'bottom');
    }

    // Signature Line
    const sigLineY = fContentY + qrCardH - 58;
    const sigLineW = Math.min(340, sigBlockW);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sigBlockX + sigBlockW - sigLineW, sigLineY);
    ctx.lineTo(sigBlockX + sigBlockW, sigLineY);
    ctx.stroke();

    // Authorised Signatory Label
    ctx.fillStyle = '#475569';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('AUTHORISED SIGNATORY', sigBlockX + sigBlockW, sigLineY + 14);
    ctx.textAlign = 'left';

    // Encode Canvas as high-quality JPEG -> PDF 1.4 Blob & File
    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const jpegBytes = dataUrlToUint8Array(jpegDataUrl);
    const pdfBytes = buildPdfFromJpeg(jpegBytes, CANVAS_W, CANVAS_H);

    const safeInvNo = String(inv.invoice_number || 'Invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeCust = String(inv.customer_name || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);
    const filename = safeCust ? `${safeInvNo}_${safeCust}.pdf` : `${safeInvNo}.pdf`;

    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const file = new File([blob], filename, { type: 'application/pdf', lastModified: Date.now() });

    return { blob, file, filename };
  }

  global.InvoicePdfGenerator = {
    generateInvoicePdf,
    buildPdfFromJpeg
  };
})(window);
