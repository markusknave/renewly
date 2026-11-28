import { test } from 'vitest';
import assert from 'node:assert/strict';

import {
	cardsView,
	expensesView,
	goalsView,
	homeView,
	importView,
	insightsView,
	moreView,
} from '../public/js/views.js';
import { buildInsights } from '../public/js/insights.js';
import { goalSnapshots, monthRange, summarizePeriod } from '../public/js/finance.js';
import { cardThemeFor, instrumentFor } from '../public/js/lib/cardThemes.js';
import { providersFor } from '../public/js/lib/providers.js';
import { detectCategory } from '../public/js/lib/categories.js';

const today = '2026-11-12';
const settings = { currency: 'PHP', timezone: 'Asia/Manila', reminderDays: [7, 3, 1] };
const methods = [
	{
		id: 1,
		label: 'MariBank',
		kind: 'card',
		last4: '4821',
		network: 'mastercard',
		openingBalanceCents: 5_000_000,
		openingDate: '2026-11-01',
		interestRateBps: 325,
		interestFrequency: 'daily',
	},
];
const transactions = [
	{ id: 1, type: 'expense', date: '2026-11-12', amountCents: 48_550, category: 'food', paymentMethodId: 1, merchant: 'Jollibee' },
	{ id: 2, type: 'expense', date: '2026-11-10', amountCents: 89_900, category: 'shopping', paymentMethodId: 1, merchant: 'Uniqlo' },
	{ id: 3, type: 'goal_deposit', date: '2026-11-11', amountCents: 1_000_000, goalId: 1, paymentMethodId: 1, merchant: 'To Japan trip' },
];
const goals = [{ id: 1, name: 'Japan trip', targetCents: 5_000_000, deadline: '2027-06-30', color: 'teal' }];
const snapshots = methods.map((method) => ({
	method,
	balanceCents: 4_000_000,
	pendingCents: 1_000,
	totalCents: 4_001_000,
	interestEarnedCents: 1_000,
}));
const month = summarizePeriod(transactions, monthRange(today));
const goalRows = goalSnapshots(goals, transactions, today);
const subscriptions = [
	{
		id: 1,
		kind: 'recurring',
		merchantName: 'Netflix',
		amountCents: 44_900,
		cadence: 'monthly',
		status: 'active',
		nextRenewalDate: '2026-11-20',
	},
];
const insights = buildInsights({ transactions, methods, goals, subscriptions, today, settings });

test('home dashboard shows the balance, this month, what renews next, and the accounts', () => {
	const html = homeView({
		today,
		settings,
		methods,
		snapshots,
		totalCents: 4_001_000,
		month,
		subscriptionSummary: {
			monthlyCents: 44_900,
			dueSoonCount: 1,
			overdueCount: 0,
			dueSoon: [subscriptions[0]],
			overdue: [],
		},
	});
	assert.match(html, /class="balance"/);
	assert.match(html, /₱40,010\.00/);
	assert.match(html, /available across 1 account/);
	assert.match(html, /class="stat-tile"/);
	assert.match(html, /Spent · Nov/);
	assert.match(html, /Due · 7 days/);
	assert.match(html, /class="row-mark"/);
	assert.match(html, /MariBank/);
	assert.match(html, /Renews next/);
	assert.match(html, /Netflix/);
	assert.match(html, /href="#\/expenses" aria-label="Search transactions"/);
});

test('home dashboard explains the empty state when no method exists', () => {
	const html = homeView({
		today,
		settings,
		methods: [],
		snapshots: [],
		totalCents: 0,
		month: { ...month, expenseCents: 0, count: 0, categories: [] },
		subscriptionSummary: { monthlyCents: 0, dueSoonCount: 0, overdueCount: 0, dueSoon: [], overdue: [] },
	});
	assert.match(html, /No accounts yet/);
	assert.match(html, /Add an account/);
	assert.match(html, /Nothing due in the next few days\./);
});

