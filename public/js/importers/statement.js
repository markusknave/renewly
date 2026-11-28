// Bank-statement reader for selectable PDF text and statement photos.
//
// Statements print one transaction per dated line, usually with a running
// balance in the last column. When that balance moves between rows, the move
// says whether the transaction was money in or out, and it exposes misread
// digits: the amount must match the balance change. Statements without a
// balance fall back to CR/DR markers and description keywords.
//
// Output is a table with Date/Description/Debit/Credit columns so the shared
// import mapper (importers/table.js) keeps owning categories, accounts,
// duplicates, and transfers.

import { parseNumericAmount } from '../lib/dates.js';

const MONTH_NAME =
	'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MONTHS = {
	jan: 1,
	feb: 2,
	mar: 3,
	apr: 4,
	may: 5,
	jun: 6,
	jul: 7,
	aug: 8,
	sep: 9,
	oct: 10,
	nov: 11,
	dec: 12,
};

// A money token: optional sign, optional parentheses, optional currency, and
// exactly two decimals. Reference numbers and dates have no decimals, so they
// never match. A trailing CR/DR carries the direction some banks print.
const AMOUNT_PATTERN =
	/(?:(?<sign>[-−–])\s*)?(?:\(\s*)?(?:(?:₱|\bPHP)\s*)?(?<whole>\d{1,3}(?:,\d{3})+|\d+)\.(?<cents>\d{2})(?<closing>\s*\))?(?:\s*(?<marker>CR|DR)\b)?/gi;

const FURNITURE =
	/^(?:page\s+\d|=?\s*page\b|statement\s+(?:of\s+account|period)|account\s+(?:number|name|no\.?)|member|branch|period\s+(?:covered|coverage|from)|currency|requested\s+date|printed\s+by|preferred\s+nickname|total\s+(?:debits|credits|number|amount|transactions)|(?:beginning|opening|ending|closing|previous|new|available)\s+balance|balance\s+(?:brought|carried)\s+forward|brought\s+forward|carried\s+forward|as\s+of|subtotal|grand\s+total|transaction\s+summary)\b/i;

const OPENING = /\b(?:beginning|opening|previous)\s+balance\b|\b(?:balance\s+)?brought\s+forward\b/i;
const CLOSING = /\b(?:ending|closing|new)\s+balance\b|\b(?:balance\s+)?carried\s+forward\b/i;

const STRONG_CREDIT =
	/\b(?:received|receiving|deposits?|deposited|refunds?|salary|payroll|interest\s+earned|reversal|credited)\b/i;
const STRONG_DEBIT =
	/\b(?:sent|sending|withdraw(?:al|als|n|als)?|check\s+(?:issued|encashment)|service\s+charge|purchases?|atm\s+withdrawal)\b/i;
const WEAK_CREDIT = /\b(?:credit|incoming|inward|from)\b/i;
const WEAK_DEBIT = /\b(?:debit|charge|fee|fees|payment|instapay|pesonet|to)\b/i;

const HEADER_BALANCE = /\b(?:running\s+)?balance\b/i;
const HEADER_DEBIT = /\b(?:debit|withdrawals?)\b/i;
const HEADER_CREDIT = /\b(?:credit|deposits?)\b/i;
const TOTAL_LINE = /^(?:total|totals|subtotal|grand\s+total)\b/i;
const RANGE_LINE = /^\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\s*[-–—]\s*\d{1,2}[/.]\d{1,2}[/.]\d{2,4}$/;
const HEADER_CELL =
	/^(?:description|debit|credit|balance|date|time|check\s*(?:no\.?|number)|reference\s*(?:no\.?|number)|particulars|running\s+balance|transaction\s+date|amount|debit\s+amount|credit\s+amount|dr|cr)$/i;

function balanceKindOf(text) {
	const value = String(text || '');
	if (!value) return null;
	if (OPENING.test(value)) return 'opening';
	if (CLOSING.test(value)) return 'closing';
	return null;
}

function pad(value) {
	return String(value).padStart(2, '0');
}

