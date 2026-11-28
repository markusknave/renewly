// Home: what you have, what you spent, and what renews next. Deliberately
// small — everything else lives one tap away in Activity, Cards, Plan, or More.

import { formatMoney } from '../lib/dates.js';
import { cardThemeFor } from '../lib/cardThemes.js';
import { esc, icon, relative } from './shared.js';

function longDate(iso) {
	if (!iso) return '';
	const date = new Date(`${iso}T00:00:00Z`);
	if (Number.isNaN(date.getTime())) return '';
	return new Intl.DateTimeFormat('en-GB', {
		timeZone: 'UTC',
		weekday: 'long',
		day: 'numeric',
		month: 'long',
	}).format(date);
}

function methodMark(method) {
	const theme = cardThemeFor(method.label, method.kind, method.network, method.instrument);
	const letter = String(theme.issuer || method.label || '?').trim().charAt(0).toUpperCase() || '?';
	return `<span class="row-mark" style="--mark:${esc(theme.c1)};--mark-ink:${esc(theme.ink)}" aria-hidden="true">${esc(
		letter
	)}</span>`;
}

function methodMeta(method) {
	const kind = method.kind === 'credit' ? 'Credit line' : method.kind === 'ewallet' ? 'E-wallet' : method.kind === 'cash' ? 'Cash' : 'Account';
	if (method.last4) return `•••• ${esc(method.last4)}`;
	if (method.interestRate) return `${esc(String(method.interestRate))}% a year`;
	return esc(kind);
}

function accountRows(methods, snapshots) {
	return methods
		.map((method) => {
			const snapshot = snapshots.find((row) => Number(row.method?.id ?? row.id) === Number(method.id));
			return `<div class="list-row">
				${methodMark(method)}
				<span class="row-main"><strong class="row-title">${esc(method.label)}</strong><span class="row-meta">${methodMeta(
					method
				)}</span></span>
				<span class="row-amount">${esc(formatMoney(snapshot?.totalCents ?? 0, 'PHP'))}</span>
			</div>`;
		})
		.join('');
}

function renewalRows(summary, today) {
	const rows = [...summary.overdue, ...summary.dueSoon].slice(0, 3);
	if (!rows.length) return '<p class="empty-line">Nothing due in the next few days.</p>';
	return rows
		.map((subscription) => {
			const day = subscription.nextRenewalDate ? subscription.nextRenewalDate.slice(8, 10) : '—';
			const overdue = subscription.nextRenewalDate && subscription.nextRenewalDate < today;
			const soon = relative(subscription.nextRenewalDate, today);
			const imminent = overdue || soon === 'today' || soon === 'tomorrow';
			return `<div class="list-row">
				<span class="day-chip" aria-hidden="true">${esc(day)}</span>
				<span class="row-main">
					<strong class="row-title">${esc(subscription.merchantName)}</strong>
					<span class="badge ${imminent ? 'badge-warning' : ''}">${esc(
						overdue ? `Overdue · ${soon}` : soon.charAt(0).toUpperCase() + soon.slice(1)
					)}</span>
				</span>
				<span class="row-amount">${esc(formatMoney(subscription.amountCents, subscription.currency || 'PHP'))}</span>
			</div>`;
		})
		.join('');
}

function dueWindowAmount(summary) {
	return [...summary.overdue, ...summary.dueSoon].reduce((sum, row) => sum + row.amountCents, 0);
}

export function homeView({
	today,
	settings = {},
	methods = [],
	snapshots = [],
	totalCents = 0,
	month,
	subscriptionSummary,
	greeting = 'Your money',
}) {
	const summary = subscriptionSummary || { overdue: [], dueSoon: [], dueSoonCount: 0, overdueCount: 0 };
	const dueCount = (summary.dueSoonCount || 0) + (summary.overdueCount || 0);
	const monthName = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' }).format(
		new Date(`${today}T00:00:00Z`)
	);
	const windowDays = Math.max(1, ...(Array.isArray(settings.reminderDays) && settings.reminderDays.length ? settings.reminderDays : [7]));
	const accounts = methods.length
		? `<div class="card-list">${accountRows(methods, snapshots)}</div>`
		: `<div class="card-list card-list-empty">
				<p class="row-title">No accounts yet</p>
				<p class="row-meta">Add a bank, card, e-wallet, or credit line with its current balance.</p>
				<a class="btn btn-secondary" href="#/cards">Add an account</a>
			</div>`;

	return `<div class="page-head home-head">
		<div>
			<p class="meta">${esc(longDate(today))}</p>
			<h1>Overview</h1>
		</div>
		<div class="page-head-actions">
			<a class="icon-btn" href="#/expenses" aria-label="Search transactions">${icon('search')}</a>
		</div>
	</div>

	<section class="overview">
		<p class="balance">${esc(formatMoney(totalCents, 'PHP'))}</p>
		<p class="balance-note">available across ${methods.length} ${methods.length === 1 ? 'account' : 'accounts'}</p>
	</section>

	<section class="stat-grid">
		<div class="stat-tile">
			<span class="scan-label">Spent · ${esc(monthName)}</span>
			<span class="stat-value">${esc(formatMoney(month.expenseCents, 'PHP'))}</span>
			<span class="stat-caption">${month.count} ${month.count === 1 ? 'expense' : 'expenses'} this month</span>
		</div>
		<div class="stat-tile">
			<span class="scan-label">Due · ${windowDays} days</span>
			<span class="stat-value">${esc(formatMoney(dueWindowAmount(summary), 'PHP'))}</span>
			<span class="stat-caption">${dueCount} ${dueCount === 1 ? 'renewal' : 'renewals'}</span>
		</div>
	</section>

	<section class="section-block">
		<div class="section-head">
			<h2 class="section-title">Accounts</h2>
			<a class="link" href="#/cards">Manage</a>
		</div>
		${accounts}
	</section>

	<section class="section-block">
		<div class="section-head">
			<h2 class="section-title">Renews next</h2>
			<a class="link" href="#/subscriptions">Plan</a>
		</div>
		<div class="card-list">${renewalRows(summary, today)}</div>
	</section>

	<p class="hint">${esc(greeting)}. Everything stays on this device.</p>`;
}