test('expenses screen renders the segmented filter, search, ledger rows, and the add dialog', () => {
	const range = monthRange(today);
	const summary = summarizePeriod(transactions, range);
	const html = expensesView({
		today,
		methods,
		filters: { preset: 'this_month', query: '', category: '', methodId: '' },
		range,
		summary,
		rows: transactions,
	});
	assert.match(html, /data-action="toggle-filters"/);
	assert.match(html, /id="filters-sheet"/);
	assert.match(html, /data-expense-preset/);
	assert.match(html, /data-expense-category/);
	assert.match(html, /data-expense-method/);
	assert.match(html, /data-expense-search/);
	assert.match(html, /data-expense-type-filter/);
	assert.match(html, /data-format="csv"/);
	assert.match(html, /data-format="xlsx"/);
	assert.match(html, /data-format="pdf"/);
	assert.match(html, /data-action="edit-expense"/);
	assert.match(html, /Jollibee/);
	assert.match(html, /To Japan trip/);
	assert.match(html, /id="expense-dialog"/);
	assert.match(html, /data-dialog-error/);
	assert.match(html, /data-action="open-import"/);
	assert.match(html, /data-action="open-export"/);
	assert.match(html, /id="transaction-import-dialog"/);
	assert.match(html, /id="export-dialog"/);
	assert.match(html, /id="category-dialog"/);
	assert.match(html, /data-action="open-category"/);
	assert.doesNotMatch(html, /class="import-table"/);
});

test('expenses screen differentiates income and expenses', () => {
	const income = {
		id: 4,
		type: 'income',
		date: '2026-11-09',
		amountCents: 5_000_000,
		category: 'income',
		paymentMethodId: 1,
		merchant: 'Salary',
	};
	const rows = [...transactions, income];
	const range = monthRange(today);
	const html = expensesView({
		today,
		methods,
		filters: { preset: 'this_month', query: '', type: '', category: '', methodId: '' },
		range,
		summary: summarizePeriod(rows, range),
		rows,
	});
	assert.match(html, /data-expense-type-filter/);
	assert.match(html, /<option value="income">Income<\/option>/);
	assert.match(html, /data-income-amount="5000000"/);
	assert.match(html, /data-income-total/);
	assert.match(html, /data-net-total/);
	assert.match(html, /Salary/);
	assert.match(html, /name="type" data-expense-type/);
	assert.match(html, /data-expense-submit/);
	assert.match(html, /<optgroup label="Income">/);
	assert.match(html, /<option value="salary"/);
	assert.match(html, /<option value="refunds"/);
});

test('goals screen renders progress, feasibility copy, and both dialogs', () => {
	const html = goalsView({ today, methods, goals, goalRows, transactions });
	assert.match(html, /class="goal-card"/);
	assert.match(html, /Japan trip/);
	assert.match(html, /class="goal-ring"/);
	assert.match(html, /data-action="transfer-goal"/);
	assert.match(html, /data-action="withdraw-goal"/);
	assert.match(html, /id="goal-dialog"/);
	assert.match(html, /id="transfer-dialog"/);
	assert.match(html, /No bank transfer happens/);
});

test('insights screen shows the privacy banner, forecast, tips, and chat', () => {
	const html = insightsView({ insights, goalRows, chat: [], methods });
	assert.match(html, /Private by construction/);
	assert.match(html, /cannot browse, call APIs/);
	assert.match(html, /class="forecast-chart"/);
	assert.match(html, /Where your money goes/);
	assert.match(html, /class="category-ranking"/);
	assert.match(html, /Food &amp; drinks/);
	assert.match(html, /What stands out/);
	assert.match(html, /data-form="chat"/);
	assert.match(html, /data-chat-prompt=/);
	assert.match(html, /Goal feasibility/);
});

test('more hub links every secondary screen', () => {
	const html = moreView({ methods, goals, subscriptions, transactions, settings });
	for (const href of ['#/subscriptions', '#/cards', '#/goals', '#/expenses', '#/import', '#/catalog', '#/groups', '#/settings']) {
		assert.ok(html.includes(`href="${href}"`), `missing ${href}`);
	}
});

test('secondary screens use a back link instead of breadcrumbs', () => {
	const pages = [
		cardsView({ methods, snapshots, today }),
		moreView({ methods, goals, subscriptions, transactions, settings }),
	];
	const html = pages.join('');
	assert.match(html, /class="back-link" href="#\/more"/);
	assert.doesNotMatch(html, /Breadcrumb/);
	assert.ok(html.includes('Cards &amp; wallets'));
});

