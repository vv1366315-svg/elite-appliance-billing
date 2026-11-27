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
    qr_url: '/assets/payment_qr.jpg'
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

  // --- INVOICE NUMBER GENERATION ---
  async fetchNextInvoiceNumber() {
    const invNumInput = document.getElementById('inv-number');
    if (!invNumInput || document.getElementById('editing-invoice-id').value) return;

    const year = new Date().getFullYear();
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

    // Fallback based on cached invoices
    const count = (this.cachedInvoices || []).length + 1;
    invNumInput.value = `EAS-${year}-${String(count).padStart(4, '0')}`;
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

  // Recalculate Subtotal, Grand Total, Balance Due, and Amount in Words
  recalculateAll() {
    const tbody = document.getElementById('items-tbody');
    const rows = tbody.querySelectorAll('tr');
    let subtotal = 0;

    rows.forEach(tr => {
      const qty = parseFloat(tr.querySelector('.item-qty-input').value) || 0;
      const price = parseFloat(tr.querySelector('.item-price-input').value) || 0;
      const amount = Math.round(qty * price * 100) / 100;
      subtotal += amount;
    });

    subtotal = Math.round(subtotal * 100) / 100;

    const discountInput = document.getElementById('calc-discount');
    const discount = Math.max(0, parseFloat(discountInput.value) || 0);

    const grandTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

    const receivedInput = document.getElementById('calc-amount-received');
    const received = Math.max(0, parseFloat(receivedInput.value) || 0);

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

    const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
    const grandTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
    const balanceDue = Math.max(0, Math.round((grandTotal - amountReceived) * 100) / 100);
    let status = 'Unpaid';
    if (balanceDue <= 0 && grandTotal > 0) {
      status = 'Paid';
    } else if (amountReceived > 0) {
      status = 'Partial';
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
      discount: discount,
      grand_total: grandTotal,
      amount_received: amountReceived,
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
      this.resetForm();
      this.cachedInvoices = storedList;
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
        <td style="text-align: right; color: var(--success);">${this.formatINR(inv.amount_received)}</td>
        <td style="text-align: right; font-weight: 700; color: ${inv.balance_due > 0 ? 'var(--danger)' : 'var(--text-dark)'};">${this.formatINR(inv.balance_due)}</td>
        <td>${this.getStatusBadge(inv.status)}</td>
        <td style="text-align: center;">
          <div class="btn-group" style="justify-content: center;">
            <button class="btn btn-secondary btn-sm" onclick="app.viewInvoice('${inv.id}')">👁️ View</button>
            <button class="btn btn-primary btn-sm" onclick="app.viewAndPrintInvoice('${inv.id}')">🖨️ PDF</button>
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
        <td style="text-align: right; color: var(--success);">${this.formatINR(inv.amount_received)}</td>
        <td style="text-align: right; font-weight: 700; color: ${inv.balance_due > 0 ? 'var(--danger)' : 'var(--text-dark)'};">${this.formatINR(inv.balance_due)}</td>
        <td>${this.getStatusBadge(inv.status)}</td>
        <td style="text-align: center;">
          <div class="btn-group" style="justify-content: center;">
            <button class="btn btn-secondary btn-sm" onclick="app.viewInvoice('${inv.id}')" title="View Invoice">👁️</button>
            <button class="btn btn-secondary btn-sm" onclick="app.editInvoice('${inv.id}')" title="Edit Invoice">✏️</button>
            <button class="btn btn-primary btn-sm" onclick="app.viewAndPrintInvoice('${inv.id}')" title="Print / PDF">🖨️</button>
            <button class="btn btn-danger btn-sm" onclick="app.confirmDeleteInvoice('${inv.id}', '${inv.invoice_number}')" title="Delete">🗑️</button>
          </div>
        </td>
      </tr>
    `).join('');
  },

  getStatusBadge(status) {
    if (status === 'Paid') return '<span class="badge badge-paid">Paid</span>';
    if (status === 'Partial') return '<span class="badge badge-partial">Partial</span>';
    return '<span class="badge badge-unpaid">Unpaid</span>';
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

    const tbody = document.getElementById('items-tbody');
    tbody.innerHTML = '';
    if (inv.items && inv.items.length > 0) {
      inv.items.forEach(item => this.addItemRow(item));
    } else {
      this.addItemRow();
    }

    this.recalculateAll();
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
