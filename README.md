# Elite Appliance Service - Billing & Invoicing Application

A professional, full-stack billing and invoicing application engineered specifically for **Elite Appliance Service**, following regular Non-GST invoice requirements, dynamic manual item entry, real-time Indian Rupee calculations, and high-fidelity PDF invoice printing.

---

## 🏢 Company Profile & Details

The entire application (backend SQLite database, REST API, UI forms, dashboard, history, and generated invoices) is configured with these exact company details:

* **Company Name:** Elite Appliance Service
* **Address:**
  ```text
  #31, 6th Cross, 8th Main,
  K.N. Extension,
  Bangalore - 560022.
  ```
* **Phone:** `9986492155`
* **Email:** `eliteapplianceservice06@gmail.com`
* **GSTIN:** Not Applicable *(Completely removed)*
* **Logo:** Official Elite Appliance Service blue circular wave logo (`public/assets/logo.png`).
* **Bank & UPI Details:**
  * **Bank:** State Bank of India (OKSBI)
  * **Account Name / Beneficiary:** Vaishnavi V
  * **Account Number:** `40928172910`
  * **IFSC Code:** `SBIN0001234`
  * **UPI ID:** `vv1366315@oksbi`
  * **Payment QR Code:** Official Google Pay UPI QR Code (`public/assets/payment_qr.jpg`) with instant scanning via Google Pay, PhonePe, Paytm, and any UPI app.

---

## ⚙️ Key Architectural Features & Corrections Implemented

### 1. Manual Dynamic Item Entry (No Predefined Catalogues)
* **Zero Predefined Items / Prices:** All fixed catalogs, pre-populated dropdowns, or automatic sample pricing have been completely removed.
* **Dynamic Item Table:**
  * **Serial Number:** Automatically sequenced (1, 2, 3...)
  * **Item Name / Description:** Free-text manual input (`<input type="text">`)
  * **Quantity:** Manual numeric input (`<input type="number">`)
  * **Price Per Unit:** Manual currency input in ₹ (`<input type="number">`)
  * **Amount:** Automatically calculated row amount (`Quantity × Price Per Unit`)
  * **Remove Button (`✕`):** Dedicated row deletion button with automatic serial renumbering.
* **Unlimited Rows:** "+ Add Item" and "+ Add Another Item Row" buttons allow adding unlimited rows on demand.
* **Clean Initial State:** Starts with 1 empty, unpopulated row ready for typing.

### 2. Automatic Calculations & Indian Currency Formatting
* **Row Calculation:** $\text{Amount} = \text{Quantity} \times \text{Price Per Unit}$
* **Subtotal:** Automatically sums all row amounts.
* **Discount (Optional):** Manual discount input in ₹.
* **Grand Total:** $\text{Grand Total} = \text{Subtotal} - \text{Discount}$
* **Amount Received:** Manual input in ₹.
* **Balance Due:** $\text{Balance Due} = \text{Grand Total} - \text{Amount Received}$
* **Status Badges:** Dynamically assigned based on balance:
  * `Paid` (Balance Due = 0)
  * `Partial` (Amount Received > 0 and Balance Due > 0)
  * `Unpaid` (Amount Received = 0)
* **Indian Rupee Formatting:** Strict two decimal place formatting with standard Indian numbering commas (e.g., `₹ 1,23,456.78`).
* **Amount in Words:** Automatically converts Grand Total to formal Indian currency words (Lakhs, Crores, Thousands, Rupees, and Paise).

### 3. Strict Non-GST Compliance
* **Completely Removed:**
  * GSTIN
  * GST percentage rates
  * CGST
  * SGST
  * IGST
  * Tax calculations
* **Clean Non-GST Database:** SQLite database models contain zero tax or GST columns.
* **Clean Invoices:** Generates regular, non-GST professional invoices only.

### 4. Authorised Signatory Section
* Includes a **blank authorised signatory area** in the invoice:
  * Displays *"For Elite Appliance Service"*
  * Generous blank signing space for physical rubber stamp / manual pen signature
  * *"Authorised Signatory"* title line
  * **No handwritten, synthetic, or auto-generated signature images.**

