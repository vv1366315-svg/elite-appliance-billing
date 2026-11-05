// num2words.js - Converts amounts into Indian Currency Words (Rupees & Paise)
// Follows Indian numbering format (Crore, Lakh, Thousand, Hundred)

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.amountInIndianWords = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertBelowThousand(n) {
    let str = '';
    if (n >= 100) {
      str += units[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + (n % 10 > 0 ? '-' + units[n % 10] : '');
    } else if (n > 0) {
      str += units[n];
    }
    return str.trim();
  }

  function numberToWords(num) {
    if (num === 0) return 'Zero';

    const crore = Math.floor(num / 10000000);
    num %= 10000000;

    const lakh = Math.floor(num / 100000);
    num %= 100000;

    const thousand = Math.floor(num / 1000);
    num %= 1000;

    const remainder = num;

    let result = '';

    if (crore > 0) {
      result += numberToWords(crore) + ' Crore ';
    }
    if (lakh > 0) {
      result += convertBelowThousand(lakh) + ' Lakh ';
    }
    if (thousand > 0) {
      result += convertBelowThousand(thousand) + ' Thousand ';
    }
    if (remainder > 0) {
      result += convertBelowThousand(remainder);
    }

    return result.trim();
  }

  return function amountInIndianWords(amount) {
    const val = parseFloat(amount);
    if (isNaN(val) || val <= 0) return 'Rupees Zero Only';

    const fixed = val.toFixed(2);
    const parts = fixed.split('.');
    const rupees = parseInt(parts[0], 10);
    const paise = parseInt(parts[1], 10);

    let output = 'Rupees ';
    if (rupees > 0) {
      output += numberToWords(rupees);
    } else {
      output += 'Zero';
    }

    if (paise > 0) {
      output += ' and ' + convertBelowThousand(paise) + ' Paise';
    }

    output += ' Only';
    return output.replace(/\s+/g, ' ');
  };
});
