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

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(num: number): string {
  if (num < 20) return ONES[num];
  const t = Math.floor(num / 10);
  const o = num % 10;
  return o > 0 ? `${TENS[t]}-${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(num: number): string {
  const h = Math.floor(num / 100);
  const rem = num % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

function integerToIndianWords(n: number): string {
  if (n <= 0) return 'Zero';
  let rem = Math.floor(n);
  const parts: string[] = [];

  const crores = Math.floor(rem / 10000000);
  if (crores > 0) {
    parts.push(`${integerToIndianWords(crores)} Crore`);
    rem %= 10000000;
  }

  const lakhs = Math.floor(rem / 100000);
  if (lakhs > 0) {
    parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
    rem %= 100000;
  }

  const thousands = Math.floor(rem / 1000);
  if (thousands > 0) {
    parts.push(`${twoDigitsToWords(thousands)} Thousand`);
    rem %= 1000;
  }

  if (rem > 0) {
    parts.push(threeDigitsToWords(rem));
  }

  return parts.join(' ').trim();
}

export function numberToIndianCurrencyWords(amount: unknown): string {
  const raw = Number(amount || 0);
  if (!Number.isFinite(raw)) return 'Rupees Zero Only';
  const isNegative = raw < 0;
  const totalPaise = Math.round(Math.abs(raw) * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  const prefix = isNegative ? 'Minus Rupees ' : 'Rupees ';
  const rupeeWords = integerToIndianWords(rupees);
  if (paise > 0) {
    return `${prefix}${rupeeWords} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${prefix}${rupeeWords} Only`;
}
