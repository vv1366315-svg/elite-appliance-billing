// test/api.test.js - Automated Test Suite for Elite Appliance Service Billing Application
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const dbManager = require('../db.js');
const amountInIndianWords = require('../public/js/num2words.js');

console.log('--- Starting Elite Appliance Service Test Suite ---');

// 1. Test Company Details
console.log('\n[TEST 1] Verifying Company Details in Database...');
const settings = dbManager.getCompanySettings();
assert.strictEqual(settings.company_name, 'Elite Appliance Service');
assert(settings.address.includes('#31, 6th Cross, 8th Main'));
assert(settings.address.includes('Bangalore - 560022'));
assert.strictEqual(settings.phone, '9986492155');
assert.strictEqual(settings.email, 'eliteapplianceservice06@gmail.com');
assert.strictEqual(settings.upi_id, 'vv1366315@oksbi');
assert.strictEqual(settings.logo_url, '/assets/logo.png');
assert.strictEqual(settings.qr_url, '/assets/payment_qr.jpg');
assert.strictEqual(settings.signature_url, '/assets/signature.png');
console.log('✔ Company details & permanent signature strictly match specifications.');

// 2. Test Verification of Non-GST Schema
console.log('\n[TEST 2] Verifying Non-GST Schema (No GST columns in DB)...');
const invoiceColumns = dbManager.db.prepare("PRAGMA table_info(invoices)").all();
const colNames = invoiceColumns.map(c => c.name.toLowerCase());
assert(!colNames.includes('gstin'), 'GSTIN column must not exist');
assert(!colNames.includes('gst_rate'), 'gst_rate column must not exist');
assert(!colNames.includes('cgst'), 'cgst column must not exist');
assert(!colNames.includes('sgst'), 'sgst column must not exist');
assert(!colNames.includes('igst'), 'igst column must not exist');
assert(!colNames.includes('tax_amount'), 'tax_amount column must not exist');
console.log('✔ Verified zero GST columns in invoices table.');

// 3. Test Manual Item Calculations & Totals
console.log('\n[TEST 3] Verifying Manual Dynamic Item Calculations...');
const sampleItems = [
  { item_name: 'Washing Machine Drum Bearing Replacement', quantity: 1, price_per_unit: 1850.00 },
  { item_name: 'Motor Carbon Brushes (Set of 2)', quantity: 2, price_per_unit: 450.00 },
  { item_name: 'Drain Pump Assembly', quantity: 1, price_per_unit: 1200.00 },
  { item_name: 'Home Service & Inspection Labor', quantity: 1, price_per_unit: 500.00 }
];

const discount = 200.00;
const amountReceived = 3000.00;

const totals = dbManager.calculateInvoiceTotals(sampleItems, discount, amountReceived);

// Expected:
// Row 1: 1 * 1850 = 1850
// Row 2: 2 * 450 = 900
// Row 3: 1 * 1200 = 1200
// Row 4: 1 * 500 = 500
// Subtotal = 1850 + 900 + 1200 + 500 = 4450.00
// Grand Total = 4450 - 200 = 4250.00
// Balance Due = 4250 - 3000 = 1250.00
// Status = 'Partial'

assert.strictEqual(totals.items[0].amount, 1850.00);
assert.strictEqual(totals.items[1].amount, 900.00);
assert.strictEqual(totals.items[2].amount, 1200.00);
assert.strictEqual(totals.items[3].amount, 500.00);
assert.strictEqual(totals.subtotal, 4450.00);
assert.strictEqual(totals.discount, 200.00);
assert.strictEqual(totals.grand_total, 4250.00);
assert.strictEqual(totals.amount_received, 3000.00);
assert.strictEqual(totals.balance_due, 1250.00);
assert.strictEqual(totals.status, 'PARTIALLY PAID');
console.log('✔ Dynamic manual row math and partial balance correctly computed.');

// 4. Test Invoice Creation & Persistence
console.log('\n[TEST 4] Verifying Full Invoice Creation in SQLite...');
// Clean up any previous test record
const existingTest = dbManager.db.prepare("SELECT id FROM invoices WHERE invoice_number LIKE 'EAS-2026-TEST%'").all();
for (const row of existingTest) {
  dbManager.deleteInvoice(row.id);
}

const testNumber = `EAS-2026-TEST-${Date.now()}`;
const invoiceData = {
  invoice_number: testNumber,
  invoice_date: '2026-11-05',
  customer_name: 'Suresh Kumar',
  customer_phone: '9845098765',
  customer_address: '#14, 2nd Cross, Malleshwaram, Bangalore',
  notes: '60 days service warranty',
  items: sampleItems,
  discount: discount,
  amount_received: amountReceived
};

const created = dbManager.createInvoice(invoiceData);
assert(created.id, 'Created invoice must have an ID');
assert.strictEqual(created.invoice_number, testNumber);
assert.strictEqual(created.grand_total, 4250.00);
assert.strictEqual(created.balance_due, 1250.00);
assert.strictEqual(created.items.length, 4);
assert.strictEqual(created.items[0].serial_number, 1);
assert.strictEqual(created.items[3].serial_number, 4);
console.log('✔ Invoice and dynamic items persisted with foreign key relationship.');

// 5. Test Indian Number to Words Converter
console.log('\n[TEST 5] Verifying Indian Currency Number to Words...');
const words1 = amountInIndianWords(4250.00);
assert.strictEqual(words1, 'Rupees Four Thousand Two Hundred Fifty Only');

const words2 = amountInIndianWords(154250.75);
assert.strictEqual(words2, 'Rupees One Lakh Fifty-Four Thousand Two Hundred Fifty and Seventy-Five Paise Only');

