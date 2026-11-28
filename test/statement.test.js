import { test } from 'vitest';
import assert from 'node:assert/strict';

import { parseStatementLines, scanStatementAmounts } from '../public/js/importers/statement.js';
import { rowsToTransactions } from '../public/js/importers/table.js';

const methods = [{ id: 1, label: 'BPI Debit' }];

const ascending = `
PHILIPPINE LIBERTY STEEL PIPES INC.
Account Number : 081-01-000486-1
Period Coverage : 06/01/2022 - 06/30/2022
TRANSACTION DATE CHECK NO. DESCRIPTION DEBIT CREDIT BALANCE
06/01/2022 002172760193 Cash Deposit 5,000.00 15,000.00
06/02/2022 000000102216 Check Issued Debit 1,200.00 13,800.00
06/03/2022 26219-926219 Salary
2,500.00 16,300.00
06/04/2022 21T5D63N1033 Service Charge 25.00 16,275.00
06/05/2022 21T5D63N1033 Instapay Sending to Juan 1,000.00 15,275.00
06/01/2022 BEGINNING BALANCE 10,000.00
ENDING BALANCE 15,275.00
`;

const descending = `
BPI BizLink
STATEMENT OF ACCOUNT
Date Transactio n Code Transaction Description Debit Credit Branch Running Balance
12/29/2020 6454 CK# 6000024110 2,000.00 0310 5,000,000.00
12/28/2020 3345 FROM:DAISY C OARGA 3,000.00 0310 5,002,000.00
12/27/2020 6454 CK# 6000024098 1,000.00 0310 4,999,000.00
12/26/2020 002172760193 Cash Deposit 500.00 0310 5,000,000.00
`;

test('statement amounts ignore dates and reference numbers', () => {
	const amounts = scanStatementAmounts('Ref 000000102216 06/01/2022 PHP 1,234.56CR');
	assert.equal(amounts.length, 1);
	assert.equal(amounts[0].cents, 123_456);
	assert.equal(amounts[0].credit, true);
});

test('ascending statement reads credits, debits, splits, and totals', () => {
	const statement = parseStatementLines(ascending);
	assert.equal(statement.rows.length, 5);
	assert.equal(statement.balanceConfirmed, true);
	assert.equal(statement.order, 'asc');
	assert.equal(statement.openingCents, 1_000_000);
	assert.equal(statement.closingCents, 1_527_500);
	assert.equal(statement.mismatches, 0);
	assert.deepEqual(statement.warnings, []);
	assert.equal(statement.usable, true);

	const [deposit, check, salary, charge, sending] = statement.rows;
	assert.equal(deposit.direction, 'credit');
	assert.equal(deposit.amountCents, 500_000);
	assert.equal(check.direction, 'debit');
	assert.equal(check.amountCents, 120_000);
	// The salary row was split over two lines and rejoined by amount.
	assert.equal(salary.direction, 'credit');
	assert.equal(salary.amountCents, 250_000);
	assert.equal(charge.direction, 'debit');
	assert.equal(charge.amountCents, 2_500);
	assert.equal(sending.direction, 'debit');
	assert.equal(sending.amountCents, 100_000);
	assert.equal(statement.table[0].join(','), 'Date,Description,Debit,Credit');
	assert.equal(statement.table[1][3], '5000.00');
	assert.equal(statement.table[2][2], '1200.00');
});

test('statement table maps to expenses, income, and transfers', () => {
	const statement = parseStatementLines(ascending);
	const result = rowsToTransactions(statement.table, { methods, defaultMethodId: 1 });
	assert.equal(result.stats.expenseCount, 2);
	assert.equal(result.stats.incomeCount, 2);
	assert.equal(result.stats.transferCount, 1);
	assert.equal(result.stats.expenseCents, 122_500);
	assert.equal(result.stats.incomeCents, 750_000);
	assert.equal(result.stats.transfersMissingAccount, 1);
	assert.equal(result.rows[0].type, 'income');
	assert.equal(result.rows[4].type, 'transfer');
	assert.equal(result.rows[0].merchant.includes('Cash Deposit'), true);
});

test('newest-first statements compare each row with the older balance', () => {
	const statement = parseStatementLines(descending);
	assert.equal(statement.order, 'desc');
	assert.equal(statement.balanceConfirmed, true);
	assert.equal(statement.usable, true);
	assert.equal(statement.mismatches, 0);
	assert.deepEqual(
		statement.rows.map((row) => [row.direction, row.amountCents]),
		[
			['debit', 200_000],
			['credit', 300_000],
			['debit', 100_000],
			['credit', 50_000],
		]
	);
	// The oldest row has no neighbour; its description ("Cash Deposit") decides.
	assert.equal(statement.rows[3].description.includes('Cash Deposit'), true);
});

