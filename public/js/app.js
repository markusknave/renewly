import { openDb } from './db.js';
import * as store from './store.js';
import * as finance from './finance.js';
import { answerQuestion, buildInsights } from './insights.js';
import {
	analyzeRows,
	applyDefaultAccount,
	createImportAccounts,
	importRows,
	linkRowsToMethods,
	missingAccountsFor,
	parseImportFile,
	recategorizeRows,
} from './import.js';
import { parseReceipt } from './receipt.js';
import { recognizeImage } from './ocr.js';
import * as report from './export.js';
import * as notifications from './notifications.js';
import * as backup from './backup.js';
import { CUSTOM_PROVIDER } from './lib/providers.js';
import { instrumentFor } from './lib/cardThemes.js';
import { findPlan, findPlatform, loadCatalog } from './catalog.js';
import { formatMoney, parseNumericAmount, todayInTz } from './lib/dates.js';
import {
	buildCustomCategory,
	categoryLabel,
	isCategoryKey,
	setCustomCategories,
} from './lib/categories.js';
import { applyAppearance, DEFAULT_APPEARANCE } from './lib/themes.js';
import { prepareWallpaper } from './lib/wallpaper.js';
import * as views from './views.js';

const app = document.getElementById('app');

const state = {
	db: null,
	subscriptions: [],
	groups: [],
	methods: [],
	transactions: [],
	goals: [],
	groupFilter: '',
	settings: {
		currency: 'PHP',
		timezone: 'Asia/Manila',
		reminderDays: [7, 3, 1],
		...DEFAULT_APPEARANCE,
	},
	catalog: null,
	flash: null,
	formDraft: null,
	notifyPermission: typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
	filters: { preset: 'this_month', from: '', to: '', type: '', category: '', methodId: '', query: '' },
	filtersOpen: false,
	chat: [],
	pendingExpenseOpen: false,
	pendingExpenseType: null,
	pendingGoalOpen: false,
	importPreview: null,
	importBusy: false,
	importDefaultMethodId: null,
	importDefaultChosen: false,
	importOpen: false,
	importAccounts: null,
	scanRunId: 0,
	scanObjectUrl: null,
	wallpaperDraft: null,
};

let renderToken = 0;

function todayIso() {
	return todayInTz(state.settings.timezone || 'Asia/Manila');
}

function parseRoute() {
	const raw = (location.hash || '#/').replace(/^#/, '');
	const [pathPart, queryPart] = raw.split('?');
	const query = new URLSearchParams(queryPart || '');
	const parts = pathPart.split('/').filter(Boolean);
	if (!parts.length) return { name: 'home' };
	if (parts[0] === 'add') return { name: 'add', platformKey: parts[1] || '', planId: parts[2] || '' };
	if (parts[0] === 'edit') return { name: 'edit', id: Number(parts[1]) };
	const known = ['expenses', 'goals', 'insights', 'more', 'subscriptions', 'catalog', 'cards', 'groups', 'settings', 'appearance', 'import'];
	if (known.includes(parts[0])) {
		const newParam = query.get('new');
		const newExpenseType =
			newParam === 'transfer' ? 'transfer' : newParam === 'income' ? 'income' : 'expense';
		return { name: parts[0], newExpense: Boolean(newParam), newExpenseType };
	}
	return { name: 'home' };
}

function routeKey(route) {
	if (route.name === 'add') return 'add';
	if (route.name === 'edit') return `edit:${route.id}`;
	return route.name;
}

function setNav(routeName) {
	const map = {
		home: 'home',
		expenses: 'expenses',
		goals: 'goals',
		insights: 'insights',
		more: 'more',
		subscriptions: 'subscriptions',
		cards: 'cards',
		catalog: 'more',
		groups: 'more',
		settings: 'more',
		appearance: 'more',
		import: 'more',
		add: 'more',
		edit: 'more',
	};
	const active = map[routeName] || 'home';
	for (const link of document.querySelectorAll('[data-nav]')) {
		link.classList.toggle('on', link.dataset.nav === active || link.dataset.nav === routeName);
	}
}

function slug(value) {
	return String(value || '')
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80);
}

function banner(flash) {
	if (!flash) return '';
	return `<div class="banner ${flash.type === 'error' ? 'banner-error' : 'banner-ok'}">${views.esc(
		flash.message
	)}</div>`;
}

async function reload() {
	state.subscriptions = await store.listSubscriptions(state.db);
	state.groups = await store.listGroups(state.db);
	state.methods = await store.listPaymentMethods(state.db);
	state.goals = await store.listGoals(state.db);
	state.transactions = await store.listTransactions(state.db);
	state.settings = await store.getSettings(state.db);
	setCustomCategories(state.settings.customCategories);
	applyAppearance(state.settings);
	if (
		state.groupFilter
		&& state.groupFilter !== 'none'
		&& !state.groups.some((group) => String(group.id) === String(state.groupFilter))
	) {
		state.groupFilter = '';
	}
	if (!state.importDefaultChosen && !state.importDefaultMethodId && state.methods.length) {
		state.importDefaultMethodId = state.methods[0].id;
	}
	if (
		state.importDefaultMethodId &&
		state.methods.length &&
		!state.methods.some((method) => String(method.id) === String(state.importDefaultMethodId))
	) {
		state.importDefaultMethodId = state.methods[0]?.id ?? null;
	}
	const renamed = state.methods.filter((method) => /^seabank\b/i.test(String(method.label || '').trim()));
	for (const method of renamed) {
		await store.savePaymentMethod(state.db, { ...method, label: 'MariBank' });
	}
	if (renamed.length) {
		state.methods = await store.listPaymentMethods(state.db);
	}
	try {
		await finance.accrueInterest(state.db, state.methods, state.transactions, todayIso());
		state.transactions = await store.listTransactions(state.db);
	} catch {
		// Interest accrual must never block saving or rendering.
	}
	await syncReminders();
}

async function syncReminders(options = {}) {
	try {
		await notifications.syncReminders({
			subscriptions: state.subscriptions,
			reminderDays: state.settings.reminderDays,
			today: todayIso(),
			request: Boolean(options.request),
		});
	} catch {
		// Reminder scheduling must never block saving or rendering.
	}
}

function filterTransactions(range) {
	const query = state.filters.query.trim().toLowerCase();
	return state.transactions.filter((transaction) => {
		if (!finance.inRange(transaction, range.from, range.to)) return false;
		if (state.filters.type && transaction.type !== state.filters.type) return false;
		if (
			state.filters.category
			&& (transaction.type === 'expense' || transaction.type === 'income')
			&& transaction.category !== state.filters.category
		) {
			return false;
		}
		if (
			state.filters.methodId
			&& String(transaction.paymentMethodId ?? '') !== String(state.filters.methodId)
		) {
			return false;
		}
		if (query) {
			const haystack = `${transaction.merchant || ''} ${transaction.notes || ''} ${transaction.category || ''} ${
				transaction.type
			}`.toLowerCase();
			if (!haystack.includes(query)) return false;
		}
		return true;
	});
}

function greeting() {
	const hour = new Date().getHours();
	if (hour < 12) return 'Good morning';
	if (hour < 18) return 'Good afternoon';
	return 'Good evening';
}

