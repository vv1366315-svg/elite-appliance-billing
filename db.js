// db.js - SQLite Database Management for Elite Appliance Service Billing Application
// Uses Node.js native DatabaseSync (node:sqlite) for zero-dependency persistence

const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DB_PATH = path.join(__dirname, 'elite_billing.db');

// Ensure database directory exists
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);

// Enable Foreign Keys and WAL mode for performance and integrity
db.exec('PRAGMA foreign_keys = ON;');

// Initialize schema - STRICTLY NON-GST, NO PREDEFINED PRODUCTS
function initSchema() {
  // Settings table - default company info for Elite Appliance Service
  db.exec(`
    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      account_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      ifsc_code TEXT NOT NULL,
      upi_id TEXT NOT NULL,
      logo_url TEXT NOT NULL,
      qr_url TEXT NOT NULL DEFAULT '/assets/payment_qr.jpg',
      signature_url TEXT NOT NULL DEFAULT '/assets/signature.png'
    );
  `);

  // Invoices table - NO GST columns
  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT UNIQUE NOT NULL,
      invoice_date TEXT NOT NULL,
      due_date TEXT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      customer_address TEXT,
      customer_email TEXT,
      notes TEXT,
      subtotal REAL NOT NULL DEFAULT 0.0,
      discount REAL NOT NULL DEFAULT 0.0,
      grand_total REAL NOT NULL DEFAULT 0.0,
      amount_received REAL NOT NULL DEFAULT 0.0,
      balance_due REAL NOT NULL DEFAULT 0.0,
      status TEXT NOT NULL DEFAULT 'UNPAID',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Dynamic invoice items table - manual entries only
  db.exec(`
    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      serial_number INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      quantity REAL NOT NULL,
      price_per_unit REAL NOT NULL,
      amount REAL NOT NULL,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
    );
  `);

  // Safe schema migrations for existing databases (preserves all existing records)
  try {
    db.exec(`ALTER TABLE company_settings ADD COLUMN qr_url TEXT NOT NULL DEFAULT '/assets/payment_qr.jpg';`);
  } catch (e) {
    // Column already exists
  }

  try {
    db.exec(`ALTER TABLE company_settings ADD COLUMN signature_url TEXT NOT NULL DEFAULT '/assets/signature.png';`);
  } catch (e) {
    // Column already exists
  }

  // Normalize legacy status strings safely without altering amounts or other invoice fields
  db.exec(`UPDATE invoices SET status = 'PAID' WHERE UPPER(TRIM(status)) = 'PAID';`);
  db.exec(`UPDATE invoices SET status = 'UNPAID' WHERE UPPER(TRIM(status)) = 'UNPAID';`);
  db.exec(`UPDATE invoices SET status = 'PARTIALLY PAID' WHERE UPPER(TRIM(status)) IN ('PARTIAL', 'PARTIALLY PAID');`);

  // Populate default company settings if not already present
  const checkSettings = db.prepare('SELECT COUNT(*) as count FROM company_settings WHERE id = 1');
  const result = checkSettings.get();
  if (!result || result.count === 0) {
    const insertSettings = db.prepare(`
      INSERT INTO company_settings (
        id, company_name, address, phone, email,
        bank_name, account_name, account_number, ifsc_code, upi_id, logo_url, qr_url, signature_url
      ) VALUES (
        1,
        'Elite Appliance Service',
        '#31, 6th Cross, 8th Main,\nK.N. Extension,\nBangalore - 560022.',
        '9986492155',
        'eliteapplianceservice06@gmail.com',
        'State Bank of India',
        'Vaishnavi V',
        '40928172910',
        'SBIN0001234',
        'vv1366315@oksbi',
        '/assets/logo.png',
        '/assets/payment_qr.jpg',
        '/assets/signature.png'
      )
    `);
    insertSettings.run();
  } else {
    // Ensure signature_url, logo_url, and qr_url are populated if empty without overwriting custom uploads
    const ensureDefaults = db.prepare(`
      UPDATE company_settings SET
        logo_url = CASE WHEN logo_url IS NULL OR TRIM(logo_url) = '' THEN '/assets/logo.png' ELSE logo_url END,
        qr_url = CASE WHEN qr_url IS NULL OR TRIM(qr_url) = '' THEN '/assets/payment_qr.jpg' ELSE qr_url END,
        signature_url = CASE WHEN signature_url IS NULL OR TRIM(signature_url) = '' THEN '/assets/signature.png' ELSE signature_url END
      WHERE id = 1
    `);
    ensureDefaults.run();
  }
}