const words3 = amountInIndianWords(0);
assert.strictEqual(words3, 'Rupees Zero Only');
console.log(`✔ Amount in Words Verified: 4250.00 -> "${words1}"`);
console.log(`✔ Amount in Words Verified: 154250.75 -> "${words2}"`);

// 6. Test Dashboard Stats
console.log('\n[TEST 6] Verifying Dashboard Aggregations...');
const stats = dbManager.getDashboardStats();
assert(stats.totals.total_invoices >= 1);
assert(parseFloat(stats.totals.total_revenue) >= 4250.00);
assert(parseFloat(stats.totals.total_received) >= 3000.00);
assert(parseFloat(stats.totals.total_balance_due) >= 1250.00);
console.log('✔ Dashboard statistics aggregation verified.');

// 7. Test Next Sequential Invoice Number (starts at 1000)
console.log('\n[TEST 7] Verifying Next Invoice Number Sequencing (starting at 1000)...');
const nextInv = dbManager.getNextInvoiceNumber();
assert(/^EAS-\d{4}-\d{4,}$/.test(nextInv), `Next number format should match pattern: ${nextInv}`);
const nextSeqNum = parseInt(nextInv.split('-').pop(), 10);
assert(nextSeqNum >= 1000, `Bill number must start from 1000 or higher, got ${nextInv}`);
console.log(`✔ Next invoice number generated: ${nextInv} (starts from 1000)`);

// 8. Test Editable Payment Status, Auto-Synced Amounts & Isolation
console.log('\n[TEST 8] Verifying Payment Status Transitions, Synchronization & Isolation...');
const invA = dbManager.createInvoice({
  invoice_number: `EAS-2026-TEST-A-${Date.now()}`,
  invoice_date: '2026-12-05',
  customer_name: 'Payment Test A',
  customer_phone: '9900112233',
  items: [{ item_name: 'AC Compressor Repair', quantity: 1, price_per_unit: 5000 }],
  discount: 0,
  amount_received: 0,
  status: 'UNPAID'
});
const invB = dbManager.createInvoice({
  invoice_number: `EAS-2026-TEST-B-${Date.now()}`,
  invoice_date: '2026-12-05',
  customer_name: 'Payment Test B',
  customer_phone: '9900445566',
  items: [{ item_name: 'Fridge Gas Refill', quantity: 1, price_per_unit: 5000 }],
  discount: 0,
  amount_received: 0,
  status: 'UNPAID'
});

// 8a. UNPAID -> PAID
const paidA = dbManager.updateInvoicePayment(invA.id, { status: 'PAID' });
assert.strictEqual(paidA.status, 'PAID');
assert.strictEqual(paidA.amount_received, 5000);
assert.strictEqual(paidA.balance_due, 0);

// Verify isolation: invB must still be UNPAID
const checkB1 = dbManager.getInvoiceById(invB.id);
assert.strictEqual(checkB1.status, 'UNPAID');
assert.strictEqual(checkB1.amount_received, 0);
assert.strictEqual(checkB1.balance_due, 5000);

// 8b. PAID -> UNPAID
const unpaidA = dbManager.updateInvoicePayment(invA.id, { status: 'UNPAID' });
assert.strictEqual(unpaidA.status, 'UNPAID');
assert.strictEqual(unpaidA.amount_received, 0);
assert.strictEqual(unpaidA.balance_due, 5000);

// 8c. PARTIALLY PAID (₹5,000 total, ₹2,000 received -> ₹3,000 balance due)
const partialA = dbManager.updateInvoicePayment(invA.id, { status: 'PARTIALLY PAID', amount_received: 2000 });
assert.strictEqual(partialA.status, 'PARTIALLY PAID');
assert.strictEqual(partialA.amount_received, 2000);
assert.strictEqual(partialA.balance_due, 3000);

// 8d. Partial received becomes equal to total -> auto-syncs to PAID
const fullPartialA = dbManager.updateInvoicePayment(invA.id, { status: 'PARTIALLY PAID', amount_received: 5000 });
assert.strictEqual(fullPartialA.status, 'PAID');
assert.strictEqual(fullPartialA.amount_received, 5000);
assert.strictEqual(fullPartialA.balance_due, 0);

// 8e. Negative amount clamped to 0 -> UNPAID
const negA = dbManager.updateInvoicePayment(invA.id, { status: 'PARTIALLY PAID', amount_received: -500 });
assert.strictEqual(negA.status, 'UNPAID');
assert.strictEqual(negA.amount_received, 0);
assert.strictEqual(negA.balance_due, 5000);

// 8f. Amount exceeding total clamped to total -> PAID
const overA = dbManager.updateInvoicePayment(invA.id, { status: 'PARTIALLY PAID', amount_received: 9999 });
assert.strictEqual(overA.status, 'PAID');
assert.strictEqual(overA.amount_received, 5000);
assert.strictEqual(overA.balance_due, 0);

// 8g. Reopen from DB to verify permanent persistence
const reopenedA = dbManager.getInvoiceById(invA.id);
assert.strictEqual(reopenedA.status, 'PAID');
assert.strictEqual(reopenedA.amount_received, 5000);
assert.strictEqual(reopenedA.balance_due, 0);
console.log('✔ Payment status transitions, clamping, isolation & persistence verified.');

// 9. Clean up temporary test invoices (existing customer invoices remain intact)
dbManager.deleteInvoice(created.id);
dbManager.deleteInvoice(invA.id);
dbManager.deleteInvoice(invB.id);
console.log('✔ Test cleanup complete.');

console.log('\n========================================');
console.log(' ALL TESTS PASSED SUCCESSFULLY! (9/9)  ');
console.log('========================================');