async function render() {
	const token = ++renderToken;
	const route = parseRoute();
	if (route.name === 'import') {
		state.importOpen = true;
		history.replaceState(null, '', '#/expenses');
		route.name = 'expenses';
	}
	document.body.dataset.route = route.name;
	const flash = state.flash;
	state.flash = null;
	setNav(route.name);
	const iso = todayIso();

	const snapshots = state.methods.map((method) => finance.methodSnapshot(method, state.transactions, iso));
	const totalCents = snapshots.reduce((sum, snapshot) => sum + snapshot.totalCents, 0);
	const goalRows = finance.goalSnapshots(state.goals, state.transactions, iso);
	const month = finance.summarizePeriod(state.transactions, finance.monthRange(iso));
	const subscriptionSummary = store.summarize(state.subscriptions, {
		today: iso,
		reminderDays: state.settings.reminderDays,
	});
	const insightData = buildInsights({
		transactions: state.transactions,
		methods: state.methods,
		goals: state.goals,
		subscriptions: state.subscriptions,
		today: iso,
		settings: state.settings,
	});

	const range = finance.rangeForPreset(state.filters.preset, iso, {
		from: state.filters.from,
		to: state.filters.to,
	});
	state.filters.from = range.from;
	state.filters.to = range.to;
	const filtered = filterTransactions(range);
	const filteredSummary = finance.summarizePeriod(filtered, range);

	const groupFilteredSubscriptions = state.groupFilter
		? state.subscriptions.filter((sub) =>
				state.groupFilter === 'none'
					? !state.groups.some((group) => group.id === sub.groupId)
					: String(sub.groupId) === String(state.groupFilter)
			)
		: state.subscriptions;
	const subscriptionPageSummary = store.summarize(groupFilteredSubscriptions, {
		today: iso,
		reminderDays: state.settings.reminderDays,
	});

	const key = routeKey(route);
	const draft = state.formDraft && state.formDraft.route === key ? state.formDraft : null;
	const duplicate = draft?.duplicate ?? null;

	let body = '';
	if (route.name === 'home') {
		body = views.homeView({
			today: iso,
			settings: state.settings,
			methods: state.methods,
			snapshots,
			totalCents,
			month,
			subscriptionSummary,
			greeting: greeting(),
		});
	} else if (route.name === 'expenses') {
		body = views.expensesView({
			today: iso,
			methods: state.methods,
			filters: state.filters,
			filtersOpen: state.filtersOpen,
			range,
			summary: filteredSummary,
			rows: filtered,
			importPreview: state.importPreview,
			importBusy: state.importBusy,
			importDefaultMethodId: state.importDefaultMethodId,
			importAccounts: state.importAccounts,
			importMethodsCount: state.methods.length,
		});
	} else if (route.name === 'goals') {
		body = views.goalsView({
			today: iso,
			methods: state.methods,
			goals: state.goals,
			goalRows,
			transactions: state.transactions,
		});
	} else if (route.name === 'insights') {
		body = views.insightsView({
			insights: insightData,
			goalRows,
			chat: state.chat,
			methods: state.methods,
		});
	} else if (route.name === 'more') {
		body = views.moreView({
			methods: state.methods,
			goals: state.goals,
			subscriptions: state.subscriptions,
			transactions: state.transactions,
			settings: state.settings,
		});
	} else if (route.name === 'subscriptions') {
		body = views.dashboardView({
			subscriptions: groupFilteredSubscriptions,
			allSubscriptions: state.subscriptions,
			summary: subscriptionPageSummary,
			methods: state.methods,
			groups: state.groups,
			groupFilter: state.groupFilter,
			settings: state.settings,
			today: iso,
		});
	} else if (route.name === 'add') {
		const defaults = { kind: 'recurring', status: 'active', currency: 'PHP' };
		if (state.catalog && route.platformKey) {
			const platform = findPlatform(state.catalog, route.platformKey);
			if (platform) {
				defaults.merchantKey = platform.key;
				defaults.merchantName = platform.name;
				const plan = findPlan(platform, route.planId);
				if (plan) {
					defaults.planId = plan.id;
					defaults.planName = plan.name;
					defaults.amountCents = plan.amountCents;
					defaults.cadence = plan.cadence;
					defaults.source = 'catalog';
				}
			}
		}
		body = views.formView({
			sub: draft?.data || defaults,
			methods: state.methods,
			groups: state.groups,
			catalog: state.catalog,
			today: iso,
			duplicate:
				duplicate
				|| (defaults.merchantName
					? store.findDuplicateSubscription(state.subscriptions, defaults)
					: null),
		});
	} else if (route.name === 'edit') {
		const sub = await store.getSubscription(state.db, route.id);
		if (token !== renderToken) return;
		const editing = draft?.data || sub;
		body = editing
			? views.formView({
					sub: editing,
					methods: state.methods,
					groups: state.groups,
					catalog: state.catalog,
					today: iso,
					duplicate,
				})
			: views.missingView();
	} else if (route.name === 'catalog') {
		body = views.catalogView({ catalog: state.catalog, today: iso });
	} else if (route.name === 'cards') {
		body = views.cardsView({ methods: state.methods, snapshots, today: iso });
	} else if (route.name === 'groups') {
		body = views.groupsView({
			groups: state.groups,
			subscriptions: state.subscriptions,
			methods: state.methods,
			today: iso,
		});
	} else if (route.name === 'appearance') {
		body = views.appearanceView({
			settings: state.settings,
			wallpaperDraft: state.wallpaperDraft,
		});
	} else if (route.name === 'settings') {
		body = views.settingsView({
			settings: state.settings,
			catalog: state.catalog,
			stats: null,
			notifyPermission: state.notifyPermission,
			subscriptionCount: state.subscriptions.length,
		});
	}

	if (token !== renderToken) return;
	app.innerHTML = banner(flash) + body;
	views.enhanceSelects(app);
	if (route.name === 'expenses' && state.importAccounts?.length) {
		showDialog(document.getElementById('import-accounts-dialog'));
	} else if (route.name === 'expenses' && state.importOpen) {
		showDialog(document.getElementById('transaction-import-dialog'));
	}
	if (route.name === 'catalog') filterCatalog();
	if (route.name === 'home' || route.name === 'subscriptions') maybeNotify(subscriptionSummary, iso);

	if (route.name === 'expenses' && state.pendingExpenseOpen) {
		state.pendingExpenseOpen = false;
		const pendingType = state.pendingExpenseType;
		state.pendingExpenseType = null;
		openExpenseDialog(null, pendingType);
	}
	if (route.name === 'expenses' && route.newExpense) {
		openExpenseDialog(null, route.newExpenseType);
		history.replaceState(null, '', '#/expenses');
	}
	if (route.name === 'goals' && state.pendingGoalOpen) {
		state.pendingGoalOpen = false;
		openGoalDialog();
	}
	if (route.name === 'insights' && state.chat.length) {
		const log = document.getElementById('chat-log');
		if (log) log.scrollIntoView({ block: 'center', behavior: 'smooth' });
	} else {
		window.scrollTo({ top: 0, behavior: 'instant' });
	}
}

function filterCatalog() {
	const search = app.querySelector('[data-catalog-search]');
	const query = (search?.value || '').trim().toLowerCase();
	const chip = app.querySelector('[data-catalog-filter].on');
	const category = chip ? chip.dataset.catalogFilter : '';
	for (const card of app.querySelectorAll('[data-platform-card]')) {
		const matchesCategory = !category || card.dataset.category === category;
		const matchesPlatform = !query || card.dataset.name.includes(query);
		let visibleRows = 0;
		for (const row of card.querySelectorAll('[data-plan-row]')) {
			const visible = matchesCategory && (matchesPlatform || row.dataset.name.includes(query));
			row.hidden = !visible;
			if (visible) visibleRows += 1;
		}
		card.hidden = !matchesCategory || visibleRows === 0;
	}
}

