// Stylised card themes for Philippine banks, digital banks, and wallets.
//
// These are original CSS recreations inspired by each issuer's public brand
// colours and card layouts, not copies of bank artwork. No logo files are
// bundled: the issuer wordmark is plain text, so the app stays small and does
// not redistribute trademarked assets.
//
// Colour sources, checked 2026-11-28 against each issuer's own artwork:
//   BPI #B11116 (red) + #DCB91C (gold) — official BPI logo file
//   BDO #0B2972 (blue) + #FFB20C (yellow) — BDO logo file
//   Metrobank #00539F (blue) + #FFD324 — brand colours
//   UnionBank #FEA30B (orange) + #4B4948 — UnionBank logo file
//   RCBC #4892CF (blue) — 2017 RCBC logo file
//   Security Bank #0168B3 (blue) + #A0CF67 — Security Bank logo file
//   Chinabank #FE041F (red) — 2024 Chinabank logo file
//   LANDBANK #1CB14D (green) + #FDC14F — LANDBANK logo file
//   PNB #10357F (navy) + #FDB913 — PNB logo file
//   CIMB #C8102E (red) — CIMB brand red
//   Maya #112432 (black) + #75EEA5 / #00B463 (mint) — Maya logo and brand page
//   GCash #007CFF (blue) + #002CB8 — GCash logo file
//   GoTyme #00F5FA (cyan) + #2D2D3A, #4A0BE8 — GoTyme brand guidelines
//   Tonik #785AFF (violet) — Tonik brand page
//   MariBank #EA5F00 (orange) + #FF954D — MariBank brand colours
//   Netbank #0046AD (blue) — Netbank site
//   UNO violet→magenta gradient (#6E23D8 → #C1208F), orange tip — UNO logo
//   Komo #63314F (plum) + #ED1566 — Komo site
//   DiskarTech RCBC blue #4892CF + #FFC72C — RCBC family
//   GrabPay #00B14F, ShopeePay #EE4D2D, PayPal #003087/#009CDE,
//   Wise #9FE870/#163300, Amex #006FCF/#00175A, Citi #003B70/#D9261C,
//   HSBC #DB0011, Standard Chartered #0473EA/#38D200, Maybank #FEC32F,
//   Atome #F0FF5F, BillEase #0891B2, Salmon #F05A5A, Home Credit #E11931,
//   Tala #20BEC6, Cashalo #FFAD02, Akulaku #EB3223 — issuer sites/guidelines.
//
// `ink` is chosen for contrast on both gradient stops; `accent` is the second
// brand colour used for small marks (chip, interest note).

export const CARD_NETWORKS = ['visa', 'mastercard', 'other'];
export const CARD_NETWORK_LABELS = {
	visa: 'Visa',
	mastercard: 'Mastercard',
	other: 'Card',
};

export const INSTRUMENTS = ['debit', 'credit', 'prepaid', 'account', 'wallet', 'cash'];
export const INSTRUMENT_LABELS = {
	debit: 'Debit',
	credit: 'Credit',
	prepaid: 'Prepaid',
	account: 'Account',
	wallet: 'Wallet',
	cash: 'Cash',
};