initSchema();

// Helper functions
function getCompanySettings() {
  const stmt = db.prepare('SELECT * FROM company_settings WHERE id = 1');
  return stmt.get();
}

function updateCompanySettings(settings) {
  const existing = getCompanySettings() || {};
  const stmt = db.prepare(`
    UPDATE company_settings SET
      company_name = ?,
      address = ?,
      phone = ?,
      email = ?,
      bank_name = ?,
      account_name = ?,
      account_number = ?,
      ifsc_code = ?,
      upi_id = ?,
      logo_url = ?,
      qr_url = ?,
      signature_url = ?
    WHERE id = 1
  `);
  stmt.run(
    settings.company_name || existing.company_name || 'Elite Appliance Service',
    settings.address || existing.address || '#31, 6th Cross, 8th Main,\nK.N. Extension,\nBangalore - 560022.',
    settings.phone || existing.phone || '9986492155',
    settings.email || existing.email || 'eliteapplianceservice06@gmail.com',
    settings.bank_name || existing.bank_name || 'State Bank of India',
    settings.account_name || existing.account_name || 'Vaishnavi V',
    settings.account_number !== undefined ? settings.account_number : (existing.account_number || ''),
    settings.ifsc_code !== undefined ? settings.ifsc_code : (existing.ifsc_code || ''),
    settings.upi_id || existing.upi_id || 'vv1366315@oksbi',
    settings.logo_url || existing.logo_url || '/assets/logo.png',
    settings.qr_url || existing.qr_url || '/assets/payment_qr.jpg',
    settings.signature_url || existing.signature_url || '/assets/signature.png'
  );
  return getCompanySettings();
}

const STARTING_BILL_NUMBER = 1000;