function maybeNotify(summary, iso) {
	if (notifications.isNativeNotifications()) return;
	if (!summary || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
	const due = [...summary.overdue, ...summary.dueSoon];
	if (!due.length) return;
	const key = `renewly.notified.${iso}`;
	try {
		if (localStorage.getItem(key)) return;
		localStorage.setItem(key, '1');
	} catch {
		// Storage can be unavailable in private mode; notify anyway.
	}
	const names = due.slice(0, 3).map((s) => s.merchantName).join(', ');
	new Notification('Renewly', {
		body: `${due.length} subscription${due.length === 1 ? '' : 's'} need attention: ${names}`,
		icon: './icons/app-192.png',
	});
}

function readNumber(value) {
	const number = Number(value);
	return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
}

function subscriptionInput(form) {
	const fd = new FormData(form);
	const kind = fd.get('kind') === 'one_time' ? 'one_time' : 'recurring';
	const platformKey = String(fd.get('platformKey') || '');
	const merchantName = String(fd.get('merchantName') || '').trim();
	const amountCents = parseNumericAmount(fd.get('amount'));
	return {
		id: form.dataset.id ? Number(form.dataset.id) : undefined,
		kind,
		merchantKey: platformKey || slug(merchantName),
		merchantName,
		planId: platformKey ? String(fd.get('planId') || '') || null : null,
		planName: String(fd.get('planName') || '').trim(),
		amountCents: amountCents ?? 0,
		currency: 'PHP',
		cadence: kind === 'one_time' ? null : String(fd.get('cadence') || 'monthly'),
		customIntervalDays:
			kind === 'recurring' && fd.get('cadence') === 'custom'
				? readNumber(fd.get('customIntervalDays'))
				: null,
		status: String(fd.get('status') || 'active'),
		nextRenewalDate: String(fd.get('nextRenewalDate') || '') || null,
		startedOn: String(fd.get('startedOn') || '') || null,
		lastChargeDate: null,
		notes: String(fd.get('notes') || '').trim(),
		paymentMethodId: readNumber(fd.get('paymentMethodId')),
		groupId: readNumber(fd.get('groupId')),
		trackedFor: String(fd.get('trackedFor') || '').trim() || null,
		source: platformKey ? 'catalog' : 'manual',
	};
}

function methodInput(form) {
	const fd = new FormData(form);
	const provider = String(fd.get('provider') || '');
	const label =
		provider === CUSTOM_PROVIDER ? String(fd.get('customLabel') || '').trim() : provider.trim();
	const rateText = String(fd.get('interestRate') || '').trim();
	const rate = rateText ? Math.round(Number(rateText) * 100) : 0;
	return {
		id: form.dataset.id ? Number(form.dataset.id) : undefined,
		label,
		kind: String(fd.get('kind') || 'other'),
		last4: String(fd.get('last4') || '').replace(/\D/g, '').slice(0, 4),
		network: String(fd.get('network') || ''),
		instrument: String(fd.get('instrument') || ''),
		openingBalanceCents: parseNumericAmount(fd.get('openingBalance')) ?? 0,
		openingDate: String(fd.get('openingDate') || '') || null,
		interestRateBps: Number.isFinite(rate) ? rate : 0,
		interestFrequency: String(fd.get('interestFrequency') || 'none'),
		notes: String(fd.get('notes') || '').trim(),
	};
}

function expenseInput(form) {
	const fd = new FormData(form);
	return {
		id: form.dataset.id ? Number(form.dataset.id) : undefined,
		type: String(fd.get('type') || 'expense'),
		date: String(fd.get('date') || ''),
		merchant: String(fd.get('merchant') || '').trim(),
		category: String(fd.get('category') || 'other'),
		amountCents: parseNumericAmount(fd.get('amount')) ?? 0,
		paymentMethodId: readNumber(fd.get('paymentMethodId')),
		toPaymentMethodId: readNumber(fd.get('toPaymentMethodId')),
		notes: String(fd.get('notes') || '').trim(),
	};
}

function goalInput(form) {
	const fd = new FormData(form);
	return {
		id: form.dataset.id ? Number(form.dataset.id) : undefined,
		name: String(fd.get('name') || '').trim(),
		targetCents: parseNumericAmount(fd.get('target')) ?? 0,
		deadline: String(fd.get('deadline') || '') || null,
		color: String(fd.get('color') || 'indigo'),
		note: String(fd.get('note') || '').trim(),
	};
}

function transferInput(form) {
	const fd = new FormData(form);
	return {
		goalId: readNumber(fd.get('goalSelect') || fd.get('goalId')),
		paymentMethodId: readNumber(fd.get('paymentMethodId')),
		direction: String(fd.get('direction') || 'to_goal'),
		amountCents: parseNumericAmount(fd.get('amount')) ?? 0,
		date: String(fd.get('date') || todayIso()),
	};
}

function dialogError(form, message) {
	const dialog = form.closest('dialog');
	const target = dialog?.querySelector('[data-dialog-error]');
	if (!target) return false;
	target.textContent = message;
	target.hidden = false;
	return true;
}

function showDialog(dialog) {
	if (!dialog) return;
	const error = dialog.querySelector('[data-dialog-error]');
	if (error) {
		error.hidden = true;
		error.textContent = '';
	}
	if (typeof dialog.showModal === 'function') dialog.showModal();
	else dialog.setAttribute('open', '');
}

function closeDialog(id) {
	const dialog = document.getElementById(id);
	if (!dialog) return;
	if (typeof dialog.close === 'function') dialog.close();
	else dialog.removeAttribute('open');
}

// The category control is a button plus a hidden input, so the picker can show
// icons without a native select.
function setExpenseCategory(form, key) {
	if (!form) return;
	const type = form.elements.type?.value === 'income' ? 'income' : 'expense';
	const fallback = type === 'income' ? 'income' : 'other';
	const next = key && isCategoryKey(type, key) ? key : fallback;
	const input = form.elements.category;
	if (input) input.value = next;
	const badge = form.querySelector('[data-category-badge]');
	if (badge) badge.innerHTML = views.categoryBadge(next);
	const name = form.querySelector('[data-category-name]');
	if (name) name.textContent = categoryLabel(next);
}

let categoryTarget = null;
let categoryScope = 'expense';
let categorySelected = '';

function showCategoryPicker() {
	const dialog = document.getElementById('category-dialog');
	const content = dialog?.querySelector('[data-category-content]');
	const title = dialog?.querySelector('[data-category-title]');
	if (title) title.textContent = 'Choose a category';
	if (content) {
		content.innerHTML = views.categoryPicker({
			type: categoryScope,
			selected: categorySelected,
		});
	}
}

function showCategoryForm() {
	const dialog = document.getElementById('category-dialog');
	const content = dialog?.querySelector('[data-category-content]');
	const title = dialog?.querySelector('[data-category-title]');
	if (title) title.textContent = 'New category';
	if (content) {
		content.innerHTML = views.categoryForm({ type: categoryScope, icon: 'dots' });
		const input = content.querySelector('input[name="label"]');
		if (input) setTimeout(() => input.focus(), 30);
	}
}

function openCategoryDialog(form) {
	if (!form) return;
	const dialog = document.getElementById('category-dialog');
	if (!dialog) return;
	categoryTarget = form;
	categoryScope = form.elements.type?.value === 'income' ? 'income' : 'expense';
	categorySelected = form.elements.category?.value || '';
	showCategoryPicker();
	showDialog(dialog);
}

async function saveCategory(form) {
	if (!categoryTarget) throw new Error('Open the entry form before adding a category.');
	const fd = new FormData(form);
	const category = buildCustomCategory({
		label: fd.get('label'),
		icon: String(fd.get('icon') || 'dots'),
		type: form.dataset.type === 'income' ? 'income' : 'expense',
	});
	const next = [...(state.settings.customCategories || []), category];
	state.settings = await store.saveSettings(state.db, { customCategories: next });
	setCustomCategories(state.settings.customCategories);
	setExpenseCategory(categoryTarget, category.key);
	closeDialog('category-dialog');
}

function syncExpenseDialogType(form) {
	if (!form) return;
	const rawType = form.elements.type?.value;
	const type = rawType === 'income' ? 'income' : rawType === 'transfer' ? 'transfer' : 'expense';
	const dialog = form.closest('dialog');
	const title = dialog?.querySelector('[data-expense-dialog-title]');
	const submit = form.querySelector('[data-expense-submit]');
	const categoryField = form.querySelector('[data-expense-category-field]');
	const targetField = form.querySelector('[data-transfer-target-field]');
	const methodLabel = form.querySelector('[data-payment-method-label]');
	const hint = form.querySelector('[data-expense-hint]');
	const merchant = form.elements.merchant;
	const category = form.elements.category;
	const target = form.elements.toPaymentMethodId;
	const source = form.elements.paymentMethodId;
	const editing = Boolean(form.dataset.id);

	if (categoryField) categoryField.hidden = type === 'transfer';
	if (category) category.disabled = type === 'transfer';
	if (type !== 'transfer') setExpenseCategory(form, category?.value);
	if (targetField) targetField.hidden = type !== 'transfer';
	if (target) target.required = false;
	if (merchant) merchant.required = type !== 'transfer';
	if (methodLabel) methodLabel.textContent = type === 'transfer' ? 'From account' : 'Payment method';

	if (type === 'transfer' && target && !target.value) {
		const fallback = [...(target.options || [])].find(
			(option) => option.value && String(option.value) !== String(source?.value || '')
		);
		if (fallback) target.value = fallback.value;
	}

	if (title) {
		title.textContent =
			type === 'transfer'
				? 'Transfer money'
				: type === 'income'
					? editing ? 'Edit income' : 'Add income'
					: editing ? 'Edit expense' : 'Add expense';
	}
	if (submit) {
		submit.textContent =
			type === 'transfer' ? 'Save transfer' : type === 'income' ? 'Save income' : 'Save expense';
	}
	if (hint) {
		hint.textContent =
			type === 'transfer'
				? 'Moves money between two saved accounts, including bank to e-wallet and e-wallet to bank. Both balances update on the entry date.'
				: type === 'income'
					? 'Saving adds the amount to the selected card or wallet.'
					: 'Saving subtracts the amount from the selected card or wallet. Interest and goal transfers stay automatic.';
	}
	views.refreshSelect(source);
	views.refreshSelect(target);
}

function cancelExpenseScan() {
	// Bumping the run id makes any in-flight scan discard its progress and
	// result, so a reopened dialog never receives the previous photo's fields.
	state.scanRunId += 1;
}

function resetScanUi(form) {
	cancelExpenseScan();
	const dialog = form.closest('dialog');
	const row = dialog?.querySelector('.scan-row');
	if (row) row.classList.remove('is-busy');
	const status = dialog?.querySelector('[data-scan-status]');
	if (status) {
		status.textContent = 'Photograph a receipt, payslip, or bank note to fill the fields.';
		status.classList.remove('is-error');
	}
	const thumb = dialog?.querySelector('[data-scan-thumb]');
	if (thumb) {
		thumb.hidden = true;
		thumb.removeAttribute('src');
	}
	if (state.scanObjectUrl) {
		URL.revokeObjectURL(state.scanObjectUrl);
		state.scanObjectUrl = null;
	}
	const input = dialog?.querySelector('#expense-scan-file');
	if (input) input.value = '';
	const button = dialog?.querySelector('[data-scan-button]');
	if (button) button.disabled = false;
}

function openExpenseDialog(id = null, requestedType = null) {
	const dialog = document.getElementById('expense-dialog');
	if (!dialog) return;
	const form = dialog.querySelector('form[data-form="expense"]');
	form.reset();
	form.dataset.id = '';
	resetScanUi(form);
	const transaction = id ? state.transactions.find((row) => Number(row.id) === Number(id)) : null;
	const type = transaction?.type === 'transfer'
		? 'transfer'
		: transaction?.type === 'income'
			? 'income'
			: transaction?.type === 'expense'
				? 'expense'
				: requestedType === 'transfer' || requestedType === 'income'
					? requestedType
					: 'expense';
	form.elements.type.value = type;
	setExpenseCategory(form, transaction?.category || (type === 'income' ? 'income' : 'other'));
	if (transaction) {
		form.dataset.id = transaction.id;
		form.elements.amount.value = (transaction.amountCents / 100).toFixed(2);
		form.elements.merchant.value = transaction.merchant || '';
		form.elements.notes.value = transaction.notes || '';
	}
	form.elements.date.value = transaction?.date || todayIso();
	form.elements.paymentMethodId.value = transaction?.paymentMethodId ?? state.methods[0]?.id ?? '';
	const remove = form.querySelector('[data-expense-delete]');
	if (remove) {
		remove.hidden = !transaction;
		remove.dataset.id = transaction ? String(transaction.id) : '';
	}
	if (type === 'transfer') {
		const target = transaction?.toPaymentMethodId
			?? state.methods.find((method) => String(method.id) !== String(form.elements.paymentMethodId.value))?.id
			?? '';
		form.elements.toPaymentMethodId.value = target;
	}
	syncExpenseDialogType(form);
	views.refreshSelects(dialog);
	showDialog(dialog);
	const focus = form.elements.amount;
	if (focus) setTimeout(() => focus.focus(), 30);
}

function openGoalDialog(id = null) {
	const dialog = document.getElementById('goal-dialog');
	if (!dialog) return;
	const form = dialog.querySelector('form[data-form="goal"]');
	form.reset();
	form.dataset.id = '';
	const goal = id ? state.goals.find((row) => Number(row.id) === Number(id)) : null;
	const title = dialog.querySelector('[data-goal-dialog-title]');
	if (title) title.textContent = goal ? 'Edit goal' : 'New goal';
	if (goal) {
		form.dataset.id = goal.id;
		form.elements.name.value = goal.name;
		form.elements.target.value = (goal.targetCents / 100).toFixed(2);
		form.elements.deadline.value = goal.deadline || '';
		form.elements.color.value = goal.color || 'indigo';
		form.elements.note.value = goal.note || '';
	}
	showDialog(dialog);
}

function openTransferDialog(goalId, direction = 'to_goal') {
	if (!state.methods.length) {
		state.flash = { type: 'error', message: 'Add a payment method before moving money into a goal.' };
		render();
		return;
	}
	const dialog = document.getElementById('transfer-dialog');
	if (!dialog) return;
	const form = dialog.querySelector('form[data-form="transfer"]');
	form.reset();
	const goal = state.goals.find((row) => Number(row.id) === Number(goalId));
	const title = dialog.querySelector('[data-transfer-dialog-title]');
	if (title) title.textContent = goal ? `${direction === 'from_goal' ? 'Withdraw from' : 'Add money to'} ${goal.name}` : 'Move money';
	form.elements.goalSelect.value = goalId;
	form.elements.goalId.value = goalId;
	form.elements.direction.value = direction;
	form.elements.paymentMethodId.value = state.methods[0].id;
	form.elements.date.value = todayIso();
	views.refreshSelects(dialog);
	showDialog(dialog);
}

async function newExpense(type = 'expense') {
	if (parseRoute().name !== 'expenses') {
		state.pendingExpenseOpen = true;
		state.pendingExpenseType = type;
		location.hash = '#/expenses';
		return;
	}
	openExpenseDialog(null, type);
}

async function newTransfer() {
	await newExpense('transfer');
}

async function newGoal() {
	if (parseRoute().name !== 'goals') {
		state.pendingGoalOpen = true;
		location.hash = '#/goals';
		return;
	}
	openGoalDialog();
}

function refreshImportPreview(preview) {
	const rows = preview.rows || [];
	preview.analysis = analyzeRows(rows);
	preview.missingMethods = missingAccountsFor(rows);
	preview.stats = {
		...preview.stats,
		expenseCount: rows.filter((row) => row.type === 'expense').length,
		incomeCount: rows.filter((row) => row.type === 'income').length,
		transferCount: rows.filter((row) => row.type === 'transfer').length,
		expenseCents: rows
			.filter((row) => row.type === 'expense')
			.reduce((sum, row) => sum + row.amountCents, 0),
		incomeCents: rows
			.filter((row) => row.type === 'income')
			.reduce((sum, row) => sum + row.amountCents, 0),
		transferCents: rows
			.filter((row) => row.type === 'transfer')
			.reduce((sum, row) => sum + row.amountCents, 0),
		transfersMissingAccount: rows.filter(
			(row) => row.type === 'transfer' && !row.transferMethodId
		).length,
		duplicates: rows.filter((row) => row.duplicate).length,
	};
}

function setScanStatus(dialog, message, { error = false } = {}) {
	const status = dialog?.querySelector('[data-scan-status]');
	if (!status) return;
	status.textContent = message;
	status.classList.toggle('is-error', Boolean(error));
}

async function handleScanFile(file) {
	if (!file) return;
	const dialog = document.getElementById('expense-dialog');
	const form = dialog?.querySelector('form[data-form="expense"]');
	if (!dialog || !form || !dialog.open) return;

	// A reopened dialog starts a new run. The previous scan, if still running,
	// finishes in the background but its progress and result are discarded.
	const runId = state.scanRunId + 1;
	state.scanRunId = runId;
	const isCurrent = () => state.scanRunId === runId && dialog.open;

	const row = dialog.querySelector('.scan-row');
	const button = dialog.querySelector('[data-scan-button]');
	row?.classList.add('is-busy');
	if (button) button.disabled = true;

	const thumb = dialog.querySelector('[data-scan-thumb]');
	if (state.scanObjectUrl) URL.revokeObjectURL(state.scanObjectUrl);
	state.scanObjectUrl = URL.createObjectURL(file);
	if (thumb) {
		thumb.src = state.scanObjectUrl;
		thumb.hidden = false;
	}
	setScanStatus(dialog, 'Reading the photo…');

	try {
		const { text } = await recognizeImage(file, {
			onProgress: ({ status, progress }) => {
				if (!isCurrent()) return;
				const label =
					status === 'recognizing text'
						? 'Reading the text…'
						: status?.includes('language')
							? 'Loading the offline English model…'
							: status?.includes('core') || status?.includes('initializing')
								? 'Starting the offline OCR engine…'
								: 'Reading the photo…';
				const percent = Number.isFinite(progress) ? Math.round(progress * 100) : null;
				setScanStatus(dialog, percent !== null ? `${label} ${percent}%` : label);
			},
		});
		if (!isCurrent()) return;
		const parsed = parseReceipt(text, { today: todayIso(), methods: state.methods });
		if (!text.trim()) {
			setScanStatus(dialog, 'No text was readable. Try a sharper, well-lit photo.', { error: true });
			return;
		}
		form.elements.type.value = parsed.type;
		if (parsed.date) form.elements.date.value = parsed.date;
		if (parsed.amountCents) form.elements.amount.value = (parsed.amountCents / 100).toFixed(2);
		if (parsed.merchant) form.elements.merchant.value = parsed.merchant;
		if (parsed.type === 'expense' && parsed.category) setExpenseCategory(form, parsed.category);
		if (parsed.notes) form.elements.notes.value = parsed.notes;
		if (parsed.type === 'transfer') {
			const current = form.elements.paymentMethodId.value;
			if (parsed.direction === 'in' && parsed.transferMethodId) {
				form.elements.paymentMethodId.value = parsed.transferMethodId;
				form.elements.toPaymentMethodId.value = current;
			} else if (parsed.transferMethodId) {
				form.elements.toPaymentMethodId.value = parsed.transferMethodId;
			}
		}
		syncExpenseDialogType(form);
		views.refreshSelects(dialog);
		const missing = parsed.warnings.length ? ` ${parsed.warnings.join(' ')}` : '';
		setScanStatus(
			dialog,
			`Filled what was readable. Check every field before saving.${missing}`,
			{ error: parsed.warnings.length > 0 }
		);
	} catch (err) {
		if (!isCurrent()) return;
		setScanStatus(dialog, err?.message || 'Could not read that photo.', { error: true });
	} finally {
		if (isCurrent()) {
			row?.classList.remove('is-busy');
			if (button) button.disabled = false;
		}
	}
}

async function handleImportFile(file) {
	if (!file || state.importBusy) return;
	state.importBusy = true;
	state.importOpen = true;
	state.flash = null;
	await render();
	try {
		const preview = await parseImportFile(file, {
			methods: state.methods,
			defaultMethodId: state.importDefaultMethodId ?? null,
			existing: state.transactions,
			today: todayIso(),
		});
		state.importPreview = preview;
		state.importAccounts = preview.missingMethods.length
			? preview.missingMethods.map((account) => ({
					...account,
					name: account.label,
					selected: true,
				}))
			: null;
		state.importOpen = !state.importAccounts;
		state.flash = {
			type: 'ok',
			message: `Read ${preview.rows.length} transaction row${preview.rows.length === 1 ? '' : 's'} from ${file.name}`,
		};
	} catch (err) {
		state.importPreview = null;
		state.importAccounts = null;
		state.importOpen = true;
		state.flash = { type: 'error', message: err?.message || 'Could not read that file.' };
	} finally {
		state.importBusy = false;
		await render();
	}
}

function base64FromBytes(bytes) {
	let binary = '';
	const chunk = 0x8000;
	for (let index = 0; index < bytes.length; index += chunk) {
		binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
	}
	return btoa(binary);
}

// Writes a file where the platform can actually put it. Android's WebView
// silently ignores `<a download>` for blob URLs, so native builds go through
// Filesystem + Share; browsers use the save picker when available and fall
// back to a normal download.
async function saveFile({ data, fileName, mime, description }) {
	const capacitor = globalThis.Capacitor;
	if (capacitor && typeof capacitor.isNativePlatform === 'function' && capacitor.isNativePlatform()) {
		const Filesystem = capacitor.Plugins?.Filesystem;
		const Share = capacitor.Plugins?.Share;
		if (Filesystem?.writeFile) {
			const binary = data instanceof Uint8Array;
			const { uri } = await Filesystem.writeFile({
				path: fileName,
				data: binary ? base64FromBytes(data) : data,
				directory: 'CACHE',
				...(binary ? {} : { encoding: 'utf8' }),
			});
			if (Share?.share && uri) {
				await Share.share({
					title: fileName,
					dialogTitle: description || 'Save Renewly file',
					files: [uri],
				});
				return 'shared';
			}
			return 'saved';
		}
	}

	if (typeof globalThis.showSaveFilePicker === 'function') {
		try {
			const extension = fileName.slice(fileName.lastIndexOf('.'));
			const handle = await globalThis.showSaveFilePicker({
				suggestedName: fileName,
				types: [{ description: description || 'Renewly export', accept: { [mime]: [extension] } }],
			});
			const writable = await handle.createWritable();
			await writable.write(data);
			await writable.close();
			return 'saved';
		} catch (err) {
			if (err?.name === 'AbortError') return 'cancelled';
			// Fall through to a plain download when the picker is blocked.
		}
	}

	const blob = new Blob([data], { type: mime });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	link.rel = 'noopener';
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 4000);
	return 'downloaded';
}