// `match` entries are lowercase substrings tested against the payment-method
// label. Order matters: more specific names come first.
const THEMES = [
	{
		key: 'mayacredit',
		match: ['maya credit', 'maya credit line'],
		issuer: 'Maya Credit',
		c1: '#050607',
		c2: '#112432',
		ink: '#effdf6',
		accent: '#00b463',
		pattern: 'grid',
		network: 'other',
	},
	{
		key: 'maya-bank',
		match: ['maya bank'],
		issuer: 'Maya Bank',
		c1: '#0b1418',
		c2: '#112432',
		ink: '#effdf6',
		accent: '#00b463',
		pattern: 'wave',
		network: 'visa',
	},
	{
		key: 'maya',
		match: ['maya'],
		issuer: 'Maya',
		c1: '#050607',
		c2: '#112432',
		ink: '#effdf6',
		accent: '#75eea5',
		pattern: 'rings',
		network: 'visa',
	},
	{
		key: 'bpi',
		match: ['bpi', 'bank of the philippine islands'],
		issuer: 'BPI',
		c1: '#8e0f13',
		c2: '#b11116',
		ink: '#ffffff',
		accent: '#dcb91c',
		pattern: 'wave',
		network: 'mastercard',
	},
	{
		key: 'bdo',
		match: ['bdo', 'banco de oro'],
		issuer: 'BDO',
		c1: '#061b4e',
		c2: '#0b2972',
		ink: '#ffffff',
		accent: '#ffb20c',
		pattern: 'grid',
		network: 'mastercard',
	},
	{
		key: 'metrobank',
		match: ['metrobank', 'metropolitan bank'],
		issuer: 'Metrobank',
		c1: '#002e5c',
		c2: '#00539f',
		ink: '#ffffff',
		accent: '#ffd324',
		pattern: 'diagonal',
		network: 'visa',
	},
	{
		key: 'uniondigital',
		match: ['uniondigital', 'union digital'],
		issuer: 'UnionDigital',
		c1: '#0a2a5c',
		c2: '#0b4c9c',
		ink: '#ffffff',
		accent: '#fea30b',
		pattern: 'wave',
		network: 'visa',
	},
	{
		key: 'unionbank',
		match: ['unionbank', 'union bank'],
		issuer: 'UnionBank',
		c1: '#c26f00',
		c2: '#fea30b',
		ink: '#1a1200',
		accent: '#4b4948',
		pattern: 'rings',
		network: 'visa',
	},
	{
		key: 'rcbc',
		match: ['rcbc', 'rizal commercial'],
		issuer: 'RCBC',
		c1: '#17518f',
		c2: '#3c79ac',
		ink: '#ffffff',
		accent: '#dcebfa',
		pattern: 'wave',
		network: 'mastercard',
	},
	{
		key: 'securitybank',
		match: ['security bank'],
		issuer: 'Security Bank',
		c1: '#014875',
		c2: '#0168b3',
		ink: '#ffffff',
		accent: '#a0cf67',
		pattern: 'dots',
		network: 'mastercard',
	},
	{
		key: 'chinabank',
		match: ['chinabank', 'china bank'],
		issuer: 'Chinabank',
		c1: '#b00016',
		c2: '#ea041d',
		ink: '#ffffff',
		accent: '#ffd7db',
		pattern: 'diagonal',
		network: 'mastercard',
	},
	{
		key: 'landbank',
		match: ['land bank', 'landbank'],
		issuer: 'LANDBANK',
		c1: '#0b6b2c',
		c2: '#15873b',
		ink: '#ffffff',
		accent: '#fdc14f',
		pattern: 'wave',
		network: 'visa',
	},
	{
		key: 'pnb',
		match: ['philippine national bank', 'pnb'],
		issuer: 'PNB',
		c1: '#0a2150',
		c2: '#10357f',
		ink: '#ffffff',
		accent: '#fdb913',
		pattern: 'grid',
		network: 'mastercard',
	},
	{
		key: 'cimb',
		match: ['cimb'],
		issuer: 'CIMB',
		c1: '#780000',
		c2: '#c8102e',
		ink: '#ffffff',
		accent: '#ffd6dc',
		pattern: 'rings',
		network: 'mastercard',
	},
	{
		key: 'gloan',
		match: ['gloan', 'g loan', 'gcash loan'],
		issuer: 'GLoan',
		c1: '#00208f',
		c2: '#0071e8',
		ink: '#ffffff',
		accent: '#6fbaf7',
		pattern: 'rings',
		network: 'other',
	},
	{
		key: 'gcash',
		match: ['gcash'],
		issuer: 'GCash',
		c1: '#00208f',
		c2: '#0071e8',
		ink: '#ffffff',
		accent: '#6fbaf7',
		pattern: 'wave',
		network: 'mastercard',
	},
	{
		key: 'gotyme',
		match: ['gotyme', 'go tyme'],
		issuer: 'GoTyme',
		c1: '#00a9b5',
		c2: '#00f5fa',
		ink: '#052a2c',
		accent: '#4a0be8',
		pattern: 'dots',
		network: 'visa',
	},
	{
		key: 'tonik',
		match: ['tonik'],
		issuer: 'Tonik',
		c1: '#4b2bd1',
		c2: '#7658fa',
		ink: '#ffffff',
		accent: '#e9e2ff',
		pattern: 'rings',
		network: 'visa',
	},
	{
		key: 'maribank',
		match: ['maribank', 'mari bank'],
		issuer: 'MariBank',
		c1: '#b34700',
		c2: '#c55000',
		ink: '#ffffff',
		accent: '#ffd8b8',
		pattern: 'wave',
		network: 'mastercard',
	},
	{
		key: 'netbank',
		match: ['netbank', 'net bank'],
		issuer: 'Netbank',
		c1: '#00307a',
		c2: '#0046ad',
		ink: '#ffffff',
		accent: '#9dc0f0',
		pattern: 'grid',
		network: 'visa',
	},
	{
		key: 'uno',
		match: ['uno digital', 'unobank', 'uno bank'],
		issuer: 'UNO',
		c1: '#6e23d8',
		c2: '#c1208f',
		ink: '#ffffff',
		accent: '#f05a28',
		pattern: 'dots',
		network: 'visa',
	},
	{
		key: 'komo',
		match: ['komo'],
		issuer: 'Komo',
		c1: '#4a2339',
		c2: '#63314f',
		ink: '#ffffff',
		accent: '#ed1566',
		pattern: 'diagonal',
		network: 'mastercard',
	},
	{
		key: 'diskartech',
		match: ['diskartech'],
		issuer: 'DiskarTech',
		c1: '#1f5fa8',
		c2: '#3c79ac',
		ink: '#ffffff',
		accent: '#ffc72c',
		pattern: 'rings',
		network: 'mastercard',
	},
	{
		key: 'grabpay',
		match: ['grabpay', 'grab pay'],
		issuer: 'GrabPay',
		c1: '#00612f',
		c2: '#00873c',
		ink: '#ffffff',
		accent: '#d7f5e4',
		pattern: 'wave',
		network: 'mastercard',
	},
	{
		key: 'shopeepay',
		match: ['shopeepay', 'shopee pay'],
		issuer: 'ShopeePay',
		c1: '#c63a1c',
		c2: '#d14428',
		ink: '#ffffff',
		accent: '#ffd8cc',
		pattern: 'diagonal',
		network: 'mastercard',
	},
	{
		key: 'paypal',
		match: ['paypal'],
		issuer: 'PayPal',
		c1: '#00256b',
		c2: '#003087',
		ink: '#ffffff',
		accent: '#009cde',
		pattern: 'wave',
		network: 'mastercard',
	},
	{
		key: 'wise',
		match: ['wise'],
		issuer: 'Wise',
		c1: '#7fd44b',
		c2: '#9fe870',
		ink: '#163300',
		accent: '#163300',
		pattern: 'diagonal',
		network: 'visa',
	},
	{
		key: 'amex',
		match: ['american express', 'amex'],
		issuer: 'American Express',
		c1: '#00175a',
		c2: '#006fcf',
		ink: '#ffffff',
		accent: '#9cc7f0',
		pattern: 'grid',
		network: 'other',
	},
	{
		key: 'citi',
		match: ['citibank', 'citi'],
		issuer: 'Citi',
		c1: '#002b54',
		c2: '#003b70',
		ink: '#ffffff',
		accent: '#d9261c',
		pattern: 'wave',
		network: 'mastercard',
	},
	{
		key: 'hsbc',
		match: ['hsbc'],
		issuer: 'HSBC',
		c1: '#a4000d',
		c2: '#db0011',
		ink: '#ffffff',
		accent: '#ffd1d4',
		pattern: 'diagonal',
		network: 'visa',
	},
	{
		key: 'standardchartered',
		match: ['standard chartered'],
		issuer: 'Standard Chartered',
		c1: '#0459b4',
		c2: '#0473ea',
		ink: '#ffffff',
		accent: '#38d200',
		pattern: 'rings',
		network: 'visa',
	},
	{
		key: 'maybank',
		match: ['maybank'],
		issuer: 'Maybank',
		c1: '#e0a800',
		c2: '#fec32f',
		ink: '#1a1a1a',
		accent: '#000000',
		pattern: 'wave',
		network: 'visa',
	},
	{
		key: 'atome',
		match: ['atome'],
		issuer: 'Atome',
		c1: '#c8d93c',
		c2: '#f0ff5f',
		ink: '#14261a',
		accent: '#141c30',
		pattern: 'diagonal',
		network: 'other',
	},
	{
		key: 'billease',
		match: ['billease'],
		issuer: 'BillEase',
		c1: '#066b84',
		c2: '#077e9b',
		ink: '#ffffff',
		accent: '#fde047',
		pattern: 'rings',
		network: 'other',
	},
	{
		key: 'salmon',
		match: ['salmon'],
		issuer: 'Salmon',
		c1: '#a32f2f',
		c2: '#c74b4b',
		ink: '#ffffff',
		accent: '#ffd84d',
		pattern: 'wave',
		network: 'other',
	},
	{
		key: 'homecredit',
		match: ['home credit', 'homecredit'],
		issuer: 'Home Credit',
		c1: '#a30e20',
		c2: '#e11931',
		ink: '#ffffff',
		accent: '#ffd6dc',
		pattern: 'grid',
		network: 'other',
	},
	{
		key: 'tala',
		match: ['tala'],
		issuer: 'Tala',
		c1: '#17a5ac',
		c2: '#20bec6',
		ink: '#04302f',
		accent: '#ea9357',
		pattern: 'rings',
		network: 'other',
	},
	{
		key: 'cashalo',
		match: ['cashalo'],
		issuer: 'Cashalo',
		c1: '#c07f00',
		c2: '#ffad02',
		ink: '#2e1d00',
		accent: '#1b3c8c',
		pattern: 'wave',
		network: 'other',
	},
	{
		key: 'akulaku',
		match: ['akulaku'],
		issuer: 'Akulaku',
		c1: '#a81d12',
		c2: '#dd2f21',
		ink: '#ffffff',
		accent: '#ffd6d2',
		pattern: 'diagonal',
		network: 'other',
	},
];

