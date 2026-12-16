import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function hasUnicode(values = []) {
  return values.some((v) => v && /[^\x20-\x7E]/.test(String(v)));
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeAscii(text, fallback = '-') {
  if (!text) return fallback;
  // Standard Helvetica in jsPDF cannot render Bengali script; transliterate/preserve ASCII safely
  const asciiOnly = String(text).replace(/[^\x20-\x7E]/g, '').trim();
  return asciiOnly || fallback;
}

function fmtRs(val) {
  return `Rs. ${Number(val || 0).toFixed(2)}`;
}

async function renderHtmlPdf({ html, format = 'a4', widthPx = 760, filename }) {
  const html2canvasMod = await import('html2canvas');
  const html2canvas = html2canvasMod.default || html2canvasMod;

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = `${widthPx}px`;
  container.style.background = '#ffffff';
  container.style.color = '#1e293b';
  container.style.fontFamily = "'Hind Siliguri', 'Plus Jakarta Sans', system-ui, sans-serif";
  container.innerHTML = html;
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
    });
    const doc = new jsPDF({ unit: 'mm', format });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const imgW = pageW;
    const imgH = (canvas.height * imgW) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    let heightLeft = imgH;
    let position = 0;
    doc.addImage(imgData, 'PNG', 0, position, imgW, imgH);
    heightLeft -= pageH;

    while (heightLeft > 1) {
      position -= pageH;
      doc.addPage();
      doc.addImage(imgData, 'PNG', 0, position, imgW, imgH);
      heightLeft -= pageH;
    }

    doc.save(filename);
    return true;
  } finally {
    document.body.removeChild(container);
  }
}

/**
 * Download a crisp counter receipt PDF for a single bill.
 */
export async function downloadBillReceiptPdf({ shop, bill, items = [], customer = null }) {
  const filename = `bill-${String(bill.id || Date.now()).slice(0, 8)}.pdf`;
  const dateStr = new Date(bill.created_at || Date.now()).toLocaleString('en-IN');

  const needsUnicode = hasUnicode([
    shop?.shop_name,
    shop?.owner_name,
    customer?.name,
    ...items.map((it) => it.product_name),
  ]);

  if (needsUnicode && typeof document !== 'undefined') {
    const rowsHtml = items
      .map(
        (item, idx) => `
        <tr style="border-bottom:1px solid #e7e5e4;">
          <td style="padding:7px 8px;">${escapeHtml(item.product_name || `Item #${idx + 1}`)}</td>
          <td style="padding:7px 8px;text-align:right;">${Number(item.qty)}</td>
          <td style="padding:7px 8px;text-align:right;">${fmtRs(item.unit_price)}</td>
          <td style="padding:7px 8px;text-align:right;font-weight:700;">${fmtRs(item.subtotal)}</td>
        </tr>`
      )
      .join('');

    const html = `
      <div style="font-size:13px;line-height:1.45;color:#1c1917;">
        <div style="background:#047857;color:#fff;padding:18px 20px;">
          <div style="font-size:20px;font-weight:800;">${escapeHtml(shop?.shop_name || 'Gramin Dokan')}</div>
          <div style="font-size:12px;opacity:0.92;margin-top:4px;">
            Owner: ${escapeHtml(shop?.owner_name || 'Shopkeeper')} | Ph: ${escapeHtml(shop?.phone || '-')}
          </div>
        </div>
        <div style="padding:16px 20px;">
          <div style="font-size:15px;font-weight:700;margin-bottom:4px;">Bill Receipt</div>
          <div style="font-size:12px;color:#57534e;">Date: ${escapeHtml(dateStr)}</div>
          <div style="font-size:12px;color:#57534e;margin-bottom:12px;">
            Customer: ${
              customer
                ? `${escapeHtml(customer.name)} (${escapeHtml(customer.phone)})`
                : 'Walk-in Customer'
            }
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#047857;color:#fff;">
                <th style="padding:7px 8px;text-align:left;">Item</th>
                <th style="padding:7px 8px;text-align:right;">Qty</th>
                <th style="padding:7px 8px;text-align:right;">Rate</th>
                <th style="padding:7px 8px;text-align:right;">Subtotal</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="margin-top:14px;padding-top:10px;border-top:2px solid #e7e5e4;">
            <div style="font-size:16px;font-weight:800;">Total Amount: ${fmtRs(bill.total_amount)}</div>
            <div style="font-size:12px;color:#44403c;margin-top:4px;">
              Cash: ${fmtRs(bill.cash_paid)} &nbsp;|&nbsp; UPI: ${fmtRs(bill.upi_paid)} &nbsp;|&nbsp; Baki: ${fmtRs(bill.baki_amount)}
            </div>
            ${shop?.upi_id ? `<div style="font-size:11px;color:#78716c;margin-top:6px;">UPI ID: ${escapeHtml(shop.upi_id)}</div>` : ''}
          </div>
        </div>
      </div>`;

    try {
      await renderHtmlPdf({ html, format: 'a5', widthPx: 560, filename });
      return;
    } catch {
      // Fallback to ASCII vector PDF below
    }
  }

  const doc = new jsPDF({ unit: 'mm', format: 'a5' });

  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, 148, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(safeAscii(shop?.shop_name, 'Gramin Dokan'), 10, 12);
  doc.setFontSize(9);
  doc.text(
    `Owner: ${safeAscii(shop?.owner_name, 'Shopkeeper')} | Ph: ${safeAscii(shop?.phone, '-')}`,
    10,
    19
  );

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.text(`Bill Receipt`, 10, 34);
  doc.setFontSize(8.5);
  doc.text(`Date: ${dateStr}`, 10, 39);
  doc.text(
    `Customer: ${customer ? `${safeAscii(customer.name, 'Customer')} (${customer.phone})` : 'Walk-in Customer'}`,
    10,
    44
  );

  autoTable(doc, {
    startY: 49,
    head: [['Item', 'Qty', 'Rate', 'Subtotal']],
    body: items.map((item, idx) => [
      safeAscii(item.product_name, `Item #${idx + 1}`),
      String(Number(item.qty)),
      fmtRs(item.unit_price),
      fmtRs(item.subtotal),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2 },
    headStyles: { fillColor: [4, 120, 87], textColor: 255 },
    margin: { left: 10, right: 10 },
  });

  const finalY = doc.lastAutoTable.finalY + 6;
  doc.setFontSize(11);
  doc.text(`Total Amount: ${fmtRs(bill.total_amount)}`, 10, finalY);
  doc.setFontSize(9);
  doc.text(
    `Cash: ${fmtRs(bill.cash_paid)}   |   UPI: ${fmtRs(bill.upi_paid)}   |   Baki: ${fmtRs(bill.baki_amount)}`,
    10,
    finalY + 6
  );

  if (shop?.upi_id) {
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`UPI ID: ${safeAscii(shop.upi_id)}`, 10, finalY + 13);
  }

  doc.save(filename);
}