async function exportData() {
	const fileName = `renewly-${todayIso()}.json`;
	const text = backup.serializeExport(
		backup.buildExport({
			settings: state.settings,
			groups: state.groups,
			paymentMethods: state.methods,
			subscriptions: state.subscriptions,
			goals: state.goals,
			transactions: state.transactions,
		})
	);
	const outcome = await saveFile({
		data: text,
		fileName,
		mime: 'application/json',
		description: 'Renewly JSON backup',
	});
	if (outcome === 'cancelled') return;
	state.flash = {
		type: 'ok',
		message:
			outcome === 'downloaded'
				? `Backup downloaded as ${fileName}`
				: `Backup ready — save ${fileName} from the share sheet`,
	};
	await render();
}

async function exportReport(format) {
	const iso = todayIso();
	const range = finance.rangeForPreset(state.filters.preset, iso, {
		from: state.filters.from,
		to: state.filters.to,
	});
	const built = report.buildReport({
		transactions: filterTransactions(range),
		methods: state.methods,
		goals: state.goals,
		from: range.from,
		to: range.to,
		today: iso,
		generatedAt: new Date().toISOString(),
	});
	if (!built.rows.length) {
		state.flash = { type: 'error', message: 'No transactions in this range to export.' };
		await render();
		return;
	}
	let data;
	let mime;
	let description;
	if (format === 'xlsx') {
		data = await report.toXlsx(built);
		mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
		description = 'Excel workbook';
	} else if (format === 'pdf') {
		data = report.toPdf(built);
		mime = 'application/pdf';
		description = 'PDF report';
	} else {
		data = report.toCsv(built);
		mime = 'text/csv';
		description = 'CSV file';
	}
	const fileName = report.reportFileName(format, built);
	const outcome = await saveFile({ data, fileName, mime, description });
	if (outcome === 'cancelled') return;
	state.flash = {
		type: 'ok',
		message:
			outcome === 'downloaded'
				? `Downloaded ${fileName} (${report.reportSummaryLine(built)})`
				: `Report ready — save ${fileName} from the share sheet`,
	};
	await render();
}