const FALLBACKS = {
	card: {
		key: 'card',
		issuer: 'Card',
		c1: '#312e81',
		c2: '#4f46e5',
		ink: '#f8fafc',
		accent: '#a5b4fc',
		pattern: 'wave',
		network: 'mastercard',
	},
	bank: {
		key: 'bank',
		issuer: 'Bank',
		c1: '#0f172a',
		c2: '#1e40af',
		ink: '#f8fafc',
		accent: '#93c5fd',
		pattern: 'grid',
		network: 'visa',
	},
	ewallet: {
		key: 'ewallet',
		issuer: 'Wallet',
		c1: '#134e4a',
		c2: '#0d9488',
		ink: '#f0fdfa',
		accent: '#5eead4',
		pattern: 'rings',
		network: 'mastercard',
	},
	credit: {
		key: 'credit',
		issuer: 'Credit',
		c1: '#3b0764',
		c2: '#7e22ce',
		ink: '#faf5ff',
		accent: '#d8b4fe',
		pattern: 'diagonal',
		network: 'other',
	},
	cash: {
		key: 'cash',
		issuer: 'Cash',
		c1: '#334155',
		c2: '#0f172a',
		ink: '#f8fafc',
		accent: '#94a3b8',
		pattern: 'none',
		network: 'other',
	},
	other: {
		key: 'other',
		issuer: 'Account',
		c1: '#4c1d95',
		c2: '#7c3aed',
		ink: '#f5f3ff',
		accent: '#c4b5fd',
		pattern: 'dots',
		network: 'other',
	},
};

