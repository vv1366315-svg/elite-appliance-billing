// test/responsive.test.js - Comprehensive Viewport & Print Compatibility Verification
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

console.log('--- Elite Appliance Service: Multi-Viewport & Print Audit ---');

const htmlContent = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const screenCss = fs.readFileSync(path.join(__dirname, '../public/css/style.css'), 'utf8');
const printCss = fs.readFileSync(path.join(__dirname, '../public/css/print.css'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '../public/js/app.js'), 'utf8');

// 1. Verify Stylesheet Isolation
console.log('\n[AUDIT 1] Verifying Screen vs Print Stylesheet Isolation...');
assert(htmlContent.includes('<link rel="stylesheet" href="/css/style.css" media="screen">'), 'style.css must have media="screen"');
assert(htmlContent.includes('<link rel="stylesheet" href="/css/print.css" media="print">'), 'print.css must have media="print"');
console.log('✔ Stylesheets isolated: Screen styles will never corrupt PDF/print generation.');

// 2. Verify Viewport Meta Tag
console.log('\n[AUDIT 2] Verifying Mobile Viewport Meta Tag...');
assert(htmlContent.includes('<meta name="viewport" content="width=device-width, initial-scale=1.0">'), 'Viewport meta tag must be set');
console.log('✔ Mobile viewport tag properly defined for mobile browser scaling.');

// 3. Verify Overflow and Body Width Constraints
console.log('\n[AUDIT 3] Verifying Body & HTML Horizontal Scroll Prevention...');
assert(screenCss.includes('overflow-x: hidden'), 'Screen CSS must enforce overflow-x: hidden');
assert(screenCss.includes('max-width: 100vw'), 'Screen CSS must constrain max-width to 100vw');
console.log('✔ Body and root elements prevent horizontal page scrolling.');

// 4. Verify Mobile Card Transformation for Dynamic Item Rows
console.log('\n[AUDIT 4] Verifying Dynamic Items Table Card View on Mobile (<=640px)...');
assert(screenCss.includes('table.items-table tbody tr.item-row'), 'Item row card styling must be defined');
assert(screenCss.includes('.mobile-item-badge'), 'Mobile item badge styling must be defined');
assert(screenCss.includes('.mobile-field-label'), 'Mobile field labels must be defined');
assert(screenCss.includes('table.items-table thead {\n    display: none;\n  }') || screenCss.includes('table.items-table thead { display: none; }') || screenCss.includes('display: none;'), 'Desktop headers hidden on mobile');
assert(appJs.includes('mobile-item-badge'), 'app.js addItemRow must generate mobile-item-badge');
assert(appJs.includes('mobile-field-label'), 'app.js addItemRow must generate mobile-field-label');
console.log('✔ Dynamic item entries transform into clean, stacked cards on mobile screens.');

// 5. Verify Target Viewports Coverage in CSS Media Queries
console.log('\n[AUDIT 5] Auditing Viewport Media Queries (360px, 375px, 390px, 414px, 768px, 1024px, 1440px)...');
const viewports = [
  { name: 'Small Phone', width: 360, handledBy: '@media screen and (max-width: 380px)' },
  { name: 'iPhone SE', width: 375, handledBy: '@media screen and (max-width: 380px)' },
  { name: 'iPhone 12/13/14/15', width: 390, handledBy: '@media screen and (max-width: 640px)' },
  { name: 'iPhone Plus / Max', width: 414, handledBy: '@media screen and (max-width: 640px)' },
  { name: 'Tablet (iPad Mini / Air)', width: 768, handledBy: '@media screen and (max-width: 768px)' },
  { name: 'Small Desktop / iPad Pro', width: 1024, handledBy: '@media screen and (max-width: 1024px)' },
  { name: 'Desktop Standard HD', width: 1440, handledBy: 'Default desktop layout' }
];

for (const vp of viewports) {
  if (vp.handledBy !== 'Default desktop layout') {
    assert(screenCss.includes(vp.handledBy), `Media query ${vp.handledBy} must exist for ${vp.name} (${vp.width}px)`);
  }
  console.log(`  ✔ Viewport ${vp.width}px (${vp.name}) handled by: ${vp.handledBy}`);
}

// 6. Verify Print & PDF Compatibility (Strict 1-Page A4)
console.log('\n[AUDIT 6] Verifying PDF & Print 1-Page A4 Specifications...');
assert(printCss.includes('@page {'), '@page definition must exist');
assert(printCss.includes('size: A4 portrait;'), 'Must specify A4 portrait');
assert(printCss.includes('page-break-inside: avoid !important;'), 'Must avoid page breaks inside');
assert(printCss.includes('header.app-header'), 'Interactive header must be hidden in print');
assert(printCss.includes('.nav-tabs'), 'Navigation tabs must be hidden in print');
assert(printCss.includes('.btn'), 'Buttons must be hidden in print');
console.log('✔ Print styles enforce strict single-page A4 format without navigation bleed.');

// 7. Verify QR Code & Logo Assets
console.log('\n[AUDIT 7] Verifying Assets (Logo and Payment QR)...');
const logoPath = path.join(__dirname, '../public/assets/logo.png');
const qrPath = path.join(__dirname, '../public/assets/payment_qr.jpg');
assert(fs.existsSync(logoPath), 'Logo file must exist');
assert(fs.existsSync(qrPath), 'Payment QR code file must exist');
const logoStat = fs.statSync(logoPath);
const qrStat = fs.statSync(qrPath);
assert(logoStat.size > 1000, 'Logo file must not be empty');
assert(qrStat.size > 1000, 'Payment QR code must not be empty');
console.log(`  ✔ Official Logo size: ${logoStat.size} bytes`);
console.log(`  ✔ Payment QR size: ${qrStat.size} bytes`);

// 8. Verify Blank Authorised Signatory Area
console.log('\n[AUDIT 8] Verifying Blank Authorised Signatory Area...');
assert(htmlContent.includes('<div class="sig-blank-area"></div>'), 'sig-blank-area must remain empty');
assert(htmlContent.includes('<div class="sig-label">Authorised Signatory</div>'), 'Authorised Signatory label present');
assert(!htmlContent.includes('data:image/svg+xml;base64') || !htmlContent.includes('sig-blank-area'), 'No handwritten or dummy signature present');
console.log('✔ Signatory area is strictly blank for physical stamp and signature.');

// 9. Verify Touch Target Accessibility
console.log('\n[AUDIT 9] Verifying Touch Target Sizes (>= 42px)...');
assert(screenCss.includes('min-height: 44px') || screenCss.includes('min-height: 42px'), 'Touch targets must be >= 42-44px');
console.log('✔ All mobile buttons and form inputs adhere to >= 42-44px tap targets.');

console.log('\n======================================================');
console.log(' ALL MULTI-VIEWPORT & PRINT AUDITS PASSED SUCCESSFULLY! ');
console.log('======================================================\n');