function getNextInvoiceNumber() {
  const year = new Date().getFullYear();
  const prefix = `EAS-${year}-`;
  const stmt = db.prepare(`
    SELECT invoice_number FROM invoices
    WHERE invoice_number LIKE ?
  `);
  const rows = stmt.all(`${prefix}%`);
  const pattern = new RegExp(`^EAS-${year}-(\\d+)$`);

  let maxSeq = STARTING_BILL_NUMBER - 1;
  for (const row of rows) {
    if (!row || !row.invoice_number) continue;
    const match = String(row.invoice_number).trim().match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }

  const nextSeq = Math.max(STARTING_BILL_NUMBER, maxSeq + 1);
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

function getDashboardStats() {
  const totalStmt = db.prepare(`
    SELECT 
      COUNT(*) AS total_invoices,
      COALESCE(SUM(grand_total), 0) AS total_revenue,
      COALESCE(SUM(amount_received), 0) AS total_received,
      COALESCE(SUM(balance_due), 0) AS total_balance_due
    FROM invoices
  `);
  const totals = totalStmt.get();

  const recentStmt = db.prepare(`
    SELECT id, invoice_number, invoice_date, customer_name, customer_phone, grand_total, amount_received, balance_due, status
    FROM invoices
    ORDER BY id DESC
    LIMIT 5
  `);
  const recent = recentStmt.all();

  return {
    totals: {
      total_invoices: totals.total_invoices || 0,
      total_revenue: Number(totals.total_revenue || 0).toFixed(2),
      total_received: Number(totals.total_received || 0).toFixed(2),
      total_balance_due: Number(totals.total_balance_due || 0).toFixed(2)
    },
    recent_invoices: recent
  };
}

function getAllInvoices(search = '') {
  let query = `
    SELECT id, invoice_number, invoice_date, customer_name, customer_phone, grand_total, amount_received, balance_due, status, created_at
    FROM invoices
  `;
  const params = [];

  if (search && search.trim()) {
    query += ` WHERE invoice_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR status LIKE ? `;
    const term = `%${search.trim()}%`;
    params.push(term, term, term, term);
  }

  query += ` ORDER BY id DESC`;
  const stmt = db.prepare(query);
  return stmt.all(...params);
}

function getInvoiceById(id) {
  const invStmt = db.prepare('SELECT * FROM invoices WHERE id = ?');
  const invoice = invStmt.get(id);
  if (!invoice) return null;

  const itemStmt = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY serial_number ASC');
  const items = itemStmt.all(id);

  return {
    ...invoice,
    items: items || []
  };
}

function normalizePaymentStatus(status) {
  if (!status) return null;
  const s = String(status).trim().toUpperCase();
  if (s === 'PAID') return 'PAID';
  if (s === 'UNPAID') return 'UNPAID';
  if (s === 'PARTIAL' || s === 'PARTIALLY PAID') return 'PARTIALLY PAID';
  return null;
}

function synchronizePaymentFields(grandTotal, amountReceivedInput, statusInput) {
  const total = Math.max(0, Math.round((parseFloat(grandTotal) || 0) * 100) / 100);
  const normalizedStatus = normalizePaymentStatus(statusInput);

  let amount_received;
  if (normalizedStatus === 'PAID' && (amountReceivedInput === undefined || amountReceivedInput === null || amountReceivedInput === '')) {
    amount_received = total;
  } else if (normalizedStatus === 'UNPAID' && (amountReceivedInput === undefined || amountReceivedInput === null || amountReceivedInput === '')) {
    amount_received = 0;
  } else {
    const rawReceived = parseFloat(amountReceivedInput);
    if (isNaN(rawReceived)) {
      amount_received = normalizedStatus === 'PAID' ? total : 0;
    } else {
      // Prevent negative amounts and prevent exceeding total invoice amount
      amount_received = Math.min(total, Math.max(0, Math.round(rawReceived * 100) / 100));
    }
  }

  const balance_due = Math.max(0, Math.round((total - amount_received) * 100) / 100);

  let status = 'UNPAID';
  if (total > 0 && amount_received >= total) {
    status = 'PAID';
  } else if (amount_received > 0) {
    status = 'PARTIALLY PAID';
  } else if (total === 0 && normalizedStatus === 'PAID') {
    status = 'PAID';
  }

  return {
    amount_received,
    balance_due,
    status
  };
}

function calculateInvoiceTotals(items, discountInput, amountReceivedInput, statusInput) {
  let subtotal = 0;
  const processedItems = (items || []).map((item, index) => {
    const qty = Math.max(0, parseFloat(item.quantity) || 0);
    const price = Math.max(0, parseFloat(item.price_per_unit) || 0);
    const amount = Math.round(qty * price * 100) / 100;
    subtotal += amount;
    return {
      serial_number: index + 1,
      item_name: (item.item_name || '').trim(),
      quantity: qty,
      price_per_unit: price,
      amount: amount
    };
  });

  subtotal = Math.round(subtotal * 100) / 100;
  const discount = Math.max(0, Math.round((parseFloat(discountInput) || 0) * 100) / 100);
  const grand_total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

  const { amount_received, balance_due, status } = synchronizePaymentFields(
    grand_total,
    amountReceivedInput,
    statusInput
  );

  return {
    items: processedItems,
    subtotal,
    discount,
    grand_total,
    amount_received,
    balance_due,
    status
  };
}

function createInvoice(data) {
  const {
    items,
    subtotal,
    discount,
    grand_total,
    amount_received,
    balance_due,
    status
  } = calculateInvoiceTotals(data.items, data.discount, data.amount_received, data.status);

  const invoiceNumber = data.invoice_number && data.invoice_number.trim() 
    ? data.invoice_number.trim() 
    : getNextInvoiceNumber();

  const insertInvoice = db.prepare(`
    INSERT INTO invoices (
      invoice_number, invoice_date, due_date, customer_name, customer_phone,
      customer_address, customer_email, notes, subtotal, discount,
      grand_total, amount_received, balance_due, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertInvoice.run(
    invoiceNumber,
    data.invoice_date || new Date().toISOString().split('T')[0],
    data.due_date || '',
    data.customer_name || 'Valued Customer',
    data.customer_phone || '',
    data.customer_address || '',
    data.customer_email || '',
    data.notes || '',
    subtotal,
    discount,
    grand_total,
    amount_received,
    balance_due,
    status
  );

  const getNewId = db.prepare('SELECT id FROM invoices WHERE invoice_number = ?');
  const newRecord = getNewId.get(invoiceNumber);
  const invoiceId = newRecord.id;

  const insertItem = db.prepare(`
    INSERT INTO invoice_items (
      invoice_id, serial_number, item_name, quantity, price_per_unit, amount
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const item of items) {
    insertItem.run(
      invoiceId,
      item.serial_number,
      item.item_name,
      item.quantity,
      item.price_per_unit,
      item.amount
    );
  }

  return getInvoiceById(invoiceId);
}

function updateInvoice(id, data) {
  const existing = getInvoiceById(id);
  if (!existing) return null;

  const {
    items,
    subtotal,
    discount,
    grand_total,
    amount_received,
    balance_due,
    status
  } = calculateInvoiceTotals(data.items, data.discount, data.amount_received, data.status);

  const updateStmt = db.prepare(`
    UPDATE invoices SET
      invoice_number = ?,
      invoice_date = ?,
      due_date = ?,
      customer_name = ?,
      customer_phone = ?,
      customer_address = ?,
      customer_email = ?,
      notes = ?,
      subtotal = ?,
      discount = ?,
      grand_total = ?,
      amount_received = ?,
      balance_due = ?,
      status = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  updateStmt.run(
    data.invoice_number || existing.invoice_number,
    data.invoice_date || existing.invoice_date,
    data.due_date || '',
    data.customer_name || existing.customer_name,
    data.customer_phone || '',
    data.customer_address || '',
    data.customer_email || '',
    data.notes || '',
    subtotal,
    discount,
    grand_total,
    amount_received,
    balance_due,
    status,
    id
  );

  // Replace invoice items
  const deleteItems = db.prepare('DELETE FROM invoice_items WHERE invoice_id = ?');
  deleteItems.run(id);

  const insertItem = db.prepare(`
    INSERT INTO invoice_items (
      invoice_id, serial_number, item_name, quantity, price_per_unit, amount
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const item of items) {
    insertItem.run(
      id,
      item.serial_number,
      item.item_name,
      item.quantity,
      item.price_per_unit,
      item.amount
    );
  }

  return getInvoiceById(id);
}

function updateInvoicePayment(id, paymentData) {
  const existing = getInvoiceById(id);
  if (!existing) return null;

  const normalizedStatus = normalizePaymentStatus(paymentData.status);
  let requestedAmount = paymentData.amount_received;

  // If caller explicitly sets PAID or UNPAID without a custom partial amount, force exact sync
  if (normalizedStatus === 'PAID' && (requestedAmount === undefined || requestedAmount === null || requestedAmount === '')) {
    requestedAmount = existing.grand_total;
  } else if (normalizedStatus === 'UNPAID' && (requestedAmount === undefined || requestedAmount === null || requestedAmount === '')) {
    requestedAmount = 0;
  }

  const { amount_received, balance_due, status } = synchronizePaymentFields(
    existing.grand_total,
    requestedAmount,
    normalizedStatus
  );

  const stmt = db.prepare(`
    UPDATE invoices SET
      amount_received = ?,
      balance_due = ?,
      status = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);
  stmt.run(amount_received, balance_due, status, id);

  return getInvoiceById(id);
}

function deleteInvoice(id) {
  const existing = getInvoiceById(id);
  if (!existing) return false;

  const deleteItems = db.prepare('DELETE FROM invoice_items WHERE invoice_id = ?');
  deleteItems.run(id);

  const deleteInv = db.prepare('DELETE FROM invoices WHERE id = ?');
  deleteInv.run(id);

  return true;
}

module.exports = {
  db,
  getCompanySettings,
  updateCompanySettings,
  getNextInvoiceNumber,
  getDashboardStats,
  getAllInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  updateInvoicePayment,
  deleteInvoice,
  calculateInvoiceTotals,
  synchronizePaymentFields,
  normalizePaymentStatus
};