/**
 * Download individual customer Baki Khata statement PDF.
 */
export async function downloadCustomerKhataPdf({ shop, customer, transactions = [] }) {
  const safeSlug = safeAscii(customer.name, 'customer').replace(/\s+/g, '_');
  const filename = `khata-${safeSlug}.pdf`;
  const needsUnicode = hasUnicode([
    shop?.shop_name,
    customer?.name,
    ...transactions.map((tx) => tx.note),
  ]);

  if (needsUnicode && typeof document !== 'undefined') {
    const rowsHtml = transactions
      .map(
        (tx) => `
        <tr style="border-bottom:1px solid #e7e5e4;">
          <td style="padding:7px 8px;">${escapeHtml(new Date(tx.created_at).toLocaleDateString('en-IN'))}</td>
          <td style="padding:7px 8px;">${tx.type === 'DIYECHI' ? 'DIYECHI (+ Baki)' : 'PEYECHI (Paid)'}</td>
          <td style="padding:7px 8px;text-align:right;font-weight:700;">${fmtRs(tx.amount)}</td>
          <td style="padding:7px 8px;">${escapeHtml(tx.note || '-')}</td>
        </tr>`
      )
      .join('');

    const html = `
      <div style="font-size:13px;line-height:1.45;color:#1c1917;">
        <div style="background:#047857;color:#fff;padding:18px 22px;">
          <div style="font-size:20px;font-weight:800;">${escapeHtml(shop?.shop_name || 'Gramin Dokan')} - Baki Khata</div>
          <div style="font-size:12px;opacity:0.92;margin-top:4px;">
            Generated: ${escapeHtml(new Date().toLocaleDateString('en-IN'))} | UPI: ${escapeHtml(shop?.upi_id || '-')}
          </div>
        </div>
        <div style="padding:18px 22px;">
          <div style="font-size:16px;font-weight:700;">Customer: ${escapeHtml(customer.name)} (${escapeHtml(customer.phone)})</div>
          <div style="font-size:14px;font-weight:700;color:#b91c1c;margin:4px 0 14px;">
            Current Pending Baki: ${fmtRs(customer.current_baki)}
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#047857;color:#fff;">
                <th style="padding:8px;text-align:left;">Date</th>
                <th style="padding:8px;text-align:left;">Type</th>
                <th style="padding:8px;text-align:right;">Amount</th>
                <th style="padding:8px;text-align:left;">Note</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>`;

    try {
      await renderHtmlPdf({ html, format: 'a4', widthPx: 760, filename });
      return;
    } catch {
      // Fallback to ASCII vector PDF below
    }
  }

  const doc = new jsPDF();

  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(`${safeAscii(shop?.shop_name, 'Gramin Dokan')} - Baki Khata`, 14, 13);
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')} | UPI: ${safeAscii(shop?.upi_id)}`, 14, 21);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(12);
  doc.text(`Customer: ${safeAscii(customer.name, 'Customer')} (${customer.phone})`, 14, 38);
  doc.setFontSize(11);
  doc.text(`Current Pending Baki: ${fmtRs(customer.current_baki)}`, 14, 45);

  autoTable(doc, {
    startY: 52,
    head: [['Date', 'Type', 'Amount', 'Note']],
    body: transactions.map((tx) => [
      new Date(tx.created_at).toLocaleDateString('en-IN'),
      tx.type === 'DIYECHI' ? 'DIYECHI (+ Baki)' : 'PEYECHI (Paid)',
      fmtRs(tx.amount),
      safeAscii(tx.note, '-'),
    ]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [4, 120, 87] },
  });

  doc.save(filename);
}

