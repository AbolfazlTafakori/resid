import { parsePageRial } from '../../checkout/src/lib/format';
import { expect, it } from 'vitest';
import { parsePageToman } from '../src/lib/payment-page-amount';

it.each(['۱٬۰۰۰', '١٠٠٠', '1,000', '1۰0۰'])('reads %s in toman', (value) => {
  expect(parsePageToman(value)).toBe(1000);
  expect(parsePageRial(value)).toBe(1000);
});

it.each(['', '۰', '-100', '1.2', '1,00', '12x', '900719925474100'])('rejects %s', (value) => {
  expect(parsePageToman(value)).toBeNull();
});

it.each(['-100', '1.2', '۱٫۵', '12x', '1,00', '0'])(
  'rejects invalid checkout amount %s',
  (value) => {
    expect(parsePageRial(value)).toBeNull();
  },
);