// Credit cards from the same issuer often use a darker premium finish than
// the everyday debit card, while e-wallets stay bright. These overrides keep
// the existing layouts but track the colours people actually see in PH wallets.
const CREDIT_PALETTES = {
	bpi: { c1: '#5c0a0d', c2: '#8e0f13' },
	bdo: { c1: '#04122f', c2: '#06205c' },
	metrobank: { c1: '#00203f', c2: '#003b70' },
	unionbank: { c1: '#111114', c2: '#2c2c32', ink: '#ffffff', accent: '#fea30b' },
	rcbc: { c1: '#0b2a5b', c2: '#1f5fa8', accent: '#dcebfa' },
	securitybank: { c1: '#012f4d', c2: '#014875' },
	chinabank: { c1: '#6b000d', c2: '#a80016' },
	landbank: { c1: '#07471e', c2: '#0b6b2c' },
	pnb: { c1: '#061530', c2: '#0a2150' },
	cimb: { c1: '#4f0000', c2: '#780000' },
	maya: { c1: '#050607', c2: '#1f2937' },
	'maya-bank': { c1: '#050607', c2: '#1f2937' },
	mayacredit: { c1: '#050607', c2: '#112432' },
	shopeepay: { c1: '#8a2d0e', c2: '#c63a1c' },
	hsbc: { c1: '#6e000a', c2: '#a4000d' },
	atome: { c1: '#141c30', c2: '#2a3a1a', ink: '#ffffff', accent: '#f0ff5f' },
	billease: { c1: '#04475a', c2: '#066b84', accent: '#fde047' },
	homecredit: { c1: '#6e0a16', c2: '#a30e20' },
	citi: { c1: '#001b36', c2: '#002b54' },
	maybank: { c1: '#1a1a1a', c2: '#333333', ink: '#ffffff', accent: '#fec32f' },
	paypal: { c1: '#00163f', c2: '#00256b' },
	gotyme: { c1: '#00464a', c2: '#006e75', ink: '#ffffff', accent: '#4a0be8' },
	wise: { c1: '#2c5f0a', c2: '#3f7f1c', ink: '#ffffff', accent: '#9fe870' },
	cashalo: { c1: '#6e4700', c2: '#8a5a00', ink: '#ffffff', accent: '#ffad02' },
	tala: { c1: '#0b4a4d', c2: '#12747a', ink: '#ffffff', accent: '#ea9357' },
};