function importDialog() {
	return document.getElementById('import-dialog');
}

function showImportError(message) {
	const dialog = importDialog();
	const target = document.getElementById('import-error');
	if (target) {
		target.textContent = message;
		target.hidden = false;
		return;
	}
	state.flash = { type: 'error', message };
	render();
	if (dialog) openImportDialog();
}

function openImportDialog() {
	const dialog = importDialog();
	if (!dialog) return;
	const error = document.getElementById('import-error');
	if (error) {
		error.hidden = true;
		error.textContent = '';
	}
	const textarea = dialog.querySelector('[name="backupText"]');
	if (textarea) textarea.value = '';
	if (typeof dialog.showModal === 'function') dialog.showModal();
	else dialog.setAttribute('open', '');
}

function closeImportDialog() {
	const dialog = importDialog();
	if (!dialog) return;
	if (typeof dialog.close === 'function') dialog.close();
	else dialog.removeAttribute('open');
}

async function importBackupText(text) {
	const normalized = backup.normalizeBackup(backup.parseBackup(text));
	if (!confirm('Replace all data on this device with the imported backup?')) return;
	const result = await backup.applyBackup(state.db, normalized);
	closeImportDialog();
	state.chat = [];
	state.flash = {
		type: 'ok',
		message: `Imported ${result.imported} subscriptions, ${result.transactions} ledger entries, ${result.goals} goals, and ${result.paymentMethods} payment methods`,
	};
	await reload();
	await render();
}

async function clearData() {
	if (!confirm('Erase every subscription, expense, goal, payment method, and setting on this device?')) return;
	if (!confirm('This cannot be undone. Continue?')) return;
	await state.db.clear('subscriptions');
	await state.db.clear('paymentMethods');
	await state.db.clear('groups');
	await state.db.clear('transactions');
	await state.db.clear('goals');
	await state.db.clear('settings');
	state.chat = [];
	state.flash = { type: 'ok', message: 'All data erased' };
	await reload();
	await render();
}

async function deleteExpense(id) {
	const transaction = state.transactions.find((row) => Number(row.id) === Number(id));
	const isIncome = transaction?.type === 'income';
	const isTransfer = transaction?.type === 'transfer';
	if (!confirm(
		`Delete this ${isTransfer ? 'transfer' : isIncome ? 'income entry' : 'expense'}? ${
			isTransfer ? 'Both account balances will be recalculated.' : 'The card balance will be recalculated.'
		}`
	)) return;
	await store.deleteExpense(state.db, id);
	state.flash = {
		type: 'ok',
		message: isTransfer ? 'Transfer deleted' : isIncome ? 'Income deleted' : 'Expense deleted',
	};
	await reload();
	await render();
}

async function deleteGoal(id) {
	if (!confirm('Delete this goal? Transfers into it will be removed and the money returns to the source payment methods.')) return;
	await store.deleteGoal(state.db, id);
	state.flash = { type: 'ok', message: 'Goal deleted' };
	await reload();
	await render();
}

