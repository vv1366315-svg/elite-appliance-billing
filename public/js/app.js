// app.js - Frontend Application Controller for Elite Appliance Service Billing
// Strictly Non-GST, Manual Dynamic Item Rows, Real-time Rupee Calculations & PDF/Print
// Dual Engine: Seamlessly connects to Node.js / SQLite backend API with automatic LocalStorage offline fallback

const app = {
  currentInvoice: null,
  cachedInvoices: [],
  settings: {
    company_name: 'Elite Appliance Service',
    address: '#31, 6th Cross, 8th Main,\nK.N. Extension,\nBangalore - 560022.',
    phone: '9986492155',
    email: 'eliteapplianceservice06@gmail.com',
    bank_name: 'State Bank of India',
    account_name: 'Vaishnavi V',
    account_number: '40928172910',
    ifsc_code: 'SBIN0001234',
    upi_id: 'vv1366315@oksbi',
    logo_url: '/assets/logo.png',
    qr_url: '/assets/payment_qr.jpg',
    signature_url: '/assets/signature.png'
  },

  init() {
    this.bindEvents();
    this.loadSettings();
    this.loadInvoices();
    this.setInitialDate();
    this.fetchNextInvoiceNumber();
    this.resetItemsTable();
  },

  bindEvents() {
    // Navigation Tabs
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const viewId = e.currentTarget.getAttribute('data-view');
        this.switchTab(viewId);
      });
    });
  },

  switchTab(viewId) {
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

    const targetSection = document.getElementById(viewId);
    if (targetSection) targetSection.classList.add('active');

    const targetBtn = document.querySelector(`.nav-btn[data-view="${viewId}"]`);
    if (targetBtn) targetBtn.classList.add('active');

    if (viewId === 'dashboard-view') {
      this.loadDashboardStats();
    } else if (viewId === 'history-view') {
      this.loadInvoices();
    }
  },

  setInitialDate() {
    const today = new Date().toISOString().split('T')[0];
    const dateInput = document.getElementById('inv-date');
    if (dateInput && !dateInput.value) {
      dateInput.value = today;
    }
  },

  // Format numbers to Indian Rupee (INR) with 2 decimal places: ₹ 1,23,456.78
  formatINR(val) {
    const num = parseFloat(val) || 0;
    const parts = num.toFixed(2).split('.');
    let integerPart = parts[0];
    const decimalPart = parts[1];

    const lastThree = integerPart.substring(integerPart.length - 3);
    const otherNumbers = integerPart.substring(0, integerPart.length - 3);
    if (otherNumbers !== '') {
      integerPart = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + lastThree;
    } else {
      integerPart = lastThree;
    }

    return `₹ ${integerPart}.${decimalPart}`;
  },

  showToast(message, type = 'success') {
    const toast = document.getElementById('toast-notification');
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    setTimeout(() => {
      toast.className = 'toast';
    }, 3500);
  },

  // --- SETTINGS & COMPANY PROFILE ---
  async loadSettings() {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          this.settings = Object.assign(this.settings, data.data);
        }
      } else {
        throw new Error('API unavailable');
      }
    } catch (err) {
      // Fallback to localStorage
      try {
        const stored = localStorage.getItem('eas_settings');
        if (stored) {
          this.settings = Object.assign(this.settings, JSON.parse(stored));
        }
      } catch (e) {
        console.warn('LocalStorage unavailable', e);
      }
    }
    this.applySettingsToUI();
  },

  applySettingsToUI() {
    const s = this.settings;
    if (!s) return;

    const logoUrl = s.logo_url || '/assets/logo.png';
    const qrUrl = s.qr_url || '/assets/payment_qr.jpg';
    const sigUrl = s.signature_url || '/assets/signature.png';

    const headerLogo = document.getElementById('header-logo');
    if (headerLogo) headerLogo.src = logoUrl;

    const previewLogo = document.getElementById('inv-preview-logo');
    if (previewLogo) previewLogo.src = logoUrl;

    const settingsPreview = document.getElementById('settings-logo-preview');
    if (settingsPreview) settingsPreview.src = logoUrl;

    const settingsQrPreview = document.getElementById('settings-qr-preview');
    if (settingsQrPreview) settingsQrPreview.src = qrUrl;

    const previewQrImg = document.getElementById('inv-preview-qr-img');
    if (previewQrImg) previewQrImg.src = qrUrl;

    const settingsSigPreview = document.getElementById('settings-signature-preview');
    if (settingsSigPreview) settingsSigPreview.src = sigUrl;

    const previewSigImg = document.getElementById('inv-preview-signature-img');
    if (previewSigImg) previewSigImg.src = sigUrl;

    const bankName = document.getElementById('setting-bank-name');
    if (bankName) bankName.value = s.bank_name || 'State Bank of India';

    const accName = document.getElementById('setting-account-name');
    if (accName) accName.value = s.account_name || 'Vaishnavi V';

    const accNo = document.getElementById('setting-account-no');
    if (accNo) accNo.value = s.account_number || '40928172910';

    const ifsc = document.getElementById('setting-ifsc');
    if (ifsc) ifsc.value = s.ifsc_code || 'SBIN0001234';

    const upi = document.getElementById('setting-upi');
    if (upi) upi.value = s.upi_id || 'vv1366315@oksbi';
  },

  async handleSaveSettings(e) {
    e.preventDefault();
    const payload = {
      ...this.settings,
      bank_name: document.getElementById('setting-bank-name').value.trim(),
      account_name: document.getElementById('setting-account-name').value.trim(),
      account_number: document.getElementById('setting-account-no').value.trim(),
      ifsc_code: document.getElementById('setting-ifsc').value.trim(),
      upi_id: document.getElementById('setting-upi').value.trim()
    };

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        this.settings = data.data;
        this.showToast('Company settings & banking details updated!');
      } else {
        throw new Error(data.message || 'API error');
      }
    } catch (err) {
      // Fallback save to localStorage
      this.settings = payload;
      try {
        localStorage.setItem('eas_settings', JSON.stringify(payload));
        this.showToast('Settings saved successfully (Local storage)');
      } catch (e) {
        this.showToast('Error saving settings', 'error');
      }
    }
  },

  handleLogoUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64Data = event.target.result;
      try {
        const res = await fetch('/api/upload-logo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image_data: base64Data })
        });
        const data = await res.json();
        if (data.success) {
          this.settings.logo_url = data.logo_url;
          this.applySettingsToUI();
          this.showToast('Company logo updated successfully!');
          return;
        }
      } catch (err) {
        // Fallback: store base64 directly in localStorage
      }
      this.settings.logo_url = base64Data;
      try {
        localStorage.setItem('eas_settings', JSON.stringify(this.settings));
      } catch (e) {}
      this.applySettingsToUI();
      this.showToast('Custom logo applied successfully!');
    };
    reader.readAsDataURL(file);
  },

  handleQrUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64Data = event.target.result;
      try {
        const res = await fetch('/api/upload-qr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image_data: base64Data })
        });
        const data = await res.json();
        if (data.success) {
          this.settings.qr_url = data.qr_url;
          this.applySettingsToUI();
          this.showToast('Payment QR code updated successfully!');
          return;
        }
      } catch (err) {
        // Fallback: store base64 directly in localStorage
      }
      this.settings.qr_url = base64Data;
      try {
        localStorage.setItem('eas_settings', JSON.stringify(this.settings));
      } catch (e) {}
      this.applySettingsToUI();
      this.showToast('Payment QR code applied successfully!');
    };
    reader.readAsDataURL(file);
  },

  handleSignatureUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64Data = event.target.result;
      try {
        const res = await fetch('/api/upload-signature', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image_data: base64Data })
        });
        const data = await res.json();
        if (data.success) {
          this.settings.signature_url = data.signature_url;
          this.applySettingsToUI();
          this.showToast('Authorised signature saved permanently!');
          return;
        }
      } catch (err) {
        // Fallback: store base64 directly in localStorage
      }
      this.settings.signature_url = base64Data;
      try {
        localStorage.setItem('eas_settings', JSON.stringify(this.settings));
      } catch (e) {}
      this.applySettingsToUI();
      this.showToast('Authorised signature saved permanently!');
    };
    reader.readAsDataURL(file);
  },

  // --- INVOICE NUMBER GENERATION (Starts from 1000) ---
  async fetchNextInvoiceNumber() {
    const invNumInput = document.getElementById('inv-number');
    if (!invNumInput || document.getElementById('editing-invoice-id').value) return;

    const STARTING_BILL_NUMBER = 1000;
    const year = new Date().getFullYear();
    const prefix = `EAS-${year}-`;

    try {
      const res = await fetch('/api/next-invoice-number');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.invoice_number) {
          invNumInput.value = data.invoice_number;
          return;
        }
      }
    } catch (err) {}

    // Fallback based on cached / localStorage invoices (starts at 1000)
    let list = Array.isArray(this.cachedInvoices) && this.cachedInvoices.length > 0
      ? this.cachedInvoices
      : [];
    if (list.length === 0) {
      try {
        list = JSON.parse(localStorage.getItem('eas_invoices')) || [];
      } catch (e) {}
    }

    const pattern = new RegExp(`^EAS-${year}-(\\d+)$`);
    let maxSeq = STARTING_BILL_NUMBER - 1;
    list.forEach(inv => {
      if (!inv || !inv.invoice_number) return;
      const match = String(inv.invoice_number).trim().match(pattern);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    });

    const nextSeq = Math.max(STARTING_BILL_NUMBER, maxSeq + 1);
    invNumInput.value = `${prefix}${String(nextSeq).padStart(4, '0')}`;
  },

  // --- MANUAL ITEM ENTRY & DYNAMIC ROWS ---
  resetItemsTable() {
    const tbody = document.getElementById('items-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    this.addItemRow(); // 1 clean blank row ready for input
  },

  addItemRow(data = {}) {
    const tbody = document.getElementById('items-tbody');
    if (!tbody) return;

    const rowCount = tbody.querySelectorAll('tr').length;
    const serial = rowCount + 1;

    const tr = document.createElement('tr');
    tr.className = 'item-row';
    tr.innerHTML = `
      <td class="sl-number" data-label="Sl No">
        <span class="desktop-sl">${serial}</span>
        <span class="mobile-item-badge">Item #${serial}</span>
      </td>
      <td class="cell-desc" data-label="Item Description">
        <label class="mobile-field-label">Item Name / Description <span class="required">*</span></label>
        <input type="text" class="table-input item-desc-input" 
               placeholder="Enter item name or service description" 
               value="${data.item_name ? this.escapeHtml(data.item_name) : ''}" 
               required>
      </td>
      <td class="cell-qty" data-label="Quantity">
        <label class="mobile-field-label">Quantity <span class="required">*</span></label>
        <input type="number" class="table-input text-right item-qty-input" 
               placeholder="0" step="any" min="0" 
               value="${data.quantity !== undefined ? data.quantity : ''}" 
               oninput="app.calculateRowAmount(this)" required>
      </td>
      <td class="cell-price" data-label="Price Per Unit">
        <label class="mobile-field-label">Price Per Unit (₹) <span class="required">*</span></label>
        <input type="number" class="table-input text-right item-price-input" 
               placeholder="0.00" step="0.01" min="0" 
               value="${data.price_per_unit !== undefined ? data.price_per_unit : ''}" 
               oninput="app.calculateRowAmount(this)" required>
      </td>
      <td class="cell-amount" data-label="Amount">
        <label class="mobile-field-label">Row Total:</label>
        <span class="item-row-amount">₹ 0.00</span>
      </td>
      <td class="cell-action" style="text-align: center;" data-label="Action">
        <button type="button" class="btn-remove-row" title="Remove item" onclick="app.removeItemRow(this)">✕</button>
      </td>
    `;

    tbody.appendChild(tr);

    if (data.quantity && data.price_per_unit) {
      this.calculateRowAmount(tr.querySelector('.item-qty-input'));
    } else {
      this.recalculateAll();
    }
  },

  removeItemRow(button) {
    const tbody = document.getElementById('items-tbody');
    const rows = tbody.querySelectorAll('tr');
    
    if (rows.length <= 1) {
      const row = rows[0];
      row.querySelector('.item-desc-input').value = '';
      row.querySelector('.item-qty-input').value = '';
      row.querySelector('.item-price-input').value = '';
      row.querySelector('.item-row-amount').textContent = '₹ 0.00';
      this.recalculateAll();
      this.showToast('Cleared row. At least one item is required.', 'error');
      return;
    }

    const row = button.closest('tr');
    row.remove();
    this.updateSerialNumbers();
    this.recalculateAll();
  },

  updateSerialNumbers() {
    const tbody = document.getElementById('items-tbody');
    const rows = tbody.querySelectorAll('tr');
    rows.forEach((r, idx) => {
      const serial = idx + 1;
      const desktopSl = r.querySelector('.desktop-sl');
      const mobileBadge = r.querySelector('.mobile-item-badge');
      if (desktopSl) desktopSl.textContent = serial;
      if (mobileBadge) mobileBadge.textContent = `Item #${serial}`;
      if (!desktopSl && !mobileBadge) {
        const slCell = r.querySelector('.sl-number');
        if (slCell) slCell.textContent = serial;
      }
    });
  },

  // Calculate individual row amount = Quantity * Price Per Unit
  calculateRowAmount(inputElement) {
    const tr = inputElement.closest('tr');
    const qty = parseFloat(tr.querySelector('.item-qty-input').value) || 0;
    const price = parseFloat(tr.querySelector('.item-price-input').value) || 0;
    const amount = Math.round(qty * price * 100) / 100;

    tr.querySelector('.item-row-amount').textContent = this.formatINR(amount);
    this.recalculateAll();
  },

  // Payment Status Normalization & Synchronization Helpers
  normalizeStatus(status) {
    const s = String(status || 'UNPAID').trim().toUpperCase();
    if (s === 'PAID') return 'PAID';
    if (s === 'PARTIAL' || s === 'PARTIALLY PAID') return 'PARTIALLY PAID';
    return 'UNPAID';
  },

  getStatusSelectClass(status) {
    const norm = this.normalizeStatus(status);
    if (norm === 'PAID') return 'status-paid';
    if (norm === 'PARTIALLY PAID') return 'status-partial';
    return 'status-unpaid';
  },

  applyStatusSelectTheme(selectEl, status) {
    if (!selectEl) return;
    selectEl.classList.remove('status-paid', 'status-unpaid', 'status-partial');
    selectEl.classList.add(this.getStatusSelectClass(status));
  },

  computeFormGrandTotal() {
    const tbody = document.getElementById('items-tbody');
    const rows = tbody ? tbody.querySelectorAll('tr') : [];
    let subtotal = 0;

    rows.forEach(tr => {
      const qty = parseFloat(tr.querySelector('.item-qty-input').value) || 0;
      const price = parseFloat(tr.querySelector('.item-price-input').value) || 0;
      const amount = Math.round(qty * price * 100) / 100;
      subtotal += amount;
    });

    subtotal = Math.round(subtotal * 100) / 100;
    const discountInput = document.getElementById('calc-discount');
    let discount = parseFloat(discountInput ? discountInput.value : 0) || 0;
    if (discount < 0) {
      discount = 0;
      if (discountInput) discountInput.value = '0.00';
    }
    const grandTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
    return { subtotal, discount, grandTotal };
  },

  // Triggered when user selects PAID / UNPAID / PARTIALLY PAID in Create/Edit Invoice form
  handleFormStatusChange() {
    const statusSelect = document.getElementById('calc-payment-status');
    const receivedInput = document.getElementById('calc-amount-received');
    if (!statusSelect || !receivedInput) return;

    const selectedStatus = this.normalizeStatus(statusSelect.value);
    const { grandTotal } = this.computeFormGrandTotal();

    if (selectedStatus === 'PAID') {
      receivedInput.value = grandTotal.toFixed(2);
    } else if (selectedStatus === 'UNPAID') {
      receivedInput.value = '0.00';
    } else if (selectedStatus === 'PARTIALLY PAID') {
      // Allow manual entry of partial payment; clear if currently 0 or full total so user can type easily
      const curr = parseFloat(receivedInput.value) || 0;
      if (curr <= 0 || (grandTotal > 0 && curr >= grandTotal)) {
        receivedInput.value = '';
      }
      receivedInput.focus();
      receivedInput.select();
    }

    this.applyStatusSelectTheme(statusSelect, selectedStatus);
    this.recalculateAll({ preservePartialSelection: selectedStatus === 'PARTIALLY PAID' });
  },

  // Triggered when user manually edits Amount Received in Create/Edit Invoice form
  handleFormReceivedInput() {
    const statusSelect = document.getElementById('calc-payment-status');
    const receivedInput = document.getElementById('calc-amount-received');
    if (!receivedInput) return;

    const { grandTotal } = this.computeFormGrandTotal();
    let raw = parseFloat(receivedInput.value);

    if (receivedInput.value === '' || isNaN(raw)) {
      raw = 0;
    }

    if (raw < 0) {
      raw = 0;
      receivedInput.value = '0.00';
      this.showToast('Amount received cannot be negative.', 'error');
    } else if (raw > grandTotal) {
      raw = grandTotal;
      receivedInput.value = grandTotal.toFixed(2);
      this.showToast('Amount received cannot exceed Total Invoice Amount.', 'error');
    }

    let derivedStatus = 'UNPAID';
    if (grandTotal > 0 && raw >= grandTotal) {
      derivedStatus = 'PAID';
    } else if (raw > 0) {
      derivedStatus = 'PARTIALLY PAID';
    }

    if (statusSelect) {
      statusSelect.value = derivedStatus;
      this.applyStatusSelectTheme(statusSelect, derivedStatus);
    }

    this.recalculateAll({ fromReceivedInput: true });
  },

  // Recalculate Subtotal, Total Invoice Amount, Amount Received, Balance Due, Status, and Amount in Words
  recalculateAll(options = {}) {
    const { subtotal, grandTotal } = this.computeFormGrandTotal();

    const statusSelect = document.getElementById('calc-payment-status');
    const receivedInput = document.getElementById('calc-amount-received');
    const currentStatus = statusSelect ? this.normalizeStatus(statusSelect.value) : 'UNPAID';

    if (receivedInput) {
      receivedInput.max = grandTotal.toFixed(2);
    }

    let received = Math.max(0, parseFloat(receivedInput ? receivedInput.value : 0) || 0);

    if (!options.fromReceivedInput && !options.preservePartialSelection) {
      if (currentStatus === 'PAID') {
        received = grandTotal;
        if (receivedInput) receivedInput.value = grandTotal.toFixed(2);
      } else if (currentStatus === 'UNPAID') {
        received = 0;
        if (receivedInput && receivedInput.value !== '' && parseFloat(receivedInput.value) !== 0) {
          receivedInput.value = '0.00';
        }
      } else {
        // PARTIALLY PAID: clamp received to grandTotal if items changed
        if (received > grandTotal) {
          received = grandTotal;
          if (receivedInput) receivedInput.value = grandTotal.toFixed(2);
        }
        if (grandTotal > 0 && received >= grandTotal && statusSelect) {
          statusSelect.value = 'PAID';
          this.applyStatusSelectTheme(statusSelect, 'PAID');
        }
      }
    } else {
      received = Math.min(grandTotal, Math.max(0, Math.round(received * 100) / 100));
    }

    const balanceDue = Math.max(0, Math.round((grandTotal - received) * 100) / 100);

    // Update UI elements
    document.getElementById('calc-subtotal').textContent = this.formatINR(subtotal);
    document.getElementById('calc-grand-total').textContent = this.formatINR(grandTotal);
    document.getElementById('calc-balance-due').textContent = this.formatINR(balanceDue);

    // Convert Grand Total to Indian Words
    const wordsContainer = document.getElementById('live-amount-words');
    if (wordsContainer && typeof amountInIndianWords === 'function') {
      wordsContainer.textContent = amountInIndianWords(grandTotal);
    }
  },

  // --- SAVE / GENERATE INVOICE ---
  async handleSaveInvoice(e) {
    e.preventDefault();

    const editingId = document.getElementById('editing-invoice-id').value;
    const invoiceNumber = document.getElementById('inv-number').value.trim();
    const invoiceDate = document.getElementById('inv-date').value;
    const dueDate = document.getElementById('inv-due-date').value;
    const customerName = document.getElementById('cust-name').value.trim();
    const customerPhone = document.getElementById('cust-phone').value.trim();
    const customerEmail = document.getElementById('cust-email').value.trim();
    const customerAddress = document.getElementById('cust-address').value.trim();
    const notes = document.getElementById('inv-notes').value.trim();
    const discount = parseFloat(document.getElementById('calc-discount').value) || 0;
    const amountReceived = parseFloat(document.getElementById('calc-amount-received').value) || 0;

    // Collect Dynamic Items
    const items = [];
    const tbody = document.getElementById('items-tbody');
    const rows = tbody.querySelectorAll('tr');

    let validationError = null;

    rows.forEach((tr, idx) => {
      const name = tr.querySelector('.item-desc-input').value.trim();
      const qty = parseFloat(tr.querySelector('.item-qty-input').value);
      const price = parseFloat(tr.querySelector('.item-price-input').value);

      if (!name) {
        validationError = `Item row #${idx + 1} is missing a description.`;
        return;
      }
      if (isNaN(qty) || qty <= 0) {
        validationError = `Item row #${idx + 1} has an invalid quantity.`;
        return;
      }
      if (isNaN(price) || price < 0) {
        validationError = `Item row #${idx + 1} has an invalid price.`;
        return;
      }

      items.push({
        serial_number: idx + 1,
        item_name: name,
        quantity: qty,
        price_per_unit: price,
        amount: Math.round(qty * price * 100) / 100
      });
    });

    if (validationError) {
      this.showToast(validationError, 'error');
      return;
    }

    if (items.length === 0) {
      this.showToast('Please add at least one item before generating invoice.', 'error');
      return;
    }

    const subtotal = Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;
    const safeDiscount = Math.max(0, Math.round(discount * 100) / 100);
    const grandTotal = Math.max(0, Math.round((subtotal - safeDiscount) * 100) / 100);

    const statusSelect = document.getElementById('calc-payment-status');
    const selectedStatus = statusSelect ? this.normalizeStatus(statusSelect.value) : 'UNPAID';

    let finalReceived = Math.max(0, Math.round(amountReceived * 100) / 100);
    if (selectedStatus === 'PAID') {
      finalReceived = grandTotal;
    } else if (selectedStatus === 'UNPAID') {
      finalReceived = 0;
    } else {
      finalReceived = Math.min(grandTotal, Math.max(0, finalReceived));
    }

    const balanceDue = Math.max(0, Math.round((grandTotal - finalReceived) * 100) / 100);
    let status = 'UNPAID';
    if (grandTotal > 0 && finalReceived >= grandTotal) {
      status = 'PAID';
    } else if (finalReceived > 0) {
      status = 'PARTIALLY PAID';
    } else if (grandTotal === 0 && selectedStatus === 'PAID') {
      status = 'PAID';
    }

    const payload = {
      invoice_number: invoiceNumber,
      invoice_date: invoiceDate,
      due_date: dueDate,
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      customer_address: customerAddress,
      notes: notes,
      items: items,
      subtotal: subtotal,
      discount: safeDiscount,
      grand_total: grandTotal,
      amount_received: finalReceived,
      balance_due: balanceDue,
      status: status
    };

    const isEdit = !!editingId;
    const endpoint = isEdit ? `/api/invoices/${editingId}` : '/api/invoices';
    const method = isEdit ? 'PUT' : 'POST';

    try {
      const btn = document.getElementById('btn-save-invoice');
      btn.disabled = true;
      btn.innerHTML = '<span>⏳</span> Processing...';

      const res = await fetch(endpoint, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await res.json();
      btn.disabled = false;
      btn.innerHTML = '<span>💾</span> Save &amp; Generate Invoice';

      if (result.success && result.data) {
        this.showToast(result.message || 'Invoice generated successfully!');
        this.resetForm();
        this.loadDashboardStats();
        this.loadInvoices();
        this.viewInvoice(result.data.id);
        return;
      } else {
        throw new Error(result.message || 'Server error');
      }
    } catch (err) {
      // LocalStorage Fallback
      let storedList = [];
      try {
        storedList = JSON.parse(localStorage.getItem('eas_invoices')) || [];
      } catch (e) {}

      let savedRecord;
      if (isEdit) {
        const idx = storedList.findIndex(i => String(i.id) === String(editingId));
        if (idx !== -1) {
          savedRecord = { ...storedList[idx], ...payload, id: editingId, updated_at: new Date().toISOString() };
          storedList[idx] = savedRecord;
        } else {
          savedRecord = { ...payload, id: editingId };
          storedList.push(savedRecord);
        }
      } else {
        const newId = Date.now();
        savedRecord = { ...payload, id: newId, created_at: new Date().toISOString() };
        storedList.unshift(savedRecord);
      }

      try {
        localStorage.setItem('eas_invoices', JSON.stringify(storedList));
      } catch (e) {}

      const btn = document.getElementById('btn-save-invoice');
      btn.disabled = false;
      btn.innerHTML = '<span>💾</span> Save &amp; Generate Invoice';

      this.showToast(`Invoice ${savedRecord.invoice_number} saved successfully!`);
      this.cachedInvoices = storedList;
      this.resetForm();
      this.renderRecentTable(storedList.slice(0, 5));
      this.renderInvoicesTable(storedList);
      this.updateDashboardMetricsFromCache();
      this.viewInvoice(savedRecord.id);
    }
  },

  resetForm() {
    document.getElementById('editing-invoice-id').value = '';
    document.getElementById('form-heading-title').textContent = 'Generate Invoice';
    document.getElementById('invoice-form').reset();
    document.getElementById('calc-discount').value = '0.00';
    document.getElementById('calc-amount-received').value = '0.00';
    const statusSelect = document.getElementById('calc-payment-status');
    if (statusSelect) {
      statusSelect.value = 'UNPAID';
      this.applyStatusSelectTheme(statusSelect, 'UNPAID');
    }
    this.setInitialDate();
    this.fetchNextInvoiceNumber();
    this.resetItemsTable();
  },

  showCreateInvoice() {
    this.resetForm();
    this.switchTab('create-view');
  },

  // --- DASHBOARD & INVOICE HISTORY ---
  async loadDashboardStats() {
    try {
      const res = await fetch('/api/stats');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          const t = data.data.totals;
          document.getElementById('metric-total-invoices').textContent = t.total_invoices;
          document.getElementById('metric-total-revenue').textContent = this.formatINR(t.total_revenue);
          document.getElementById('metric-total-received').textContent = this.formatINR(t.total_received);
          document.getElementById('metric-total-balance').textContent = this.formatINR(t.total_balance_due);

          this.renderRecentTable(data.data.recent_invoices);
          return;
        }
      }
    } catch (err) {}

    // Fallback using cached invoices
    this.updateDashboardMetricsFromCache();
    this.renderRecentTable(this.cachedInvoices.slice(0, 5));
  },

  updateDashboardMetricsFromCache() {
    const list = this.cachedInvoices || [];
    let totalRevenue = 0;
    let totalReceived = 0;
    let totalBalance = 0;

    list.forEach(inv => {
      totalRevenue += parseFloat(inv.grand_total) || 0;
      totalReceived += parseFloat(inv.amount_received) || 0;
      totalBalance += parseFloat(inv.balance_due) || 0;
    });

    document.getElementById('metric-total-invoices').textContent = list.length;
    document.getElementById('metric-total-revenue').textContent = this.formatINR(totalRevenue);
    document.getElementById('metric-total-received').textContent = this.formatINR(totalReceived);
    document.getElementById('metric-total-balance').textContent = this.formatINR(totalBalance);
  },

  renderInlineStatusSelect(inv) {
    const norm = this.normalizeStatus(inv.status);
    const cls = this.getStatusSelectClass(norm);
    return `
      <select class="status-select-sm ${cls}"
              data-invoice-id="${inv.id}"
              data-current-status="${norm}"
              aria-label="Payment Status for ${this.escapeHtml(inv.invoice_number)}"
              onchange="app.handleInlineStatusChange('${inv.id}', this)">
        <option value="UNPAID" ${norm === 'UNPAID' ? 'selected' : ''}>UNPAID</option>
        <option value="PAID" ${norm === 'PAID' ? 'selected' : ''}>PAID</option>
        <option value="PARTIALLY PAID" ${norm === 'PARTIALLY PAID' ? 'selected' : ''}>PARTIALLY PAID</option>
      </select>
    `;
  },

  renderRecentTable(invoices) {
    const tbody = document.getElementById('dashboard-recent-tbody');
    if (!tbody) return;

    if (!invoices || invoices.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: #64748b; padding: 24px;">No invoices created yet. Click "Create New Invoice" to start!</td></tr>`;
      return;
    }

    tbody.innerHTML = invoices.map(inv => `
      <tr>
        <td><strong>${inv.invoice_number}</strong></td>
        <td>${this.formatDate(inv.invoice_date)}</td>
        <td>${this.escapeHtml(inv.customer_name)}</td>
        <td>${this.escapeHtml(inv.customer_phone || '-')}</td>
        <td style="text-align: right; font-weight: 700;">${this.formatINR(inv.grand_total)}</td>
        <td style="text-align: right; color: var(--success); font-weight: 600;">${this.formatINR(inv.amount_received)}</td>
        <td style="text-align: right; font-weight: 700; color: ${inv.balance_due > 0 ? 'var(--danger)' : 'var(--success)'};">${this.formatINR(inv.balance_due)}</td>
        <td>${this.renderInlineStatusSelect(inv)}</td>
        <td style="text-align: center;">
          <div class="btn-group" style="justify-content: center;">
            <button class="btn btn-secondary btn-sm" onclick="app.openPaymentModal('${inv.id}')" title="Update Payment">💳</button>
            <button class="btn btn-secondary btn-sm" onclick="app.viewInvoice('${inv.id}')" title="View Invoice">👁️</button>
            <button class="btn btn-share btn-sm" onclick="app.shareInvoiceById('${inv.id}')" title="Share PDF Bill">📤</button>
            <button class="btn btn-primary btn-sm" onclick="app.viewAndPrintInvoice('${inv.id}')" title="Print / PDF">🖨️</button>
          </div>
        </td>
      </tr>
    `).join('');
  },

  async loadInvoices() {
    try {
      const res = await fetch('/api/invoices');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          this.cachedInvoices = data.data;
          this.renderInvoicesTable(this.cachedInvoices);
          this.loadDashboardStats();
          return;
        }
      }
    } catch (err) {}

    // Fallback: localStorage
    try {
      const stored = localStorage.getItem('eas_invoices');
      if (stored) {
        this.cachedInvoices = JSON.parse(stored);
      }
    } catch (e) {}

    this.renderInvoicesTable(this.cachedInvoices);
    this.updateDashboardMetricsFromCache();
  },

  filterInvoices() {
    const query = document.getElementById('search-invoices-input').value.toLowerCase().trim();
    if (!query) {
      this.renderInvoicesTable(this.cachedInvoices);
      return;
    }

    const filtered = this.cachedInvoices.filter(inv => {
      return (inv.invoice_number && inv.invoice_number.toLowerCase().includes(query)) ||
             (inv.customer_name && inv.customer_name.toLowerCase().includes(query)) ||
             (inv.customer_phone && inv.customer_phone.toLowerCase().includes(query)) ||
             (inv.status && inv.status.toLowerCase().includes(query));
    });

    this.renderInvoicesTable(filtered);
  },

  renderInvoicesTable(invoices) {
    const tbody = document.getElementById('invoices-list-tbody');
    if (!tbody) return;

    if (!invoices || invoices.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align: center; color: #64748b; padding: 24px;">No matching invoices found.</td></tr>`;
      return;
    }

    tbody.innerHTML = invoices.map(inv => `
      <tr>
        <td><strong>${inv.invoice_number}</strong></td>
        <td>${this.formatDate(inv.invoice_date)}</td>
        <td>${this.escapeHtml(inv.customer_name)}</td>
        <td>${this.escapeHtml(inv.customer_phone || '-')}</td>
        <td style="text-align: right; font-weight: 700;">${this.formatINR(inv.grand_total)}</td>
        <td style="text-align: right; color: var(--success); font-weight: 600;">${this.formatINR(inv.amount_received)}</td>
        <td style="text-align: right; font-weight: 700; color: ${inv.balance_due > 0 ? 'var(--danger)' : 'var(--success)'};">${this.formatINR(inv.balance_due)}</td>
        <td>${this.renderInlineStatusSelect(inv)}</td>
        <td style="text-align: center;">
          <div class="btn-group" style="justify-content: center;">
            <button class="btn btn-secondary btn-sm" onclick="app.openPaymentModal('${inv.id}')" title="Update Payment & Amount Received">💳</button>
            <button class="btn btn-secondary btn-sm" onclick="app.viewInvoice('${inv.id}')" title="View Invoice">👁️</button>
            <button class="btn btn-share btn-sm" onclick="app.shareInvoiceById('${inv.id}')" title="Share PDF Bill">📤</button>
            <button class="btn btn-secondary btn-sm" onclick="app.editInvoice('${inv.id}')" title="Edit Invoice">✏️</button>
            <button class="btn btn-primary btn-sm" onclick="app.viewAndPrintInvoice('${inv.id}')" title="Print / PDF">🖨️</button>
            <button class="btn btn-danger btn-sm" onclick="app.confirmDeleteInvoice('${inv.id}', '${inv.invoice_number}')" title="Delete">🗑️</button>
          </div>
        </td>
      </tr>
    `).join('');
  },

  getStatusBadge(status) {
    const norm = this.normalizeStatus(status);
    if (norm === 'PAID') return '<span class="badge badge-paid">PAID</span>';
    if (norm === 'PARTIALLY PAID') return '<span class="badge badge-partial">PARTIALLY PAID</span>';
    return '<span class="badge badge-unpaid">UNPAID</span>';
  },

  // --- INLINE & MODAL PAYMENT STATUS MANAGEMENT ---
  async handleInlineStatusChange(id, selectEl) {
    const newStatus = this.normalizeStatus(selectEl.value);
    const prevStatus = selectEl.getAttribute('data-current-status') || 'UNPAID';
    const inv = (this.cachedInvoices || []).find(i => String(i.id) === String(id));

    if (!inv) {
      await this.loadInvoices();
      return;
    }

    if (newStatus === 'PARTIALLY PAID') {
      // Revert dropdown until user saves partial payment amount in modal
      selectEl.value = prevStatus;
      this.applyStatusSelectTheme(selectEl, prevStatus);
      this.openPaymentModal(id, 'PARTIALLY PAID');
      return;
    }

    const total = parseFloat(inv.grand_total) || 0;
    const targetReceived = newStatus === 'PAID' ? total : 0;
    this.applyStatusSelectTheme(selectEl, newStatus);
    await this.persistInvoicePayment(id, newStatus, targetReceived);
  },

  async openPaymentModal(id, presetStatus = null) {
    let inv = (this.cachedInvoices || []).find(i => String(i.id) === String(id));
    if (!inv) {
      try {
        const res = await fetch(`/api/invoices/${id}`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.data) inv = data.data;
        }
      } catch (e) {}
    }
    if (!inv) {
      this.showToast('Could not load invoice payment details.', 'error');
      return;
    }

    const total = parseFloat(inv.grand_total) || 0;
    const currentReceived = Math.min(total, Math.max(0, parseFloat(inv.amount_received) || 0));
    const status = presetStatus ? this.normalizeStatus(presetStatus) : this.normalizeStatus(inv.status);

    document.getElementById('payment-modal-invoice-id').value = inv.id;
    document.getElementById('payment-modal-grand-total').value = total.toFixed(2);
    document.getElementById('pm-invoice-no').textContent = inv.invoice_number;
    document.getElementById('pm-customer-name').textContent = inv.customer_name;
    document.getElementById('pm-display-total').textContent = this.formatINR(total);

    const statusSelect = document.getElementById('pm-status-select');
    const amountInput = document.getElementById('pm-amount-received');
    amountInput.max = total.toFixed(2);

    statusSelect.value = status;
    this.applyStatusSelectTheme(statusSelect, status);

    if (status === 'PAID') {
      amountInput.value = total.toFixed(2);
    } else if (status === 'UNPAID') {
      amountInput.value = '0.00';
    } else if (presetStatus === 'PARTIALLY PAID' && (currentReceived <= 0 || currentReceived >= total)) {
      amountInput.value = '';
    } else {
      amountInput.value = currentReceived.toFixed(2);
    }

    this.refreshPaymentModalTotals();
    document.getElementById('payment-modal').classList.add('open');

    if (status === 'PARTIALLY PAID') {
      setTimeout(() => {
        amountInput.focus();
        amountInput.select();
      }, 60);
    }
  },

  openPaymentModalFromPreview() {
    if (this.currentInvoice && this.currentInvoice.id !== undefined) {
      this.openPaymentModal(this.currentInvoice.id);
    }
  },

  handlePaymentModalStatusChange() {
    const total = parseFloat(document.getElementById('payment-modal-grand-total').value) || 0;
    const statusSelect = document.getElementById('pm-status-select');
    const amountInput = document.getElementById('pm-amount-received');
    const status = this.normalizeStatus(statusSelect.value);

    this.applyStatusSelectTheme(statusSelect, status);

    if (status === 'PAID') {
      amountInput.value = total.toFixed(2);
    } else if (status === 'UNPAID') {
      amountInput.value = '0.00';
    } else {
      const curr = parseFloat(amountInput.value) || 0;
      if (curr <= 0 || (total > 0 && curr >= total)) {
        amountInput.value = '';
      }
      amountInput.focus();
      amountInput.select();
    }

    this.refreshPaymentModalTotals();
  },

  handlePaymentModalAmountInput() {
    const total = parseFloat(document.getElementById('payment-modal-grand-total').value) || 0;
    const statusSelect = document.getElementById('pm-status-select');
    const amountInput = document.getElementById('pm-amount-received');

    let raw = parseFloat(amountInput.value);
    if (amountInput.value === '' || isNaN(raw)) raw = 0;

    if (raw < 0) {
      raw = 0;
      amountInput.value = '0.00';
      this.showToast('Amount received cannot be negative.', 'error');
    } else if (raw > total) {
      raw = total;
      amountInput.value = total.toFixed(2);
      this.showToast('Amount received cannot exceed Total Invoice Amount.', 'error');
    }

    let derived = 'UNPAID';
    if (total > 0 && raw >= total) {
      derived = 'PAID';
    } else if (raw > 0) {
      derived = 'PARTIALLY PAID';
    }

    statusSelect.value = derived;
    this.applyStatusSelectTheme(statusSelect, derived);
    this.refreshPaymentModalTotals();
  },

  refreshPaymentModalTotals() {
    const total = parseFloat(document.getElementById('payment-modal-grand-total').value) || 0;
    const raw = parseFloat(document.getElementById('pm-amount-received').value);
    const received = isNaN(raw) ? 0 : Math.min(total, Math.max(0, Math.round(raw * 100) / 100));
    const balance = Math.max(0, Math.round((total - received) * 100) / 100);

    document.getElementById('pm-display-received').textContent = this.formatINR(received);
    const balEl = document.getElementById('pm-display-balance');
    balEl.textContent = this.formatINR(balance);
    balEl.style.color = balance > 0 ? 'var(--danger)' : 'var(--success)';
  },

  async savePaymentModal() {
    const id = document.getElementById('payment-modal-invoice-id').value;
    const total = parseFloat(document.getElementById('payment-modal-grand-total').value) || 0;
    const selectedStatus = this.normalizeStatus(document.getElementById('pm-status-select').value);
    const rawVal = document.getElementById('pm-amount-received').value;
    let received = parseFloat(rawVal);

    if (selectedStatus === 'PAID') {
      received = total;
    } else if (selectedStatus === 'UNPAID') {
      received = 0;
    } else {
      if (isNaN(received) || received < 0) received = 0;
      if (received > total) received = total;
    }

    received = Math.round(received * 100) / 100;
    let finalStatus = 'UNPAID';
    if (total > 0 && received >= total) {
      finalStatus = 'PAID';
    } else if (received > 0) {
      finalStatus = 'PARTIALLY PAID';
    }

    const ok = await this.persistInvoicePayment(id, finalStatus, received);
    if (ok) {
      this.closePaymentModal();
    }
  },

  closePaymentModal() {
    const modal = document.getElementById('payment-modal');
    if (modal) modal.classList.remove('open');
  },

  async persistInvoicePayment(id, status, amountReceived) {
    let updatedInvoice = null;

    try {
      const res = await fetch(`/api/invoices/${id}/payment`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: status,
          amount_received: amountReceived
        })
      });
      if (res.ok) {
        const result = await res.json();
        if (result.success && result.data) {
          updatedInvoice = result.data;
        }
      }
    } catch (err) {
      // Fall through to localStorage persistence (for static / Vercel deployment)
    }

    if (!updatedInvoice) {
      let storedList = [];
      try {
        storedList = JSON.parse(localStorage.getItem('eas_invoices')) || [];
      } catch (e) {}

      // If cachedInvoices has records not yet in localStorage, merge safely
      if (storedList.length === 0 && (this.cachedInvoices || []).length > 0) {
        storedList = [...this.cachedInvoices];
      }

      const idx = storedList.findIndex(i => String(i.id) === String(id));
      if (idx === -1) {
        this.showToast('Invoice record not found for payment update.', 'error');
        return false;
      }

      const inv = storedList[idx];
      const total = Math.max(0, Math.round((parseFloat(inv.grand_total) || 0) * 100) / 100);
      const safeReceived = Math.min(total, Math.max(0, Math.round((parseFloat(amountReceived) || 0) * 100) / 100));
      const balanceDue = Math.max(0, Math.round((total - safeReceived) * 100) / 100);

      let syncedStatus = 'UNPAID';
      if (total > 0 && safeReceived >= total) {
        syncedStatus = 'PAID';
      } else if (safeReceived > 0) {
        syncedStatus = 'PARTIALLY PAID';
      }

      updatedInvoice = {
        ...inv,
        amount_received: safeReceived,
        balance_due: balanceDue,
        status: syncedStatus,
        updated_at: new Date().toISOString()
      };
      storedList[idx] = updatedInvoice;

      try {
        localStorage.setItem('eas_invoices', JSON.stringify(storedList));
      } catch (e) {}

      this.cachedInvoices = storedList;
      this.filterInvoices();
      this.renderRecentTable(storedList.slice(0, 5));
      this.updateDashboardMetricsFromCache();
    } else {
      // Sync local cache and refresh live UI from database
      const cIdx = (this.cachedInvoices || []).findIndex(i => String(i.id) === String(id));
      if (cIdx !== -1) {
        this.cachedInvoices[cIdx] = { ...this.cachedInvoices[cIdx], ...updatedInvoice };
      }
      await this.loadInvoices();
      this.filterInvoices();
    }

    // If preview modal is currently open for this invoice, live-update it immediately
    const previewOpen = document.getElementById('invoice-modal')?.classList.contains('open');
    if (previewOpen && this.currentInvoice && String(this.currentInvoice.id) === String(id)) {
      await this.viewInvoice(id);
    }

    this.showToast(
      `Invoice ${updatedInvoice.invoice_number} updated to ${updatedInvoice.status} (Received: ${this.formatINR(updatedInvoice.amount_received)}, Balance: ${this.formatINR(updatedInvoice.balance_due)})`
    );
    return true;
  },

  formatDate(dateStr) {
    if (!dateStr) return '-';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return dateStr;
    } catch (e) {
      return dateStr;
    }
  },

  escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  },

  // --- EDIT INVOICE ---
  async editInvoice(id) {
    let inv = null;
    try {
      const res = await fetch(`/api/invoices/${id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) inv = data.data;
      }
    } catch (err) {}

    if (!inv) {
      inv = (this.cachedInvoices || []).find(i => String(i.id) === String(id));
    }

    if (!inv) {
      this.showToast('Could not load invoice data for editing', 'error');
      return;
    }

    document.getElementById('editing-invoice-id').value = inv.id;
    document.getElementById('form-heading-title').textContent = `Edit Invoice ${inv.invoice_number}`;
    document.getElementById('inv-number').value = inv.invoice_number;
    document.getElementById('inv-date').value = inv.invoice_date;
    document.getElementById('inv-due-date').value = inv.due_date || '';
    document.getElementById('cust-name').value = inv.customer_name;
    document.getElementById('cust-phone').value = inv.customer_phone || '';
    document.getElementById('cust-email').value = inv.customer_email || '';
    document.getElementById('cust-address').value = inv.customer_address || '';
    document.getElementById('inv-notes').value = inv.notes || '';
    document.getElementById('calc-discount').value = Number(inv.discount || 0).toFixed(2);
    document.getElementById('calc-amount-received').value = Number(inv.amount_received || 0).toFixed(2);

    const statusSelect = document.getElementById('calc-payment-status');
    const normStatus = this.normalizeStatus(inv.status);
    if (statusSelect) {
      statusSelect.value = normStatus;
      this.applyStatusSelectTheme(statusSelect, normStatus);
    }

    const tbody = document.getElementById('items-tbody');
    tbody.innerHTML = '';
    if (inv.items && inv.items.length > 0) {
      inv.items.forEach(item => this.addItemRow(item));
    } else {
      this.addItemRow();
    }

    this.recalculateAll({ fromReceivedInput: true });
    this.switchTab('create-view');
    this.showToast(`Loaded invoice ${inv.invoice_number} for editing`);
  },

  // --- DELETE INVOICE ---
  async confirmDeleteInvoice(id, invNo) {
    if (!confirm(`Are you sure you want to permanently delete invoice ${invNo}?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/invoices/${id}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          this.showToast(`Invoice ${invNo} deleted successfully`);
          this.loadDashboardStats();
          this.loadInvoices();
          return;
        }
      }
    } catch (err) {}

    // Fallback: delete from localStorage
    try {
      let storedList = JSON.parse(localStorage.getItem('eas_invoices')) || [];
      storedList = storedList.filter(i => String(i.id) !== String(id));
      localStorage.setItem('eas_invoices', JSON.stringify(storedList));
      this.cachedInvoices = storedList;
      this.renderInvoicesTable(storedList);
      this.renderRecentTable(storedList.slice(0, 5));
      this.updateDashboardMetricsFromCache();
      this.showToast(`Invoice ${invNo} deleted successfully`);
    } catch (e) {
      this.showToast('Error deleting invoice', 'error');
    }
  },

  // --- INVOICE PREVIEW & HIGH-FIDELITY PRINT / PDF ---
  async viewInvoice(id) {
    let inv = null;
    try {
      const res = await fetch(`/api/invoices/${id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) inv = data.data;
      }
    } catch (err) {}

    if (!inv) {
      inv = (this.cachedInvoices || []).find(i => String(i.id) === String(id));
    }

    if (!inv) {
      this.showToast('Failed to load invoice preview', 'error');
      return;
    }

    this.currentInvoice = inv;

    document.getElementById('modal-invoice-title').textContent = `Invoice Preview - ${inv.invoice_number}`;
    
    // Company Details
    const s = this.settings;
    document.getElementById('inv-preview-company-name').textContent = s.company_name || 'Elite Appliance Service';
    document.getElementById('inv-preview-company-address').textContent = s.address || `#31, 6th Cross, 8th Main,\nK.N. Extension,\nBangalore - 560022.`;
    document.getElementById('inv-preview-company-phone').textContent = s.phone || '9986492155';
    document.getElementById('inv-preview-company-email').textContent = s.email || 'eliteapplianceservice06@gmail.com';
    document.getElementById('inv-preview-logo').src = s.logo_url || '/assets/logo.png';

    // Customer Details
    document.getElementById('inv-preview-cust-name').textContent = inv.customer_name;
    let custDetails = `Phone: ${inv.customer_phone || '-'}`;
    if (inv.customer_email) custDetails += `\nEmail: ${inv.customer_email}`;
    if (inv.customer_address) custDetails += `\nAddress: ${inv.customer_address}`;
    document.getElementById('inv-preview-cust-details').textContent = custDetails;

    // Meta Items
    document.getElementById('inv-preview-no').textContent = inv.invoice_number;
    document.getElementById('inv-preview-date').textContent = this.formatDate(inv.invoice_date);

    const dueContainer = document.getElementById('inv-preview-due-container');
    if (inv.due_date) {
      dueContainer.style.display = 'flex';
      document.getElementById('inv-preview-due').textContent = this.formatDate(inv.due_date);
    } else {
      dueContainer.style.display = 'none';
    }

    document.getElementById('inv-preview-status-badge').innerHTML = this.getStatusBadge(inv.status);

    // Render Items Table
    const itemsTbody = document.getElementById('inv-preview-items-tbody');
    itemsTbody.innerHTML = (inv.items || []).map((item, index) => `
      <tr>
        <td class="center">${index + 1}</td>
        <td><strong>${this.escapeHtml(item.item_name)}</strong></td>
        <td class="right">${item.quantity}</td>
        <td class="right">${this.formatINR(item.price_per_unit)}</td>
        <td class="right"><strong>${this.formatINR(item.amount)}</strong></td>
      </tr>
    `).join('');

    // Totals
    document.getElementById('inv-preview-subtotal').textContent = this.formatINR(inv.subtotal);

    const discountRow = document.getElementById('inv-preview-discount-row');
    if (inv.discount > 0) {
      discountRow.style.display = 'flex';
      document.getElementById('inv-preview-discount').textContent = `- ${this.formatINR(inv.discount)}`;
    } else {
      discountRow.style.display = 'none';
    }

    document.getElementById('inv-preview-grand-total').textContent = this.formatINR(inv.grand_total);
    document.getElementById('inv-preview-received').textContent = this.formatINR(inv.amount_received);
    document.getElementById('inv-preview-balance').textContent = this.formatINR(inv.balance_due);

    // Amount in Words
    if (typeof amountInIndianWords === 'function') {
      document.getElementById('inv-preview-words').textContent = amountInIndianWords(inv.grand_total);
    }

    // Notes
    const notesContainer = document.getElementById('inv-preview-notes-container');
    if (inv.notes) {
      notesContainer.style.display = 'block';
      document.getElementById('inv-preview-notes').textContent = inv.notes;
    } else {
      notesContainer.style.display = 'none';
    }

    // UPI Payment QR & Details
    const upiElem = document.getElementById('inv-preview-upi');
    if (upiElem) {
      upiElem.textContent = s.upi_id || 'vv1366315@oksbi';
    }

    const qrImg = document.getElementById('inv-preview-qr-img');
    if (qrImg) {
      qrImg.src = s.qr_url || '/assets/payment_qr.jpg';
    }

    // Permanent Authorised Signature
    const sigImg = document.getElementById('inv-preview-signature-img');
    if (sigImg) {
      sigImg.src = s.signature_url || '/assets/signature.png';
    }

    // Balance row color highlight
    const balEl = document.getElementById('inv-preview-balance');
    if (balEl && balEl.parentElement) {
      const isPaidOff = (parseFloat(inv.balance_due) || 0) <= 0;
      balEl.parentElement.style.backgroundColor = isPaidOff ? '#f0fdf4' : '';
      balEl.style.color = isPaidOff ? '#047857' : '';
    }

    document.getElementById('invoice-modal').classList.add('open');
  },

  async viewAndPrintInvoice(id) {
    await this.viewInvoice(id);
    setTimeout(() => {
      this.printCurrentInvoice();
    }, 400);
  },

  printCurrentInvoice() {
    window.print();
  },

  triggerPdfDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1500);
  },

  async downloadCurrentInvoicePdf() {
    if (!this.currentInvoice) {
      this.showToast('No invoice loaded to download.', 'error');
      return;
    }
    if (!window.InvoicePdfGenerator) {
      this.printCurrentInvoice();
      return;
    }
    try {
      const { blob, filename } = await window.InvoicePdfGenerator.generateInvoicePdf(
        this.currentInvoice,
        this.settings
      );
      this.triggerPdfDownload(blob, filename);
      this.showToast(`Downloaded ${filename}`);
    } catch (err) {
      console.error('PDF generation error:', err);
      this.showToast('Could not generate PDF file. Opening print dialog instead.', 'error');
      this.printCurrentInvoice();
    }
  },

  async shareInvoiceById(id) {
    let inv = null;
    try {
      const res = await fetch(`/api/invoices/${id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) inv = data.data;
      }
    } catch (e) {}

    if (!inv) {
      inv = (this.cachedInvoices || []).find(i => String(i.id) === String(id));
    }
    if (!inv) {
      this.showToast('Could not load invoice for sharing.', 'error');
      return;
    }
    await this.shareCurrentInvoicePdf(inv);
  },

  async shareCurrentInvoicePdf(invoiceOverride = null) {
    const inv = invoiceOverride || this.currentInvoice;
    if (!inv) {
      this.showToast('No invoice loaded to share.', 'error');
      return;
    }

    if (!window.InvoicePdfGenerator) {
      this.showToast('PDF generator not ready.', 'error');
      return;
    }

    const shareBtns = [
      document.getElementById('btn-share-bill-top'),
      document.getElementById('btn-share-bill-bottom')
    ].filter(Boolean);

    shareBtns.forEach(b => { b.disabled = true; });

    try {
      const { blob, file, filename } = await window.InvoicePdfGenerator.generateInvoicePdf(
        inv,
        this.settings
      );

      const shareData = {
        files: [file],
        title: `Invoice ${inv.invoice_number} - Elite Appliance Service`,
        text: `Invoice ${inv.invoice_number} for ${inv.customer_name} | Total: ${this.formatINR(inv.grand_total)} | Balance Due: ${this.formatINR(inv.balance_due)} (${this.normalizeStatus(inv.status)})`
      };

      const canNativeFileShare =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] });

      if (canNativeFileShare) {
        await navigator.share(shareData);
        this.showToast(`Invoice ${inv.invoice_number} shared successfully!`);
      } else {
        // Clean download fallback when browser does not support native file sharing (e.g., desktop browsers)
        this.triggerPdfDownload(blob, filename);
        this.showToast(`Direct sharing not supported on this browser — downloaded ${filename} for manual sharing!`);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        // User cancelled the native share sheet — not an error
        return;
      }
      console.error('Share Bill error:', err);
      // Graceful fallback to direct PDF download
      try {
        const { blob, filename } = await window.InvoicePdfGenerator.generateInvoicePdf(
          inv,
          this.settings
        );
        this.triggerPdfDownload(blob, filename);
        this.showToast(`Native share unavailable — downloaded ${filename} instead!`);
      } catch (fallbackErr) {
        this.showToast('Unable to generate invoice PDF.', 'error');
      }
    } finally {
      shareBtns.forEach(b => { b.disabled = false; });
    }
  },

  closeModal() {
    document.getElementById('invoice-modal').classList.remove('open');
  },

  async showPhoneAccessModal() {
    let phoneUrl = 'http://10.157.253.220:3000';
    try {
      const res = await fetch('/api/network-info');
      if (res.ok) {
        const data = await res.json();
        if (data.preferred_phone_url) {
          phoneUrl = data.preferred_phone_url;
        }
      }
    } catch (e) {}

    const linkElem = document.getElementById('phone-url-link');
    if (linkElem) {
      linkElem.href = phoneUrl;
      linkElem.textContent = phoneUrl;
    }

    const qrTarget = document.getElementById('phone-qr-target');
    if (qrTarget && typeof QRCode === 'function') {
      QRCode(qrTarget, {
        text: phoneUrl,
        width: 175,
        height: 175
      });
    }

    const modal = document.getElementById('phone-access-modal');
    if (modal) modal.classList.add('open');
  },

  closePhoneAccessModal() {
    const modal = document.getElementById('phone-access-modal');
    if (modal) modal.classList.remove('open');
  }
};

window.addEventListener('DOMContentLoaded', () => {
  app.init();
});