function darkenHex(hex, amount) {
	const value = String(hex || '').replace('#', '');
	if (!/^[0-9a-f]{6}$/i.test(value)) return hex;
	const parts = [0, 2, 4].map((index) => {
		const channel = parseInt(value.slice(index, index + 2), 16);
		return Math.max(0, Math.round(channel * (1 - amount))).toString(16).padStart(2, '0');
	});
	return `#${parts.join('')}`;
}

function lightenHex(hex, amount) {
	const value = String(hex || '').replace('#', '');
	if (!/^[0-9a-f]{6}$/i.test(value)) return hex;
	const parts = [0, 2, 4].map((index) => {
		const channel = parseInt(value.slice(index, index + 2), 16);
		return Math.min(255, Math.round(channel + (255 - channel) * amount)).toString(16).padStart(2, '0');
	});
	return `#${parts.join('')}`;
}

export function cardThemeFor(label, kind = 'other', network = '', instrument = '') {
	const text = String(label || '').toLowerCase();
	const theme = THEMES.find((candidate) => candidate.match.some((needle) => text.includes(needle)));
	const base = theme || FALLBACKS[kind] || FALLBACKS.other;
	const chosen = CARD_NETWORKS.includes(network) ? network : base.network;
	const resolvedInstrument = INSTRUMENTS.includes(instrument) ? instrument : '';
	const credit = CREDIT_PALETTES[base.key];
	if (resolvedInstrument === 'credit') {
		return {
			...base,
			...(credit || { c1: darkenHex(base.c1, 0.24), c2: darkenHex(base.c2, 0.12) }),
			network: chosen,
		};
	}
	if (resolvedInstrument === 'prepaid') {
		return { ...base, c1: lightenHex(base.c1, 0.08), c2: lightenHex(base.c2, 0.08), network: chosen };
	}
	if (resolvedInstrument === 'wallet') {
		return { ...base, c2: lightenHex(base.c2, 0.05), network: chosen };
	}
	return { ...base, network: chosen };
}

export function instrumentFor(kind = 'other', instrument = '') {
	if (INSTRUMENTS.includes(instrument)) return instrument;
	if (kind === 'card') return 'debit';
	if (kind === 'bank') return 'account';
	if (kind === 'ewallet') return 'wallet';
	if (kind === 'credit') return 'credit';
	if (kind === 'cash') return 'cash';
	return 'account';
}

export function instrumentLabel(instrument) {
	return INSTRUMENT_LABELS[instrument] || 'Account';
}