async function onSubmit(event) {
	const form = event.target.closest('form[data-form]');
	if (!form) return;
	event.preventDefault();
	const type = form.dataset.form;
	try {
		if (type === 'category') {
			await saveCategory(form);
			return;
		}
		if (type === 'subscription') {
			const input = subscriptionInput(form);
			const duplicate = store.findDuplicateSubscription(state.subscriptions, input);
			if (duplicate) {
				const route = parseRoute();
				state.formDraft = { route: routeKey(route), data: input, duplicate };
				await render();
				return;
			}
			state.formDraft = null;
			await store.saveSubscription(state.db, input);
			state.flash = { type: 'ok', message: 'Subscription saved' };
			await reload();
			if (state.notifyPermission === 'default') {
				await syncReminders({ request: true });
				state.notifyPermission = await notifications.permissionState();
			}
			if (location.hash === '#/subscriptions') await render();
			else location.hash = '#/subscriptions';
			return;
		}
		if (type === 'method') {
			const input = methodInput(form);
			if (!input.label) throw new Error('Choose a bank or e-wallet, or pick Other and type a name.');
			await store.savePaymentMethod(state.db, input);
			state.flash = { type: 'ok', message: 'Payment method saved' };
			await reload();
			await render();
			return;
		}
		if (type === 'expense') {
			const input = expenseInput(form);
			await store.saveExpense(state.db, input);
			closeDialog('expense-dialog');
			state.flash = {
				type: 'ok',
				message:
					input.type === 'transfer'
						? input.id ? 'Transfer updated' : 'Transfer saved'
						: input.type === 'income'
							? input.id ? 'Income updated' : 'Income added'
							: input.id ? 'Expense updated' : 'Expense added',
			};
			await reload();
			await render();
			return;
		}
		if (type === 'goal') {
			const input = goalInput(form);
			await store.saveGoal(state.db, input);
			closeDialog('goal-dialog');
			state.flash = { type: 'ok', message: input.id ? 'Goal updated' : 'Goal created' };
			await reload();
			await render();
			return;
		}
		if (type === 'transfer') {
			const input = transferInput(form);
			await store.saveGoalTransfer(state.db, input);
			closeDialog('transfer-dialog');
			state.flash = {
				type: 'ok',
				message: input.direction === 'from_goal' ? 'Money returned to the payment method' : 'Money moved into the goal',
			};
			await reload();
			await render();
			return;
		}
		if (type === 'import-accounts') {
			const fd = new FormData(form);
			const defaultChoice = fd.get('defaultMethodId');
			if (defaultChoice !== null) {
				state.importDefaultMethodId = readNumber(defaultChoice);
				state.importDefaultChosen = true;
			}
			const accounts = (state.importAccounts || []).map((account, index) => ({
				...account,
				selected: fd.get(`account-${index}`) === '1',
				name: String(fd.get(`name-${index}`) || '').trim() || account.label,
			}));
			const selected = accounts.filter((account) => account.selected);
			if (!selected.length && !state.importDefaultMethodId) {
				throw new Error('Select at least one account to add, choose a default account, or cancel the import.');
			}
			let created = [];
			let links = [];
			let methods = state.methods;
			if (selected.length) {
				({ created, links, methods } = await createImportAccounts(state.db, accounts, {
					today: todayIso(),
				}));
				state.methods = methods;
			}
			const fallbackLinks = state.importDefaultMethodId
				? accounts
						.filter((account) => !account.selected)
						.map((account) => ({
							sourceLabel: account.label,
							methodId: state.importDefaultMethodId,
						}))
				: [];
			const preview = state.importPreview;
			if (preview) {
				preview.rows = linkRowsToMethods(preview.rows, methods, state.transactions, [
					...links,
					...fallbackLinks,
				]);
				preview.rows = applyDefaultAccount(
					preview.rows,
					methods,
					state.importDefaultMethodId,
					state.transactions
				);
				refreshImportPreview(preview);
				state.importPreview = preview;
			}
			state.importAccounts = null;
			state.importOpen = true;
			state.flash = {
				type: 'ok',
				message: created.length
					? `Added ${created.map((method) => method.label).join(', ')}. Review the transactions next.`
					: 'Accounts linked. Review the transactions next.',
			};
			await reload();
			await render();
			return;
		}
		if (type === 'import-expenses') {
			const fd = new FormData(form);
			const defaultMethodId = readNumber(fd.get('defaultMethodId'));
			const rows = applyDefaultAccount(
				state.importPreview?.rows || [],
				state.methods,
				defaultMethodId,
				state.transactions
			);
			const result = await importRows(state.db, rows, {
				defaultMethodId,
				existing: state.transactions,
				today: todayIso(),
			});
			const importedParts = [];
			if (result.importedExpense) {
				importedParts.push(`${result.importedExpense} expense${result.importedExpense === 1 ? '' : 's'}`);
			}
			if (result.importedIncome) {
				importedParts.push(`${result.importedIncome} income entr${result.importedIncome === 1 ? 'y' : 'ies'}`);
			}
			if (result.importedTransfer) {
				importedParts.push(`${result.importedTransfer} transfer${result.importedTransfer === 1 ? '' : 's'}`);
			}
			state.importPreview = null;
			state.importOpen = false;
			state.flash = {
				type: result.imported ? 'ok' : 'error',
				message: result.imported
					? `Imported ${importedParts.join(' and ')}${
							result.skipped ? `; ${result.skipped} duplicate${result.skipped === 1 ? '' : 's'} skipped` : ''
						}${result.needsAccount ? `; ${result.needsAccount} transfer${result.needsAccount === 1 ? '' : 's'} need an account` : ''}${
							result.failed ? `; ${result.failed} failed` : ''
						}`
					: `No transactions imported${result.skipped ? `; ${result.skipped} duplicates skipped` : ''}${
							result.needsAccount ? `; ${result.needsAccount} transfer${result.needsAccount === 1 ? '' : 's'} need an account` : ''
						}${result.failed ? `; ${result.failed} failed` : ''}`,
			};
			await reload();
			await render();
			return;
		}
		if (type === 'import') {
			const fd = new FormData(form);
			const text = String(fd.get('backupText') || '').trim();
			if (!text) throw new Error('Choose a backup file or paste its JSON first.');
			const file = form.querySelector('#import-file')?.files?.[0];
			await importBackupText(file ? await file.text() : text);
			return;
		}
		if (type === 'group') {
			const fd = new FormData(form);
			await store.saveGroup(state.db, {
				id: form.dataset.id ? Number(form.dataset.id) : undefined,
				name: String(fd.get('name') || '').trim(),
			});
			state.flash = { type: 'ok', message: form.dataset.id ? 'Group renamed' : 'Group created' };
			await reload();
			await render();
			return;
		}
		if (type === 'settings') {
			const fd = new FormData(form);
			const days = String(fd.get('reminderDays') || '')
				.split(',')
				.map((part) => Number(part.trim()))
				.filter((number) => Number.isInteger(number) && number > 0 && number <= 365);
			await store.saveSettings(state.db, {
				timezone: String(fd.get('timezone') || '').trim() || 'Asia/Manila',
				reminderDays: days.length ? days : [7, 3, 1],
			});
			state.flash = { type: 'ok', message: 'Settings saved' };
			await reload();
			await render();
			return;
		}
		if (type === 'appearance') {
			const fd = new FormData(form);
			await store.saveSettings(state.db, {
				colorMode: String(fd.get('colorMode') || DEFAULT_APPEARANCE.colorMode),
				accent: String(fd.get('accent') || DEFAULT_APPEARANCE.accent),
				font: String(fd.get('font') || DEFAULT_APPEARANCE.font),
			});
			state.wallpaperDraft = null;
			state.flash = { type: 'ok', message: 'Appearance updated' };
			await reload();
			await render();
			return;
		}
		if (type === 'chat') {
			const fd = new FormData(form);
			const question = String(fd.get('message') || '').trim();
			if (!question) return;
			const context = {
				transactions: state.transactions,
				methods: state.methods,
				goals: state.goals,
				subscriptions: state.subscriptions,
				today: todayIso(),
				settings: state.settings,
				insights: buildInsights({
					transactions: state.transactions,
					methods: state.methods,
					goals: state.goals,
					subscriptions: state.subscriptions,
					today: todayIso(),
					settings: state.settings,
				}),
			};
			state.chat.push({ role: 'user', text: question });
			state.chat.push({ role: 'assistant', text: answerQuestion(question, context) });
			form.reset();
			await render();
			return;
		}
	} catch (err) {
		if (type === 'import') {
			showImportError(err?.message || 'Import failed');
			return;
		}
		if (dialogError(form, err?.message || 'Could not save')) return;
		state.flash = { type: 'error', message: err?.message || 'Could not save' };
		await render();
	}
}

async function onClick(event) {
	const trigger = event.target.closest('[data-action]');
	if (trigger) {
		const action = trigger.dataset.action;
		try {
			if (action === 'delete-sub') await deleteSubscription(Number(trigger.dataset.id));
			else if (action === 'delete-method') await deleteMethod(Number(trigger.dataset.id));
			else if (action === 'delete-group') await deleteGroup(Number(trigger.dataset.id));
			else if (action === 'export') await exportData();
			else if (action === 'import') openImportDialog();
			else if (action === 'close-import') closeImportDialog();
			else if (action === 'clear-data') await clearData();
			else if (action === 'new-expense') await newExpense();
			else if (action === 'new-income') await newExpense('income');
			else if (action === 'new-transfer') await newTransfer();
			else if (action === 'open-import') {
				state.importOpen = true;
				showDialog(document.getElementById('transaction-import-dialog'));
			}
			else if (action === 'close-transaction-import') {
				state.importOpen = false;
				closeDialog('transaction-import-dialog');
			}
			else if (action === 'close-import-accounts') {
				state.importAccounts = null;
				state.importPreview = null;
				state.importOpen = true;
				await render();
				showDialog(document.getElementById('transaction-import-dialog'));
			}
			else if (action === 'open-export') showDialog(document.getElementById('export-dialog'));
			else if (action === 'toggle-filters') {
				const sheet = document.getElementById('filters-sheet');
				if (sheet) {
					state.filtersOpen = sheet.hidden;
					sheet.hidden = !state.filtersOpen;
					trigger.setAttribute('aria-expanded', String(state.filtersOpen));
					if (state.filtersOpen) sheet.querySelector('select, input')?.focus();
				}
			}
			else if (action === 'close-export') closeDialog('export-dialog');
			else if (action === 'export-backup') {
				closeDialog('export-dialog');
				await exportData();
			}
			else if (action === 'discard-wallpaper') {
				state.wallpaperDraft = null;
				await render();
			}
			else if (action === 'apply-wallpaper') {
				const draft = state.wallpaperDraft;
				const style =
					draft?.analysis?.styles.find((entry) => entry.id === draft.styleId) ||
					draft?.analysis?.styles[0];
				if (!draft || !style) return;
				await store.saveSettings(state.db, {
					wallpaper: {
						image: draft.dataUrl,
						style: style.id,
						light: style.light,
						dark: style.dark,
					},
				});
				state.wallpaperDraft = null;
				state.flash = { type: 'ok', message: 'Wallpaper applied' };
				await reload();
				await render();
			}
			else if (action === 'remove-wallpaper') {
				await store.saveSettings(state.db, { wallpaper: null });
				state.wallpaperDraft = null;
				state.flash = { type: 'ok', message: 'Wallpaper removed' };
				await reload();
				await render();
			}
			else if (action === 'open-category') openCategoryDialog(trigger.closest('form'));
			else if (action === 'close-category') closeDialog('category-dialog');
			else if (action === 'pick-category') {
				categorySelected = String(trigger.dataset.key || '');
				setExpenseCategory(categoryTarget, categorySelected);
				closeDialog('category-dialog');
			}
			else if (action === 'new-category') showCategoryForm();
			else if (action === 'back-to-categories') showCategoryPicker();
			else if (action === 'scan-receipt') {
				document.getElementById('expense-scan-file')?.click();
			}
			else if (action === 'edit-expense') openExpenseDialog(Number(trigger.dataset.id));
			else if (action === 'delete-expense') await deleteExpense(Number(trigger.dataset.id));
			else if (action === 'close-expense') {
				cancelExpenseScan();
				closeDialog('expense-dialog');
			}
			else if (action === 'new-goal') await newGoal();
			else if (action === 'edit-goal') openGoalDialog(Number(trigger.dataset.id));
			else if (action === 'delete-goal') await deleteGoal(Number(trigger.dataset.id));
			else if (action === 'close-goal') closeDialog('goal-dialog');
			else if (action === 'transfer-goal') openTransferDialog(Number(trigger.dataset.id), 'to_goal');
			else if (action === 'withdraw-goal') openTransferDialog(Number(trigger.dataset.id), 'from_goal');
			else if (action === 'close-transfer') closeDialog('transfer-dialog');
			else if (action === 'clear-import') {
				state.importPreview = null;
				state.flash = null;
				await render();
			} else if (action === 'recategorize-import') {
				if (state.importPreview) {
					const rows = recategorizeRows(state.importPreview.rows);
					state.importPreview = {
						...state.importPreview,
						rows,
						analysis: analyzeRows(rows),
					};
					state.flash = { type: 'ok', message: 'Categories re-run through the local analyst' };
					await render();
				}
			} else if (action === 'export-report') {
				closeDialog('export-dialog');
				await exportReport(trigger.dataset.format || 'csv');
			}
			else if (action === 'enable-notifications') {
				state.notifyPermission = await notifications.requestPermission();
				if (state.notifyPermission === 'granted') await syncReminders({ request: true });
				state.flash = {
					type: state.notifyPermission === 'granted' ? 'ok' : 'error',
					message:
						state.notifyPermission === 'granted'
							? notifications.isNativeNotifications()
								? 'Notifications enabled — reminders are scheduled on this device'
								: 'Notifications enabled'
							: 'Notifications were not granted',
				};
				await render();
			}
		} catch (err) {
			state.flash = { type: 'error', message: err?.message || 'Action failed' };
			await render();
		}
		return;
	}
	const prompt = event.target.closest('[data-chat-prompt]');
	if (prompt) {
		const form = document.querySelector('form[data-form="chat"]');
		if (form) form.elements.message.value = prompt.dataset.chatPrompt;
		if (form) form.requestSubmit();
		return;
	}
	const chip = event.target.closest('[data-catalog-filter]');
	if (chip) {
		for (const other of app.querySelectorAll('[data-catalog-filter]')) other.classList.remove('on');
		chip.classList.add('on');
		filterCatalog();
		return;
	}
	const groupChip = event.target.closest('[data-group-filter]');
	if (groupChip) {
		state.groupFilter = groupChip.dataset.groupFilter;
		await render();
	}
}