test('SeaBank uses its current MariBank name', () => {
	const banks = providersFor('bank');
	assert.ok(banks.includes('MariBank'));
	assert.ok(!banks.includes('SeaBank'));
	assert.equal(cardThemeFor('MariBank', 'bank').key, 'maribank');
});

test('import review renders the drop zone, analyst summary, and commit form', () => {
	const html = importView({
		methods,
		defaultMethodId: 1,
		preview: {
			fileName: 'statement.csv',
			format: 'CSV',
			rows: [
				{
					type: 'expense',
					date: '2026-11-01',
					merchant: 'Jollibee',
					amountCents: 12_550,
					category: 'food',
					notes: '',
					paymentMethodId: 1,
					methodLabel: 'MariBank',
					duplicate: false,
				},
				{
					type: 'income',
					date: '2026-11-02',
					merchant: 'Salary',
					amountCents: 50_000,
					category: 'income',
					notes: '',
					paymentMethodId: 1,
					methodLabel: 'MariBank',
					duplicate: false,
				},
				{
					type: 'expense',
					date: '2026-11-02',
					merchant: 'Uniqlo',
					amountCents: 89_900,
					category: 'shopping',
					notes: '',
					paymentMethodId: 1,
					methodLabel: 'MariBank',
					duplicate: true,
				},
			],
			stats: { total: 3, valid: 2, invalid: 0, duplicates: 1, expenseCount: 2, incomeCount: 1, expenseCents: 102_450, incomeCents: 50_000 },
			warnings: ['1 row already exists and is excluded by default.'],
			analysis: {
				count: 2,
				expenseCount: 1,
				incomeCount: 1,
				expenseCents: 12_550,
				incomeCents: 50_000,
				netCents: 37_450,
				categories: [{ key: 'food', label: 'Food & drinks', amountCents: 12_550, share: 100 }],
				from: '2026-11-01',
				to: '2026-11-02',
			},
		},
	});
	assert.match(html, /id="expense-import-file"/);
	assert.match(html, /data-form="import-expenses"/);
	assert.match(html, /Re-run analyst/);
	assert.match(html, /Jollibee/);
	assert.match(html, /Salary/);
	assert.match(html, /Income/);
	assert.match(html, /Duplicate/);
	assert.match(html, /data-import-type/);
	assert.match(html, /Import 2 transactions/);
	assert.match(html, /Analyst top category/);
	assert.doesNotMatch(html, /createMissingMethods/);
});

test('import account check lists detected accounts with editable names', () => {
	const range = monthRange(today);
	const summary = summarizePeriod(transactions, range);
	const html = expensesView({
		today,
		methods,
		filters: { preset: 'this_month', query: '', category: '', methodId: '' },
		range,
		summary,
		rows: transactions,
		importAccounts: [
			{ label: 'Atome', kind: 'credit', count: 2, name: 'Atome' },
			{ label: 'BPI Debit', kind: 'card', count: 1, name: 'BPI Debit' },
		],
		importMethodsCount: 1,
		importDefaultMethodId: 1,
	});
	assert.match(html, /id="import-accounts-dialog"/);
	assert.match(html, /data-form="import-accounts"/);
	assert.match(html, /name="name-0" value="Atome"/);
	assert.match(html, /name="name-1" value="BPI Debit"/);
	assert.match(html, /2 rows in this file/);
	assert.match(html, /Add accounts and continue/);
	assert.match(html, /local analyst read/);
	assert.match(html, /<select name="defaultMethodId" data-searchable/);
	assert.match(html, /<option value="1" selected>MariBank/);
});

