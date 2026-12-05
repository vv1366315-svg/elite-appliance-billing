// server.js - Native Node.js HTTP Server & REST API for Elite Appliance Service Billing
// Built-in SQLite, non-GST, manual item entries, full CRUD operations

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');

const dbManager = require('./db.js');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// MIME types lookup
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

// Helper to send JSON responses
function sendJSON(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data));
}

// Helper to parse JSON body
function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
      // Guard against huge payload
      if (body.length > 5 * 1024 * 1024) {
        reject(new Error('Payload Too Large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        const json = JSON.parse(body);
        resolve(json);
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

// Request Handler
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  // Handle CORS Preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  // --- API ROUTING ---
  if (pathname.startsWith('/api/')) {
    try {
      // 1. Dashboard Stats
      if (pathname === '/api/stats' && method === 'GET') {
        const stats = dbManager.getDashboardStats();
        return sendJSON(res, 200, { success: true, data: stats });
      }

      // 2. Next Invoice Number
      if (pathname === '/api/next-invoice-number' && method === 'GET') {
        const nextNumber = dbManager.getNextInvoiceNumber();
        return sendJSON(res, 200, { success: true, invoice_number: nextNumber });
      }

      // 2b. Network & Phone Connection Info
      if (pathname === '/api/network-info' && method === 'GET') {
        const os = require('node:os');
        const nets = os.networkInterfaces();
        const ips = [];
        for (const name of Object.keys(nets)) {
          for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) {
              ips.push({ name, ip: net.address });
            }
          }
        }
        return sendJSON(res, 200, {
          success: true,
          port: PORT,
          local_url: `http://localhost:${PORT}`,
          network_ips: ips,
          preferred_phone_url: ips.length > 0 ? `http://${ips[ips.length - 1].ip}:${PORT}` : `http://localhost:${PORT}`
        });
      }

      // 3. Settings (Company Details)
      if (pathname === '/api/settings' && method === 'GET') {
        const settings = dbManager.getCompanySettings();
        return sendJSON(res, 200, { success: true, data: settings });
      }

      if (pathname === '/api/settings' && method === 'POST') {
        const body = await parseRequestBody(req);
        const updated = dbManager.updateCompanySettings(body);
        return sendJSON(res, 200, { success: true, data: updated, message: 'Settings saved successfully' });
      }

      // 4. Logo Upload (Base64 data url)
      if (pathname === '/api/upload-logo' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.image_data) {
          return sendJSON(res, 400, { success: false, message: 'No image data provided' });
        }

        // Parse base64 data URL
        const matches = body.image_data.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
        if (!matches) {
          return sendJSON(res, 400, { success: false, message: 'Invalid image format. Base64 data URL required.' });
        }

        const ext = matches[1] === 'svg+xml' ? 'svg' : matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        const filename = `uploaded_logo.${ext}`;
        const filePath = path.join(PUBLIC_DIR, 'assets', filename);

        fs.writeFileSync(filePath, buffer);

        // Update settings with the new logo URL
        const currentSettings = dbManager.getCompanySettings();
        currentSettings.logo_url = `/assets/${filename}?t=${Date.now()}`;
        dbManager.updateCompanySettings(currentSettings);

        return sendJSON(res, 200, {
          success: true,
          logo_url: currentSettings.logo_url,
          message: 'Logo updated successfully'
        });
      }

      // 4b. QR Code Upload (Base64 data url)
      if (pathname === '/api/upload-qr' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.image_data) {
          return sendJSON(res, 400, { success: false, message: 'No image data provided' });
        }

        const matches = body.image_data.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
        if (!matches) {
          return sendJSON(res, 400, { success: false, message: 'Invalid image format. Base64 data URL required.' });
        }

        const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        const filename = `uploaded_qr.${ext}`;
        const filePath = path.join(PUBLIC_DIR, 'assets', filename);

        fs.writeFileSync(filePath, buffer);

        const currentSettings = dbManager.getCompanySettings();
        currentSettings.qr_url = `/assets/${filename}?t=${Date.now()}`;
        dbManager.updateCompanySettings(currentSettings);

        return sendJSON(res, 200, {
          success: true,
          qr_url: currentSettings.qr_url,
          message: 'Payment QR updated successfully'
        });
      }

      // 4c. Authorised Signature Upload (Base64 data url)
      if (pathname === '/api/upload-signature' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.image_data) {
          return sendJSON(res, 400, { success: false, message: 'No signature image data provided' });
        }

        const matches = body.image_data.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
        if (!matches) {
          return sendJSON(res, 400, { success: false, message: 'Invalid image format. Base64 data URL required.' });
        }

        const ext = matches[1] === 'jpeg' ? 'jpg' : (matches[1] === 'svg+xml' ? 'svg' : matches[1]);
        const buffer = Buffer.from(matches[2], 'base64');
        const filename = `uploaded_signature.${ext}`;
        const filePath = path.join(PUBLIC_DIR, 'assets', filename);

        fs.writeFileSync(filePath, buffer);

        const currentSettings = dbManager.getCompanySettings();
        currentSettings.signature_url = `/assets/${filename}?t=${Date.now()}`;
        dbManager.updateCompanySettings(currentSettings);

        return sendJSON(res, 200, {
          success: true,
          signature_url: currentSettings.signature_url,
          message: 'Authorised signature saved permanently'
        });
      }

      // 5. Invoices Collection: GET (Search/List) & POST (Create)
      if (pathname === '/api/invoices') {
        if (method === 'GET') {
          const search = parsedUrl.query.search || '';
          const list = dbManager.getAllInvoices(search);
          return sendJSON(res, 200, { success: true, data: list });
        }

        if (method === 'POST') {
          const body = await parseRequestBody(req);
          
          if (!body.customer_name || !body.customer_name.trim()) {
            return sendJSON(res, 400, { success: false, message: 'Customer Name is required' });
          }

          if (!body.items || !Array.isArray(body.items) || body.items.length === 0) {
            return sendJSON(res, 400, { success: false, message: 'At least one manual item is required' });
          }

          const created = dbManager.createInvoice(body);
          return sendJSON(res, 201, {
            success: true,
            data: created,
            message: `Invoice ${created.invoice_number} generated successfully`
          });
        }
      }

      // 6a. Single Invoice Payment Update: PATCH / POST /api/invoices/:id/payment
      const invoicePaymentMatch = pathname.match(/^\/api\/invoices\/(\d+)\/payment$/);
      if (invoicePaymentMatch && (method === 'PATCH' || method === 'POST' || method === 'PUT')) {
        const id = parseInt(invoicePaymentMatch[1], 10);
        const body = await parseRequestBody(req);
        const updated = dbManager.updateInvoicePayment(id, body);
        if (!updated) {
          return sendJSON(res, 404, { success: false, message: 'Invoice not found' });
        }
        return sendJSON(res, 200, {
          success: true,
          data: updated,
          message: `Payment updated to ${updated.status}`
        });
      }

      // 6. Single Invoice Operations: GET, PUT, DELETE
      const invoiceIdMatch = pathname.match(/^\/api\/invoices\/(\d+)$/);
      if (invoiceIdMatch) {
        const id = parseInt(invoiceIdMatch[1], 10);

        if (method === 'GET') {
          const invoice = dbManager.getInvoiceById(id);
          if (!invoice) {
            return sendJSON(res, 404, { success: false, message: 'Invoice not found' });
          }
          return sendJSON(res, 200, { success: true, data: invoice });
        }

        if (method === 'PUT') {
          const body = await parseRequestBody(req);
          const updated = dbManager.updateInvoice(id, body);
          if (!updated) {
            return sendJSON(res, 404, { success: false, message: 'Invoice not found' });
          }
          return sendJSON(res, 200, { success: true, data: updated, message: 'Invoice updated successfully' });
        }

        if (method === 'DELETE') {
          const deleted = dbManager.deleteInvoice(id);
          if (!deleted) {
            return sendJSON(res, 404, { success: false, message: 'Invoice not found' });
          }
          return sendJSON(res, 200, { success: true, message: 'Invoice deleted successfully' });
        }
      }

      // Unmatched API Route
      return sendJSON(res, 404, { success: false, message: 'API route not found' });

    } catch (err) {
      console.error('API Error:', err);
      return sendJSON(res, 500, { success: false, message: err.message || 'Internal Server Error' });
    }
  }

  // --- STATIC ASSET SERVING ---
  let safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  if (safePath === '/' || safePath === '\\') {
    safePath = '/index.html';
  }

  const filePath = path.join(PUBLIC_DIR, safePath);

  // Security check: ensure filePath is within PUBLIC_DIR
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('403 Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html for Single Page UI
      const indexPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexPath, (readErr, content) => {
        if (readErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('404 Not Found');
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

if (require.main === module) {
  const os = require('node:os');
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push({ name, ip: net.address });
      }
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`====================================================`);
    console.log(`  ELITE APPLIANCE SERVICE - BILLING APPLICATION     `);
    console.log(`  PC Access:      http://localhost:${PORT}           `);
    ips.forEach(i => {
      console.log(`  Phone Access:   http://${i.ip}:${PORT}  (${i.name})`);
    });
    console.log(`  - Strictly Non-GST Invoices                       `);
    console.log(`  - Manual Dynamic Item Entries                     `);
    console.log(`  - Enlarged Payment QR Code & Instant UPI          `);
    console.log(`====================================================`);
  });
}

module.exports = server;