function filterExpenseDom() {
	const list = document.getElementById('expense-list');
	if (!list) return;
	const query = state.filters.query.trim().toLowerCase();
	let count = 0;
	let total = 0;
	let incomeCount = 0;
	let incomeTotal = 0;
	let transferCount = 0;
	let transferTotal = 0;
	for (const row of list.querySelectorAll('[data-txn]')) {
		const matchType = !state.filters.type || row.dataset.type === state.filters.type;
		const matchCategory =
			!state.filters.category
			|| (row.dataset.type !== 'expense' && row.dataset.type !== 'income')
			|| row.dataset.category === state.filters.category;
		const matchMethod =
			!state.filters.methodId || row.dataset.method === String(state.filters.methodId);
		const matchQuery = !query || row.dataset.search.includes(query);
		const visible = matchType && matchCategory && matchMethod && matchQuery;
		row.hidden = !visible;
		if (visible) {
			if (row.dataset.type === 'expense') {
				count += 1;
				total += Number(row.dataset.expenseAmount) || 0;
			} else if (row.dataset.type === 'income') {
				incomeCount += 1;
				incomeTotal += Number(row.dataset.incomeAmount) || 0;
			} else if (row.dataset.type === 'transfer') {
				transferCount += 1;
				transferTotal += Number(row.dataset.transferAmount) || 0;
			}
		}
	}
	for (const group of list.querySelectorAll('[data-date-group]')) {
		group.hidden = ![...group.querySelectorAll('[data-txn]')].some((row) => !row.hidden);
	}
	const countTarget = document.querySelector('[data-expense-count]');
	const totalTarget = document.querySelector('[data-expense-total]');
	const incomeCountTarget = document.querySelector('[data-income-count]');
	const incomeTotalTarget = document.querySelector('[data-income-total]');
	const transferCountTarget = document.querySelector('[data-transfer-count]');
	const transferTotalTarget = document.querySelector('[data-transfer-total]');
	const netTarget = document.querySelector('[data-net-total]');
	if (countTarget) countTarget.textContent = String(count);
	if (totalTarget) totalTarget.textContent = formatMoney(total, 'PHP');
	if (incomeCountTarget) incomeCountTarget.textContent = String(incomeCount);
	if (incomeTotalTarget) incomeTotalTarget.textContent = formatMoney(incomeTotal, 'PHP');
	if (transferCountTarget) transferCountTarget.textContent = String(transferCount);
	if (transferTotalTarget) transferTotalTarget.textContent = formatMoney(transferTotal, 'PHP');
	if (netTarget) netTarget.textContent = formatMoney(incomeTotal - total, 'PHP');
}

async function pickWallpaper(file) {
	try {
		const prepared = await prepareWallpaper(file);
		state.wallpaperDraft = {
			dataUrl: prepared.dataUrl,
			analysis: prepared.analysis,
			styleId: 'neutral',
		};
		state.flash = null;
	} catch (err) {
		state.flash = { type: 'error', message: err?.message || 'This image could not be used.' };
	}
	await render();
}