### 5. Invoice Design & PDF Generation
Matches the uploaded reference template:
* **Top Left:** Company name, address, phone, email, and non-GST badge.
* **Top Right:** Company logo and bold blue **INVOICE** heading (`#1e40af`).
* **Customer Information Box:** Customer name, phone, address, invoice number, and date.
* **Blue Table Header:** High-contrast royal blue header with columns for Sl No, Description, Qty, Rate (₹), and Amount (₹).
* **Summary Panel:** Subtotal, Discount, Grand Total (highlighted), Amount Received, and Balance Due.
* **Amount in Words:** Rendered in formal italicized format.
* **Payment Section:** Instant UPI payment QR code with UPI ID (`vv1366315@oksbi`) and supported app badges (Google Pay, PhonePe, Paytm, BHIM). Note: Account Number, IFSC code, and beneficiary details have been cleanly removed from the final bill per instructions.
* **Blank Signatory Area:** Positioned at the bottom right.
* **High-Fidelity PDF / Print:** Includes a dedicated `@media print` stylesheet formatted for standard **A4 portrait**. Clicking **"Print / Save as PDF"** opens the print dialog with zero web UI clutter.

---

## 🗄️ Database Models (SQLite)

Located at `db.js`, utilizing Node.js's native `DatabaseSync` engine (`elite_billing.db`):

* **`company_settings`**:
  * `id` (INTEGER PRIMARY KEY)
  * `company_name` (TEXT)
  * `address` (TEXT)
  * `phone` (TEXT)
  * `email` (TEXT)
  * `bank_name`, `account_name`, `account_number`, `ifsc_code`, `upi_id`, `logo_url`
* **`invoices`**:
  * `id` (INTEGER PRIMARY KEY AUTOINCREMENT)
  * `invoice_number` (TEXT UNIQUE)
  * `invoice_date` (TEXT)
  * `due_date` (TEXT)
  * `customer_name` (TEXT)
  * `customer_phone` (TEXT)
  * `customer_address` (TEXT)
  * `customer_email` (TEXT)
  * `notes` (TEXT)
  * `subtotal` (REAL)
  * `discount` (REAL)
  * `grand_total` (REAL)
  * `amount_received` (REAL)
  * `balance_due` (REAL)
  * `status` (TEXT: 'Paid' | 'Partial' | 'Unpaid')
* **`invoice_items`**:
  * `id` (INTEGER PRIMARY KEY AUTOINCREMENT)
  * `invoice_id` (INTEGER REFERENCES invoices(id) ON DELETE CASCADE)
  * `serial_number` (INTEGER)
  * `item_name` (TEXT)
  * `quantity` (REAL)
  * `price_per_unit` (REAL)
  * `amount` (REAL)

---

## 🚀 How to Run the Application

### Option A: Run via Node.js Server (Recommended for SQLite persistence)
1. Open PowerShell / Command Prompt in this folder:
   ```powershell
   cd "C:\Users\Vaishnavi\.gemini\antigravity\scratch\elite-appliance-billing"
   ```
2. Start the server:
   ```powershell
   npm start
   ```
   *(or `node server.js`)*
3. Open your browser and navigate to:
   ```
   http://localhost:3000
   ```

### Option B: Run Standalone in Browser (Offline Mode)
The application includes a dual-engine fallback:
* You can directly double-click or open `public/index.html` in Chrome, Edge, or Firefox.
* In offline mode, the app automatically persists invoices and settings to browser `localStorage`, calculates all values in real time, generates the UPI QR code, and prints pixel-perfect A4 PDF invoices.

### Run Automated Tests
To run the automated verification test suite:
```powershell
npm test
```
*(or `node test/api.test.js`)*
All 8 test suites will execute, verifying database schemas, math calculations, non-GST compliance, number-to-words conversion, and invoice persistence.