function isoFromParts(year, month, day) {
	if (!(year >= 1900 && year <= 2200)) return null;
	if (!(month >= 1 && month <= 12) || !(day >= 1 && day <= 31)) return null;
	const date = new Date(Date.UTC(year, month - 1, day));
	if (
		date.getUTCFullYear() !== year ||
		date.getUTCMonth() !== month - 1 ||
		date.getUTCDate() !== day
	) {
		return null;
	}
	return `${year}-${pad(month)}-${pad(day)}`;
}

function finishDate(year, month, day, rest) {
	const iso = isoFromParts(year, month, day);
	if (!iso) return null;
	const trimmed = String(rest || '').replace(
		/^\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?/i,
		''
	);
	return { iso, rest: trimmed.trim() };
}

// Reads a date that starts the line. Month-first is the Philippine default;
// a first component above 12 flips the order, matching lib/dates.js.
function readDatePrefix(line) {
	const source = String(line || '').trimStart();
	let match = source.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?![\d/])/);
	if (match) {
		return finishDate(Number(match[1]), Number(match[2]), Number(match[3]), source.slice(match[0].length));
	}

	match = source.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2}|\d{4})(?![\d/])/);
	if (match) {
		let month = Number(match[1]);
		let day = Number(match[2]);
		let year = Number(match[3]);
		if (year < 100) year += 2000;
		if (month > 12 && day <= 12) {
			month = Number(match[2]);
			day = Number(match[1]);
		}
		return finishDate(year, month, day, source.slice(match[0].length));
	}

	match = source.match(
		new RegExp(`^(${MONTH_NAME})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{2}|\\d{4})\\b`, 'i')
	);
	if (match) {
		const month = MONTHS[match[1].slice(0, 3).toLowerCase()];
		let year = Number(match[3]);
		if (year < 100) year += 2000;
		return finishDate(year, month, Number(match[2]), source.slice(match[0].length));
	}

	match = source.match(
		new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_NAME})\\.?,?\\s+(\\d{2}|\\d{4})\\b`, 'i')
	);
	if (match) {
		const month = MONTHS[match[2].slice(0, 3).toLowerCase()];
		let year = Number(match[3]);
		if (year < 100) year += 2000;
		return finishDate(year, month, Number(match[1]), source.slice(match[0].length));
	}

	return null;
}

export function scanStatementAmounts(text) {
	const source = String(text || '');
	const amounts = [];
	AMOUNT_PATTERN.lastIndex = 0;
	let match;
	while ((match = AMOUNT_PATTERN.exec(source))) {
		const start = match.index;
		const end = start + match[0].length;
		const before = source[start - 1] || '';
		const after = source[end] || '';
		// Reject digits that are part of a longer number: 1,234.567, 12.34.56.
		if (/[\d.,/]/.test(before) || /[\d.,]/.test(after)) {
			AMOUNT_PATTERN.lastIndex = end;
			continue;
		}
		const cents = parseNumericAmount(`${match.groups.whole}.${match.groups.cents}`);
		if (cents === null) continue;
		const negative = Boolean(match.groups.sign) || Boolean(match.groups.closing);
		const marker = String(match.groups.marker || '').toUpperCase();
		amounts.push({
			cents,
			signed: negative ? -cents : cents,
			debit: negative || marker === 'DR',
			credit: marker === 'CR',
			start,
			end,
		});
	}
	return amounts;
}

function isHeaderLine(line) {
	const text = String(line || '');
	if (!text || readDatePrefix(text)) return false;
	const hasBalance = HEADER_BALANCE.test(text);
	const hasDebit = HEADER_DEBIT.test(text);
	const hasCredit = HEADER_CREDIT.test(text);
	return hasBalance || (hasDebit && hasCredit);
}

function isStatementHeader(line) {
	const text = String(line || '');
	return HEADER_BALANCE.test(text) || (HEADER_DEBIT.test(text) && HEADER_CREDIT.test(text));
}

function descriptionFrom(line, amounts) {
	let rest = String(line || '');
	for (const amount of amounts.slice().sort((a, b) => b.start - a.start)) {
		rest = `${rest.slice(0, amount.start)} ${rest.slice(amount.end)}`;
	}
	return stripReferences(rest)
		.replace(/\s+/g, ' ')
		.replace(/^[\s\-–—:|#]+|[\s\-–—:|#]+$/g, '')
		.trim();
}

// OCR places adjacent cells on separate lines, so reference codes land in the
// description. Long digit/letter codes are not merchant names.
const REFERENCE_CODE = /\b(?=[A-Z0-9-]{8,}\b)(?=[A-Z0-9-]*\d)[A-Z0-9-]{8,}\b/gi;

function stripReferences(text) {
	return String(text || '').replace(REFERENCE_CODE, ' ');
}

function directionFromText(description) {
	const text = String(description || '');
	if (STRONG_CREDIT.test(text) && !STRONG_DEBIT.test(text)) return 'credit';
	if (STRONG_DEBIT.test(text) && !STRONG_CREDIT.test(text)) return 'debit';
	if (STRONG_CREDIT.test(text) && STRONG_DEBIT.test(text)) {
		const credit = text.search(STRONG_CREDIT);
		const debit = text.search(STRONG_DEBIT);
		return credit < debit ? 'credit' : 'debit';
	}
	if (WEAK_CREDIT.test(text) && !WEAK_DEBIT.test(text)) return 'credit';
	if (WEAK_DEBIT.test(text) && !WEAK_CREDIT.test(text)) return 'debit';
	return null;
}

function pickFromRow(values, description) {
	const positive = (values || []).filter((value) => value && value.cents > 0);
	if (!positive.length) return null;
	const markedCredit = positive.find((value) => value.credit);
	if (markedCredit) return { cents: markedCredit.cents, direction: 'credit' };
	const markedDebit = positive.find((value) => value.debit);
	if (markedDebit) return { cents: markedDebit.cents, direction: 'debit' };
	const text = directionFromText(description);
	return { cents: positive[0].cents, direction: text || 'debit', guessed: !text };
}

function lastBalanceCents(row) {
	if (!row || row.amounts.length < 2) return null;
	return row.amounts[row.amounts.length - 1].signed;
}

function moneyString(cents) {
	return (Math.abs(Number(cents) || 0) / 100).toFixed(2);
}

function cleanLines(input) {
	const source = Array.isArray(input) ? input.join('\n') : String(input || '');
	return source
		.replace(/\r/g, '\n')
		.split('\n')
		.map((line) => line.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim())
		.filter(Boolean);
}

/**
 * Reads statement text into import rows.
 *
 * @param {string|string[]} input Raw text, or the lines from a PDF extractor.
 * @returns {{
 *   table: string[][],
 *   rows: Array<{date:string, description:string, direction:string, amountCents:number}>,
 *   usable: boolean,
 *   headerStatement: boolean,
 *   balanceConfirmed: boolean,
 *   order: 'asc'|'desc',
 *   openingCents: number|null,
 *   closingCents: number|null,
 *   mismatches: number,
 *   warnings: string[]
 * }}
 */
export function parseStatementLines(input) {
	const lines = cleanLines(input);
	let rows = [];
	const warnings = [];
	let headerStatement = false;
	let openingCents = null;
	let closingCents = null;
	let unreadable = 0;

	let suppressed = false;
	let pendingBalance = null;

	const captureBalance = (kind, cents) => {
		if (!Number.isFinite(cents)) return;
		if (kind === 'opening') {
			if (openingCents === null) openingCents = cents;
		} else if (closingCents === null) {
			closingCents = cents;
		}
	};

	for (const line of lines) {
		if (RANGE_LINE.test(line.trim())) continue;
		const dated = readDatePrefix(line);
		const rest = dated ? dated.rest : line;
		const kind = balanceKindOf(rest);

		if (kind) {
			const amounts = scanStatementAmounts(rest);
			if (dated) {
				// Some banks print the opening/closing balance inside a dated row.
				suppressed = false;
				rows.push({
					date: dated.iso,
					description: descriptionFrom(rest, amounts),
					amounts,
					balanceKind: kind,
				});
				continue;
			}
			if (amounts.length) {
				captureBalance(kind, amounts[0].signed);
				suppressed = true;
				continue;
			}
			const previous = rows[rows.length - 1];
			if (previous && !previous.balanceKind && !previous.description && !previous.amounts.length) {
				previous.balanceKind = kind;
				previous.description = rest.trim().slice(0, 60);
				continue;
			}
			pendingBalance = kind;
			suppressed = true;
			continue;
		}

		if (dated) {
			suppressed = false;
			const amounts = scanStatementAmounts(rest);
			if (TOTAL_LINE.test(rest) || FURNITURE.test(rest)) {
				const previous = rows[rows.length - 1];
				if (previous && !previous.amounts.length) rows.pop();
				suppressed = true;
				continue;
			}
			if (pendingBalance && amounts.length <= 1) {
				// The label's money arrives on this line or the next one.
				rows.push({
					date: dated.iso,
					description: descriptionFrom(rest, amounts),
					amounts,
					balanceKind: pendingBalance,
				});
				pendingBalance = null;
				continue;
			}
			pendingBalance = null;
			rows.push({
				date: dated.iso,
				description: descriptionFrom(rest, amounts),
				amounts,
			});
			continue;
		}

		const amounts = scanStatementAmounts(line);
		if (pendingBalance && amounts.length) {
			captureBalance(pendingBalance, amounts[0].signed);
			pendingBalance = null;
			continue;
		}
		if (suppressed) continue;
		if (TOTAL_LINE.test(rest) || FURNITURE.test(rest)) {
			suppressed = true;
			continue;
		}
		if (isHeaderLine(rest)) {
			if (isStatementHeader(rest)) headerStatement = true;
			continue;
		}
		if (HEADER_CELL.test(rest.trim())) continue;
		if (!rows.length) continue;
		const remaining = descriptionFrom(line, amounts);
		const last = rows[rows.length - 1];
		if (amounts.length && remaining.length <= 2 && last.amounts.length < 3) {
			// A wide row split by OCR or PDF extraction: the money cells arrive
			// on the following lines.
			last.amounts.push(...amounts);
			continue;
		}
		if (!amounts.length && remaining.length >= 3) {
			last.description = `${last.description} ${remaining}`.replace(/\s+/g, ' ').trim();
		}
	}

	// Reserve opening/closing rows: they carry the balance, not a transaction.
	for (const row of rows) {
		if (!row.balanceKind) continue;
		const amount = row.amounts.find((entry) => entry.cents > 0) || row.amounts[0];
		if (amount) captureBalance(row.balanceKind, amount.signed);
	}
	rows = rows.filter((row) => !row.balanceKind);
	for (const row of rows) {
		row.description = stripReferences(row.description).replace(/\s+/g, ' ').trim().slice(0, 120);
	}

	// A dated line can carry only the description; its money may be on the
	// next line. Anything still empty afterwards was not a transaction.
	const datedWithoutAmounts = rows.filter(
		(row) => !row.amounts.some((amount) => amount.cents > 0)
	).length;
	unreadable += datedWithoutAmounts;
	rows = rows.filter((row) => row.amounts.some((amount) => amount.cents > 0));

	// Newest-first exports are common (BPI BizLink); detect so the running
	// balance is compared with the next older row instead of the previous one.
	let ascending = 0;
	let descending = 0;
	for (let index = 1; index < rows.length; index += 1) {
		if (rows[index].date > rows[index - 1].date) ascending += 1;
		else if (rows[index].date < rows[index - 1].date) descending += 1;
	}
	const order = descending > ascending ? 'desc' : 'asc';

	const olderBalanceFor = (index) => {
		if (order === 'desc') return lastBalanceCents(rows[index + 1]);
		if (index === 0) return openingCents;
		return lastBalanceCents(rows[index - 1]);
	};

	let pairs = 0;
	let matches = 0;
	for (let index = 0; index < rows.length; index += 1) {
		const current = lastBalanceCents(rows[index]);
		const older = olderBalanceFor(index);
		if (current === null || older === null) continue;
		const delta = current - older;
		pairs += 1;
		const hit = rows[index].amounts
			.slice(0, -1)
			.find((amount) => amount.cents > 0 && Math.abs(amount.cents - Math.abs(delta)) <= 1);
		if (hit) matches += 1;
	}
	const balanceConfirmed = pairs >= 2 && matches / pairs >= 0.6;

	const declaredBalance = headerStatement;
	const classified = [];
	let debits = 0;
	let credits = 0;
	let mismatches = 0;
	let guessed = 0;

	rows.forEach((row, index) => {
		const values = row.amounts;
		const hasBalance = values.length >= 2 && (balanceConfirmed || declaredBalance);
		let amountCents = null;
		let direction = null;

		if (hasBalance) {
			const current = values[values.length - 1].signed;
			const older = olderBalanceFor(index);
			const candidates = values.slice(0, -1);
			if (older !== null) {
				const delta = current - older;
				const hit = candidates.find(
					(amount) => amount.cents > 0 && Math.abs(amount.cents - Math.abs(delta)) <= 1
				);
				if (hit && delta !== 0) {
					amountCents = hit.cents;
					direction = delta > 0 ? 'credit' : 'debit';
				} else {
					const pick = pickFromRow(candidates, row.description);
					if (pick) {
						amountCents = pick.cents;
						direction = pick.direction;
						if (pick.guessed) guessed += 1;
						if (delta !== 0) mismatches += 1;
					}
				}
			} else {
				const pick = pickFromRow(candidates, row.description);
				if (pick) {
					amountCents = pick.cents;
					direction = pick.direction;
					if (pick.guessed) guessed += 1;
				}
			}
		} else {
			const pick = pickFromRow(values, row.description);
			if (pick) {
				amountCents = pick.cents;
				direction = pick.direction;
				if (pick.guessed) guessed += 1;
			}
		}

		if (!amountCents || amountCents <= 0 || !direction) return;
		classified.push({ ...row, amountCents, direction });
		if (direction === 'credit') credits += amountCents;
		else debits += amountCents;
	});

	if (unreadable) {
		warnings.push(
			`${unreadable} dated line${unreadable === 1 ? '' : 's'} had no readable amount and ${
				unreadable === 1 ? 'was' : 'were'
			} skipped.`
		);
	}
	if (mismatches) {
		warnings.push(
			`${mismatches} row${mismatches === 1 ? '' : 's'} did not line up with the running balance; check ${
				mismatches === 1 ? 'it' : 'them'
			} against the statement.`
		);
	}
	if (guessed && !balanceConfirmed) {
		warnings.push(
			`${guessed} row${guessed === 1 ? '' : 's'} had no debit/credit marker and ${guessed === 1 ? 'was' : 'were'} treated as expenses.`
		);
	}
	if (openingCents !== null && closingCents !== null && order === 'asc') {
		const expected = openingCents + credits - debits;
		if (Math.abs(expected - closingCents) > 100) {
			warnings.push(
				`Rows add up to ${moneyString(expected)} but the statement closes at ${moneyString(closingCents)}; check for skipped or misread rows.`
			);
		}
	}

	const table = [['Date', 'Description', 'Debit', 'Credit']];
	for (const row of classified) {
		table.push([
			row.date,
			row.description.slice(0, 120),
			row.direction === 'debit' ? moneyString(row.amountCents) : '',
			row.direction === 'credit' ? moneyString(row.amountCents) : '',
		]);
	}

	const usable = balanceConfirmed || (headerStatement && classified.length >= 2);

	return {
		table,
		rows: classified.map((row) => ({
			date: row.date,
			description: row.description,
			direction: row.direction,
			amountCents: row.amountCents,
		})),
		usable,
		headerStatement,
		balanceConfirmed,
		order,
		openingCents,
		closingCents,
		mismatches,
		warnings,
	};
}