async function onChange(event) {
	const target = event.target;
	if (target.matches('[data-mode-choice]')) {
		state.settings.colorMode = target.value;
		applyAppearance(state.settings);
		for (const card of document.querySelectorAll('[data-mode-card]')) {
			card.classList.toggle('is-active', card.dataset.modeCard === target.value);
		}
		const resolved = document.querySelector('[data-mode-resolved]');
		if (resolved) {
			resolved.textContent =
				target.value === 'system'
					? `System is currently ${window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'}.`
					: 'This stays fixed whatever the phone does.';
		}
		return;
	}
	if (target.matches('[data-accent-choice]')) {
		state.settings.accent = target.value;
		applyAppearance(state.settings);
		for (const swatch of document.querySelectorAll('[data-accent-swatch]')) {
			swatch.classList.toggle('is-active', swatch.dataset.accentSwatch === target.value);
		}
		return;
	}
	if (target.matches('[data-font-choice]')) {
		state.settings.font = target.value;
		applyAppearance(state.settings);
		for (const card of document.querySelectorAll('[data-font-card]')) {
			card.classList.toggle('is-active', card.dataset.fontCard === target.value);
		}
		return;
	}
	if (target.id === 'wallpaper-file' && target.files?.[0]) {
		const file = target.files[0];
		target.value = '';
		await pickWallpaper(file);
		return;
	}
	if (target.matches('[data-wallpaper-style]')) {
		if (state.wallpaperDraft) {
			state.wallpaperDraft.styleId = target.value;
			await render();
		}
		return;
	}
	if (target.id === 'import-file' && target.files?.[0]) {
		const file = target.files[0];
		try {
			await importBackupText(await file.text());
		} catch (err) {
			showImportError(err?.message || 'Import failed');
		} finally {
			target.value = '';
		}
		return;
	}
	if (target.id === 'expense-import-file' && target.files?.[0]) {
		const file = target.files[0];
		target.value = '';
		await handleImportFile(file);
		return;
	}
	if (target.id === 'expense-scan-file' && target.files?.[0]) {
		const file = target.files[0];
		target.value = '';
		await handleScanFile(file);
		return;
	}

	if (target.matches('[data-expense-preset]')) {
		state.filters.preset = target.value;
		await render();
		return;
	}
	if (target.matches('[data-expense-from]')) {
		state.filters.preset = 'custom';
		state.filters.from = target.value;
		await render();
		return;
	}
	if (target.matches('[data-expense-to]')) {
		state.filters.preset = 'custom';
		state.filters.to = target.value;
		await render();
		return;
	}
	if (target.matches('#transaction-import-dialog select[name="defaultMethodId"]')) {
		state.importDefaultMethodId = readNumber(target.value);
		state.importDefaultChosen = true;
		const preview = state.importPreview;
		if (preview) {
			preview.rows = applyDefaultAccount(
				preview.rows,
				state.methods,
				state.importDefaultMethodId,
				state.transactions
			);
			refreshImportPreview(preview);
		}
		await render();
		return;
	}
	if (target.matches('[data-import-type]')) {
		const preview = state.importPreview;
		const index = Number(target.dataset.index);
		if (preview?.rows?.[index]) {
			const type = target.value === 'income'
				? 'income'
				: target.value === 'transfer'
					? 'transfer'
					: 'expense';
			const row = preview.rows[index];
			const fallbackTransfer = state.methods.find(
				(method) => String(method.id) !== String(row.paymentMethodId ?? '')
			)?.id ?? null;
			preview.rows[index] = {
				...row,
				type,
				category: type === 'income'
					? 'income'
					: type === 'transfer'
						? 'other'
						: row.category === 'income' ? 'other' : row.category,
				duplicate: false,
				direction: type === 'transfer' ? row.direction || 'out' : null,
				transferMethodId: type === 'transfer'
					? row.transferMethodId ?? fallbackTransfer
					: null,
			};
			refreshImportPreview(preview);
			await render();
		}
		return;
	}
	if (target.matches('[data-import-transfer-source]')) {
		const preview = state.importPreview;
		const index = Number(target.dataset.index);
		if (preview?.rows?.[index]) {
			const row = preview.rows[index];
			const sourceId = target.value ? Number(target.value) : null;
			preview.rows[index] = {
				...row,
				paymentMethodId: sourceId,
				usesDefault: sourceId === null,
				transferMethodId:
					sourceId !== null && String(row.transferMethodId) === String(sourceId)
						? null
						: row.transferMethodId,
				duplicate: false,
			};
			refreshImportPreview(preview);
			await render();
		}
		return;
	}
	if (target.matches('[data-import-transfer]')) {
		const preview = state.importPreview;
		const index = Number(target.dataset.index);
		if (preview?.rows?.[index]) {
			preview.rows[index] = {
				...preview.rows[index],
				transferMethodId: target.value ? Number(target.value) : null,
				duplicate: false,
			};
			refreshImportPreview(preview);
			await render();
		}
		return;
	}
	if (target.matches('[data-expense-type-filter]')) {
		state.filters.type = target.value;
		filterExpenseDom();
		return;
	}
	if (target.matches('[data-expense-category]')) {
		state.filters.category = target.value;
		filterExpenseDom();
		return;
	}
	if (target.matches('[data-expense-method]')) {
		state.filters.methodId = target.value;
		filterExpenseDom();
		return;
	}
	if (target.matches('[data-import-account-toggle]')) {
		const item = target.closest('.import-account-item');
		const input = item?.querySelector('[data-import-account-name]');
		if (input) input.disabled = !target.checked;
		return;
	}
	if (target.matches('[data-expense-type]')) {
		syncExpenseDialogType(target.closest('form'));
		return;
	}
	if (target.matches('[data-transfer-goal]')) {
		const form = target.closest('form');
		if (form?.elements.goalId) form.elements.goalId.value = target.value;
		return;
	}

	const form = target.closest('form');
	if (!form) return;
	if (target.matches('[data-method-kind]')) {
		const providerSelect = form.querySelector('[data-method-provider]');
		if (providerSelect) {
			providerSelect.innerHTML = views.providerOptions(target.value, '');
			views.refreshSelect(providerSelect);
		}
		const networkField = form.querySelector('[data-network-field]');
		if (networkField) networkField.hidden = target.value !== 'card';
		const instrumentSelect = form.querySelector('[name="instrument"]');
		if (instrumentSelect) {
			instrumentSelect.value = instrumentFor(target.value);
			views.refreshSelect(instrumentSelect);
		}
		const customWrap = form.querySelector('[data-custom-method-label]');
		if (customWrap) {
			customWrap.hidden = true;
			const customInput = customWrap.querySelector('input');
			if (customInput) customInput.value = '';
		}
		return;
	}
	if (target.matches('[data-method-provider]')) {
		const customWrap = form.querySelector('[data-custom-method-label]');
		if (customWrap) {
			customWrap.hidden = target.value !== CUSTOM_PROVIDER;
			if (!customWrap.hidden) customWrap.querySelector('input')?.focus();
		}
		return;
	}
	if (target.matches('[data-platform]')) {
		const platform = findPlatform(state.catalog, target.value);
		const planSelect = form.querySelector('[data-plan]');
		if (!platform) {
			planSelect.innerHTML = '<option value="">Manual / no catalog plan</option>';
			planSelect.disabled = true;
			views.refreshSelect(planSelect);
			return;
		}
		planSelect.disabled = false;
		planSelect.innerHTML =
			'<option value="">Manual / no catalog plan</option>'
			+ platform.plans
				.map(
					(plan) =>
						`<option value="${views.esc(plan.id)}">${views.esc(plan.name)} — ${views.esc(
							formatMoney(plan.amountCents, plan.currency)
						)} ${views.esc(plan.cadence)}</option>`
				)
				.join('');
		views.refreshSelect(planSelect);
		const nameInput = form.querySelector('[name="merchantName"]');
		const planNameInput = form.querySelector('[name="planName"]');
		const amountInput = form.querySelector('[name="amount"]');
		if (nameInput) nameInput.value = platform.name;
		if (planNameInput) planNameInput.value = '';
		if (amountInput) amountInput.value = '';
		return;
	}
	if (target.matches('[data-plan]')) {
		const platformKey = form.querySelector('[data-platform]')?.value;
		const platform = findPlatform(state.catalog, platformKey);
		const plan = findPlan(platform, target.value);
		if (!plan) return;
		const planName = form.querySelector('[name="planName"]');
		const amount = form.querySelector('[name="amount"]');
		const cadence = form.querySelector('[name="cadence"]');
		if (planName) planName.value = plan.name;
		if (amount) amount.value = (plan.amountCents / 100).toFixed(2);
		if (cadence) cadence.value = plan.cadence;
		return;
	}
	if (target.matches('[data-kind]')) {
		const oneTime = target.value === 'one_time';
		const wrap = form.querySelector('[data-cadence-wrap]');
		const cadence = form.querySelector('[name="cadence"]');
		const label = form.querySelector('[data-date-label]');
		if (wrap) wrap.hidden = oneTime;
		if (cadence) cadence.disabled = oneTime;
		if (label) label.textContent = oneTime ? 'Expires on' : 'Next renewal';
		return;
	}
	if (target.matches('[name="cadence"]')) {
		const custom = form.querySelector('[data-custom-wrap]');
		if (custom) custom.hidden = target.value !== 'custom';
	}
}

function onInput(event) {
	if (event.target.matches('[data-catalog-search]')) {
		filterCatalog();
		return;
	}
	if (event.target.matches('[data-expense-search]')) {
		state.filters.query = event.target.value;
		filterExpenseDom();
	}
}

async function deleteSubscription(id) {
	if (!confirm('Delete this subscription?')) return;
	await store.deleteSubscription(state.db, id);
	state.flash = { type: 'ok', message: 'Subscription deleted' };
	await reload();
	if (parseRoute().name === 'edit') location.hash = '#/subscriptions';
	else await render();
}

async function deleteMethod(id) {
	if (!confirm('Delete this payment method? Its card, interest history, and transfers to or from it will be removed; other logged spending stays in the ledger.')) return;
	await store.deletePaymentMethod(state.db, id);
	state.flash = { type: 'ok', message: 'Payment method deleted' };
	await reload();
	await render();
}

async function deleteGroup(id) {
	if (!confirm('Delete this group? Its subscriptions will move to Ungrouped.')) return;
	await store.deleteGroup(state.db, id);
	state.flash = { type: 'ok', message: 'Group deleted' };
	await reload();
	await render();
}

async function boot() {
	try {
		state.db = await openDb();
	} catch (err) {
		app.innerHTML = `<section class="panel"><h1>Storage unavailable</h1><p class="muted">Renewly needs IndexedDB. Turn off private browsing or free up storage and reload.</p><p class="tiny muted">${views.esc(
			err?.message || String(err)
		)}</p></section>`;
		return;
	}
	try {
		state.catalog = await loadCatalog();
	} catch {
		state.catalog = null;
	}
	await reload();
	state.notifyPermission = await notifications.permissionState();
	if (
		notifications.isNativeNotifications()
		&& state.notifyPermission === 'default'
		&& state.subscriptions.length
	) {
		await syncReminders({ request: true });
		state.notifyPermission = await notifications.permissionState();
	}
	await notifications.listenForNotificationTaps((id) => {
		if (Number.isInteger(id) && id > 0) location.hash = `#/edit/${id}`;
	});
	await render();
	addEventListener('hashchange', () => {
		state.formDraft = null;
		render();
	});
	document.addEventListener('click', onClick);
	document.addEventListener('submit', onSubmit);
	document.addEventListener('change', onChange);
	document.addEventListener('input', onInput);
	// Escape and the system back button close the dialog without the close
	// button, so cancel any in-flight scan here as well.
	document.addEventListener(
		'close',
		(event) => {
			if (event.target?.id === 'expense-dialog') cancelExpenseScan();
		},
		true
	);
	document.addEventListener('dragover', (event) => {
		if (event.target.closest('.dropzone')) event.preventDefault();
	});
	document.addEventListener('drop', (event) => {
		const zone = event.target.closest('.dropzone');
		if (!zone) return;
		event.preventDefault();
		const file = event.dataTransfer?.files?.[0];
		if (file) handleImportFile(file);
	});
	if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
		navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(() => {});
	}
}

boot();
