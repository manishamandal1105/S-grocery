import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function safeAscii(text, fallback = '-') {
  if (!text) return fallback;
  // Standard Helvetica in jsPDF cannot render Bengali script; transliterate/preserve ASCII safely
  const asciiOnly = String(text).replace(/[^\x20-\x7E]/g, '').trim();
  return asciiOnly || fallback;
}

function fmtRs(val) {
  return `Rs. ${Number(val || 0).toFixed(2)}`;
}

/**
 * Download a crisp counter receipt PDF for a single bill.
 */
export function downloadBillReceiptPdf({ shop, bill, items = [], customer = null }) {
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
  const dateStr = new Date(bill.created_at || Date.now()).toLocaleString('en-IN');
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
    doc.text(`UPI ID: ${shop.upi_id}`, 10, finalY + 13);
  }

  doc.save(`bill-${String(bill.id || Date.now()).slice(0, 8)}.pdf`);
}

/**
 * Download individual customer Baki Khata statement PDF.
 */
export function downloadCustomerKhataPdf({ shop, customer, transactions = [] }) {
  const doc = new jsPDF();

  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(`${safeAscii(shop?.shop_name, 'Gramin Dokan')} - Baki Khata`, 14, 13);
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')} | UPI: ${shop?.upi_id || '-'}`, 14, 21);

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

  doc.save(`khata-${safeAscii(customer.name, 'customer').replace(/\s+/g, '_')}.pdf`);
}

/**
 * Download Monthly Sales & Baki Summary PDF.
 */
export function downloadMonthlySummaryPdf({ shop, summary, bills = [], customersWithBaki = [] }) {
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

  doc.save(`gramin-dokan-report-${new Date().toISOString().slice(0, 10)}.pdf`);
}