test('import preview lets a transfer use the default source account', () => {
	const html = importView({
		methods,
		defaultMethodId: 1,
		preview: {
			fileName: 'transfers.csv',
			format: 'CSV',
			rows: [
				{
					type: 'transfer',
					date: '2026-11-02',
					merchant: 'InstaPay to GCash',
					amountCents: 150_000,
					category: 'other',
					notes: '',
					paymentMethodId: null,
					transferMethodId: 2,
					methodLabel: '',
					duplicate: false,
				},
			],
			stats: {
				total: 1,
				valid: 1,
				invalid: 0,
				duplicates: 0,
				expenseCount: 0,
				incomeCount: 0,
				transferCount: 1,
				expenseCents: 0,
				incomeCents: 0,
				transferCents: 150_000,
			},
			warnings: [],
			analysis: {
				count: 1,
				expenseCount: 0,
				incomeCount: 0,
				transferCount: 1,
				expenseCents: 0,
				incomeCents: 0,
				transferCents: 150_000,
				netCents: 0,
				categories: [],
				from: '2026-11-02',
				to: '2026-11-02',
			},
		},
	});
	assert.match(html, /data-import-transfer-source/);
	assert.match(html, /data-import-transfer /);
	assert.match(html, /Import 1 transaction/);
	assert.doesNotMatch(html, /Needs account/);
});

test('import screen explains supported formats before a file is chosen', () => {
	const html = importView({ methods, preview: null });
	assert.match(html, /CSV, PDF, Excel/);
	assert.match(html, /Money Manager/);
	assert.match(html, /How matching works/);
});
test('payment method screen exposes balances, rates, compounding, and network', () => {
	const html = cardsView({ methods, snapshots, today });
	assert.match(html, /name="openingBalance"/);
	assert.match(html, /name="openingDate"/);
	assert.match(html, /name="interestRate"/);
	assert.match(html, /name="interestFrequency"/);
	assert.match(html, /name="instrument"/);
	assert.match(html, /<option value="debit" selected>Debit<\/option>/);
	assert.match(html, /name="network"/);
	assert.match(html, /MariBank/);
	assert.match(html, /3\.25% p\.a\./);
	assert.match(html, /data-custom-method-label/);
});

test('card themes recognize Philippine issuers and fall back by kind', () => {
	assert.equal(cardThemeFor('MariBank', 'card').key, 'maribank');
	assert.equal(cardThemeFor('Bank of the Philippine Islands (BPI)', 'card').key, 'bpi');
	assert.equal(cardThemeFor('GCash', 'ewallet').key, 'gcash');
	assert.equal(cardThemeFor('BPI Visa', 'card', 'visa').network, 'visa');
	assert.equal(cardThemeFor('Unknown card', 'card').key, 'card');
	assert.equal(cardThemeFor('Unknown wallet', 'ewallet').key, 'ewallet');
	assert.equal(instrumentFor('card'), 'debit');
	assert.equal(instrumentFor('bank'), 'account');
	assert.equal(instrumentFor('ewallet'), 'wallet');
	assert.equal(detectCategory('Jollibee lunch'), 'food');
	assert.equal(detectCategory('Meralco bill'), 'bills');
	assert.equal(detectCategory('random'), null);
});

test('issuer card colours follow the banks people actually see', () => {
	// BPI is red with a gold mark, not blue.
	const bpi = cardThemeFor('BPI', 'card');
	assert.equal(bpi.c2, '#b11116');
	assert.equal(bpi.accent, '#dcb91c');
	// MariBank (ex-SeaBank) is orange.
	const maribank = cardThemeFor('MariBank', 'card');
	assert.equal(maribank.c1, '#b34700');
	assert.equal(maribank.c2, '#c55000');
	// BDO and Metrobank are deep blues.
	assert.equal(cardThemeFor('BDO', 'card').c2, '#0b2972');
	assert.equal(cardThemeFor('Metrobank', 'card').c2, '#00539f');
	// GCash is blue; Maya is black with mint.
	assert.match(cardThemeFor('GCash', 'ewallet').c2, /^#0071e8$/);
	assert.equal(cardThemeFor('Maya', 'ewallet').c2, '#112432');
	assert.equal(cardThemeFor('Maya', 'ewallet').accent, '#75eea5');
	// RCBC is blue, not maroon; Chinabank is the red one.
	assert.equal(cardThemeFor('RCBC', 'card').c2, '#3c79ac');
	assert.equal(cardThemeFor('Chinabank', 'card').c2, '#ea041d');
	// A premium credit card keeps the same hue on a darker finish.
	const bpiCredit = cardThemeFor('BPI', 'credit', '', 'credit');
	assert.equal(bpiCredit.c2, '#8e0f13');
});