test('wallets without a confirmed balance use CR/DR and description verbs', () => {
	const statement = parseStatementLines(`
Date and Time Description Reference No Debit Credit Balance
Jan 15, 2025 10:30 AM Sent to Juan Dela Cruz 1234567890123 250.00 1,750.00
Jan 16, 2025 09:05 AM Received from Maria Santos 1234567890124 500.00 2,250.00
`);
	assert.equal(statement.balanceConfirmed, false);
	assert.equal(statement.usable, true);
	assert.deepEqual(
		statement.rows.map((row) => [row.direction, row.amountCents]),
		[
			['debit', 25_000],
			['credit', 50_000],
		]
	);
});

test('a misread amount is flagged and does not silently corrupt the closing balance', () => {
	const statement = parseStatementLines(`
Date Description Debit Credit Balance
06/01/2022 Cash Deposit 5,000.00 15,000.00
06/02/2022 Check Issued 1,200.00 13,800.00
06/03/2022 Salary 2,900.00 16,300.00
06/04/2022 Service Charge 25.00 16,275.00
06/05/2022 Instapay Sent 1,000.00 15,275.00
BEGINNING BALANCE 10,000.00
ENDING BALANCE 15,275.00
`);
	assert.equal(statement.mismatches, 1);
	assert.equal(statement.rows[2].amountCents, 290_000);
	assert.equal(statement.rows[2].direction, 'credit');
	assert.equal(statement.warnings.length, 2);
	assert.match(statement.warnings[0], /running balance/);
	assert.match(statement.warnings[1], /statement closes at 15275\.00/);
});

test('a report without a balance header is not treated as a statement', () => {
	const statement = parseStatementLines(`
Date Description Amount
2026-11-01 Jollibee 125.50
2026-11-02 Uniqlo 899.00
`);
	assert.equal(statement.usable, false);
});

test('OCR cell-per-line output regroups into rows and ignores totals', () => {
	const statement = parseStatementLines(`
PHILIPPINE LIBERTY STEEL PIPES INC.
Statement of Account
Member
PHILIPPINE LIBERTY STEEL PIPES INC.
Branch
RAON QUIAPO
Account Number
081-01-000486-1
Period Coverage
06/01/2022 - 06/30/2022
Currency
PHP
TRANSACTION DATE
CHECK NO.
DESCRIPTION
DEBIT
CREDIT
BALANCE
06/01/2022
Beginning Balance
109,398.45
06/01/2022
002172760193
Cash Deposit
210,000.00
319,398.45
06/01/2022
000000102216
Check Issued Debit
206,640.00
112,758.45
06/06/2022
002163720120
Cash Deposit
280,000.00
392,758.45
06/06/2022
000000102246
Check Issued Debit
120,000.00
272,758.45
002163720063
06/09/2022
Cash Deposit
330,000.00
602,758.45
06/13/2022
26219-926219
Instapay Receiving from other bank
50,000.00
652,758.45
21T5D63N1033
06/21/2022
Instapay Sending to Other Bank
14,767.74
637,990.71
06/21/2022
21T5D63N1033
Instapay Sending Service Charge
8.00
637,982.71
002172760250
06/22/2022
Cash Deposit
98,000.00
739,982.11
06/30/2022
Ending Balance
735,982.71
Total
341,415.74 968,000.00
Member: Philippine Deposit Insurance Corporation. This statement is generated electronically and does not require a signature.
Page 1 of 1
`);
	assert.equal(statement.rows.length, 9);
	assert.equal(statement.openingCents, 10_939_845);
	assert.equal(statement.closingCents, 73_598_271);
	assert.equal(statement.rows[0].description.includes('Cash Deposit'), true);
	assert.equal(statement.rows[0].direction, 'credit');
	assert.equal(statement.rows[0].amountCents, 21_000_000);
	assert.equal(statement.rows[8].direction, 'credit');
	assert.equal(statement.rows[8].amountCents, 9_800_000);
	// The total footer must not be appended to the last transaction.
	assert.equal(/total/i.test(statement.rows[8].description), false);
	assert.equal(statement.rows[0].description, 'Cash Deposit');
	assert.equal(statement.rows[5].description, 'Instapay Receiving from other bank');
	assert.equal(statement.mismatches, 1);
	assert.equal(statement.warnings.some((warning) => /running balance/.test(warning)), true);
	assert.equal(statement.warnings.some((warning) => /dated line/.test(warning)), false);

	const result = rowsToTransactions(statement.table, {
		methods: [{ id: 1, label: 'BPI Debit' }],
		defaultMethodId: 1,
	});
	assert.equal(result.stats.expenseCount, 3);
	assert.equal(result.stats.incomeCount, 4);
	assert.equal(result.stats.transferCount, 2);
	assert.equal(result.rows[7].type, 'expense');
	assert.equal(result.rows[7].merchant, 'Instapay Sending Service Charge');
	assert.equal(result.rows.filter((row) => row.missingTransferMethod).length, 0);
});