/**
 * Download Monthly Sales & Baki Summary PDF.
 */
export async function downloadMonthlySummaryPdf({ shop, summary, bills = [], customersWithBaki = [] }) {
  const filename = `gramin-dokan-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  const needsUnicode = hasUnicode([
    shop?.shop_name,
    ...customersWithBaki.map((c) => c.name),
  ]);

  if (needsUnicode && typeof document !== 'undefined') {
    const custRows = customersWithBaki.length
      ? customersWithBaki
          .map(
            (c) => `
            <tr style="border-bottom:1px solid #e7e5e4;">
              <td style="padding:6px 8px;">${escapeHtml(c.name)}</td>
              <td style="padding:6px 8px;">${escapeHtml(c.phone || '-')}</td>
              <td style="padding:6px 8px;text-align:right;font-weight:700;">${fmtRs(c.current_baki)}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="3" style="padding:8px;">No pending baki</td></tr>`;

    const billRows = bills.length
      ? bills
          .slice(0, 40)
          .map(
            (b) => `
            <tr style="border-bottom:1px solid #e7e5e4;">
              <td style="padding:6px 8px;">${escapeHtml(new Date(b.created_at).toLocaleDateString('en-IN'))}</td>
              <td style="padding:6px 8px;text-align:right;">${fmtRs(b.total_amount)}</td>
              <td style="padding:6px 8px;text-align:right;">${fmtRs(b.cash_paid)}</td>
              <td style="padding:6px 8px;text-align:right;">${fmtRs(b.upi_paid)}</td>
              <td style="padding:6px 8px;text-align:right;">${fmtRs(b.baki_amount)}</td>
              <td style="padding:6px 8px;text-align:right;">${fmtRs(b.total_profit)}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="6" style="padding:8px;">No bills in period</td></tr>`;

    const html = `
      <div style="font-size:13px;line-height:1.45;color:#1c1917;">
        <div style="background:#047857;color:#fff;padding:18px 22px;">
          <div style="font-size:20px;font-weight:800;">${escapeHtml(shop?.shop_name || 'Gramin Dokan')} - Sales &amp; Baki Report</div>
          <div style="font-size:12px;opacity:0.92;margin-top:4px;">
            Period: ${escapeHtml(summary.periodLabel)} | Generated: ${escapeHtml(new Date().toLocaleDateString('en-IN'))}
          </div>
        </div>
        <div style="padding:18px 22px;">
          <h3 style="font-size:14px;font-weight:700;margin:0 0 8px;">1. Profit &amp; Loss Summary</h3>
          <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px;">
            <thead><tr style="background:#047857;color:#fff;"><th style="padding:7px 8px;text-align:left;">Metric</th><th style="padding:7px 8px;text-align:right;">Amount</th></tr></thead>
            <tbody>
              <tr style="border-bottom:1px solid #e7e5e4;"><td style="padding:6px 8px;">Total Sales</td><td style="padding:6px 8px;text-align:right;">${fmtRs(summary.totalSales)}</td></tr>
              <tr style="border-bottom:1px solid #e7e5e4;"><td style="padding:6px 8px;">Cash Collected</td><td style="padding:6px 8px;text-align:right;">${fmtRs(summary.cashSales)}</td></tr>
              <tr style="border-bottom:1px solid #e7e5e4;"><td style="padding:6px 8px;">UPI Collected</td><td style="padding:6px 8px;text-align:right;">${fmtRs(summary.upiSales)}</td></tr>
              <tr style="border-bottom:1px solid #e7e5e4;"><td style="padding:6px 8px;">Baki Issued</td><td style="padding:6px 8px;text-align:right;">${fmtRs(summary.bakiSales)}</td></tr>
              <tr style="border-bottom:1px solid #e7e5e4;"><td style="padding:6px 8px;">Gross Product Profit</td><td style="padding:6px 8px;text-align:right;">${fmtRs(summary.grossProfit)}</td></tr>
              <tr style="border-bottom:1px solid #e7e5e4;"><td style="padding:6px 8px;">Total Shop Expenses</td><td style="padding:6px 8px;text-align:right;">${fmtRs(summary.totalExpenses)}</td></tr>
              <tr><td style="padding:6px 8px;font-weight:800;">Net Profit (Lav-Loksan)</td><td style="padding:6px 8px;text-align:right;font-weight:800;">${fmtRs(summary.netProfit)}</td></tr>
            </tbody>
          </table>

          <h3 style="font-size:14px;font-weight:700;margin:0 0 8px;">2. Customer Baki Balances (${customersWithBaki.length})</h3>
          <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:18px;">
            <thead><tr style="background:#d97706;color:#fff;"><th style="padding:7px 8px;text-align:left;">Customer</th><th style="padding:7px 8px;text-align:left;">Phone</th><th style="padding:7px 8px;text-align:right;">Pending Baki</th></tr></thead>
            <tbody>${custRows}</tbody>
          </table>

          <h3 style="font-size:14px;font-weight:700;margin:0 0 8px;">3. Recent Bills (${bills.length})</h3>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead><tr style="background:#1e293b;color:#fff;"><th style="padding:7px 8px;text-align:left;">Date</th><th style="padding:7px 8px;text-align:right;">Total</th><th style="padding:7px 8px;text-align:right;">Cash</th><th style="padding:7px 8px;text-align:right;">UPI</th><th style="padding:7px 8px;text-align:right;">Baki</th><th style="padding:7px 8px;text-align:right;">Profit</th></tr></thead>
            <tbody>${billRows}</tbody>
          </table>
        </div>
      </div>`;

    try {
      await renderHtmlPdf({ html, format: 'a4', widthPx: 760, filename });
      return;
    } catch {
      // Fallback to ASCII vector PDF below
    }
  }

  const doc = new jsPDF();

  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(`${safeAscii(shop?.shop_name, 'Gramin Dokan')} - Sales & Baki Report`, 14, 13);
  doc.setFontSize(9);
  doc.text(
    `Period: ${summary.periodLabel} | Generated: ${new Date().toLocaleDateString('en-IN')}`,
    14,
    21
  );

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.text('1. Profit & Loss Summary', 14, 38);

  autoTable(doc, {
    startY: 42,
    head: [['Metric', 'Amount']],
    body: [
      ['Total Sales', fmtRs(summary.totalSales)],
      ['Cash Collected', fmtRs(summary.cashSales)],
      ['UPI Collected', fmtRs(summary.upiSales)],
      ['Baki Issued', fmtRs(summary.bakiSales)],
      ['Gross Product Profit', fmtRs(summary.grossProfit)],
      ['Total Shop Expenses', fmtRs(summary.totalExpenses)],
      ['Net Profit (Lav-Loksan)', fmtRs(summary.netProfit)],
    ],
    styles: { fontSize: 9.5 },
    headStyles: { fillColor: [4, 120, 87] },
  });

  let nextY = doc.lastAutoTable.finalY + 10;
  doc.setFontSize(11);
  doc.text(`2. Customer Baki Balances (${customersWithBaki.length})`, 14, nextY);

  autoTable(doc, {
    startY: nextY + 4,
    head: [['Customer', 'Phone', 'Pending Baki']],
    body:
      customersWithBaki.length > 0
        ? customersWithBaki.map((c, idx) => [
            safeAscii(c.name, `Customer #${idx + 1}`),
            c.phone || '-',
            fmtRs(c.current_baki),
          ])
        : [['No pending baki', '-', 'Rs. 0.00']],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [217, 119, 6] },
  });

  nextY = doc.lastAutoTable.finalY + 10;
  if (nextY > 250) {
    doc.addPage();
    nextY = 18;
  }
  doc.setFontSize(11);
  doc.text(`3. Recent Bills (${bills.length})`, 14, nextY);

  autoTable(doc, {
    startY: nextY + 4,
    head: [['Date', 'Total', 'Cash', 'UPI', 'Baki', 'Profit']],
    body:
      bills.length > 0
        ? bills.slice(0, 40).map((b) => [
            new Date(b.created_at).toLocaleDateString('en-IN'),
            fmtRs(b.total_amount),
            fmtRs(b.cash_paid),
            fmtRs(b.upi_paid),
            fmtRs(b.baki_amount),
            fmtRs(b.total_profit),
          ])
        : [['No bills in period', '-', '-', '-', '-', '-']],
    styles: { fontSize: 8.5 },
    headStyles: { fillColor: [30, 41, 59] },
  });

  doc.save(filename);
}
