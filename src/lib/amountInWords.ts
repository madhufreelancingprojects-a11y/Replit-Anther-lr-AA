const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function convertBelowThousand(n: number): string {
  let result = '';
  const hundred = Math.floor(n / 100);
  const remainder = n % 100;
  if (hundred > 0) {
    result += `${ONES[hundred]} Hundred`;
    if (remainder > 0) result += ' ';
  }
  if (remainder >= 20) {
    result += TENS[Math.floor(remainder / 10)];
    if (remainder % 10 > 0) result += ` ${ONES[remainder % 10]}`;
  } else if (remainder > 0) {
    result += ONES[remainder];
  }
  return result.trim();
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];

  const crore = Math.floor(num / 10000000);
  let rest = num % 10000000;
  if (crore > 0) {
    parts.push(`${integerToIndianWords(crore)} Crore`);
  }

  const lakh = Math.floor(rest / 100000);
  rest %= 100000;
  if (lakh > 0) {
    parts.push(`${convertBelowThousand(lakh)} Lakh`);
  }

  const thousand = Math.floor(rest / 1000);
  rest %= 1000;
  if (thousand > 0) {
    parts.push(`${convertBelowThousand(thousand)} Thousand`);
  }

  if (rest > 0) {
    parts.push(convertBelowThousand(rest));
  }

  return parts.join(' ').trim();
}

export function amountInWordsINR(value: number): string {
  if (!Number.isFinite(value) || value < 0) return 'Rupees Zero Only';
  const rounded = Math.round(value * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  let words = `Rupees ${integerToIndianWords(rupees)}`;
  if (paise > 0) {
    words += ` and ${convertBelowThousand(paise)} Paise`;
  }
  return `${words} Only`;
}
