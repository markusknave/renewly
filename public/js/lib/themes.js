import { wallpaperModeTokens } from './wallpaper.js';

// Appearance system: three colour modes, five fixed accents, and ten bundled
// fonts. Palette values live in public/tokens.css; this module only resolves
// the user's choice and applies it to the document.
//
// Font shortlist is the most-used/most-loved Google Fonts across the 2025–2026
// roundups (Google Fonts analytics, DreamHost, GreenGeeks, Speckyboy): Poppins,
// Inter, Roboto, Open Sans, Montserrat, Lato, Nunito Sans, DM Sans, Work Sans,
// and Manrope. Every family is bundled as local WOFF2 so themes keep working
// offline in the Android WebView.

export const COLOR_MODES = [
	{ id: 'system', name: 'System', description: 'Follows this phone’s setting.' },
	{ id: 'light', name: 'Light', description: 'Always light, even at night.' },
	{ id: 'dark', name: 'Dark', description: 'Always dark, no full-white pages.' },
];

// Accent values mirror tokens.css. `soft`/`ink` there are derived to hold
// contrast; these six are the source of truth for the swatches and exports.
export const ACCENTS = [
	{ id: 'blue', name: 'Blue', light: '#1858bf', dark: '#5196ec' },
	{ id: 'violet', name: 'Violet', light: '#5233cc', dark: '#a594f9' },
	{ id: 'green', name: 'Green', light: '#166943', dark: '#6ecf9b' },
	{ id: 'rose', name: 'Rose', light: '#ad1f42', dark: '#f797af' },
	{ id: 'graphite', name: 'Graphite', light: '#141c24', dark: '#f1f5f8' },
];

export const FONTS = [
	{ id: 'inter', name: 'Inter', stack: "'Inter', system-ui, sans-serif", note: 'Neutral · the default' },
	{ id: 'manrope', name: 'Manrope', stack: "'Manrope', system-ui, sans-serif", note: 'Semi-geometric · tidy' },
	{ id: 'dm-sans', name: 'DM Sans', stack: "'DM Sans', system-ui, sans-serif", note: 'Low-contrast · modern' },
	{ id: 'poppins', name: 'Poppins', stack: "'Poppins', system-ui, sans-serif", note: 'Geometric · rounded' },
	{ id: 'roboto', name: 'Roboto', stack: "'Roboto', system-ui, sans-serif", note: 'Android default · compact' },
	{ id: 'open-sans', name: 'Open Sans', stack: "'Open Sans', system-ui, sans-serif", note: 'Friendly · highly legible' },
	{ id: 'montserrat', name: 'Montserrat', stack: "'Montserrat', system-ui, sans-serif", note: 'Editorial · confident' },
	{ id: 'lato', name: 'Lato', stack: "'Lato', system-ui, sans-serif", note: 'Humanist · warm' },
	{ id: 'nunito-sans', name: 'Nunito Sans', stack: "'Nunito Sans', system-ui, sans-serif", note: 'Soft · approachable' },
	{ id: 'work-sans', name: 'Work Sans', stack: "'Work Sans', system-ui, sans-serif", note: 'Grotesque · crisp' },
];

export const DEFAULT_APPEARANCE = { colorMode: 'system', accent: 'blue', font: 'inter' };

export const COLOR_MODE_IDS = COLOR_MODES.map((mode) => mode.id);
export const ACCENT_IDS = ACCENTS.map((accent) => accent.id);
export const FONT_IDS = FONTS.map((font) => font.id);

// Removed in the minimal redesign. Map the old ids so existing installs and
// old backups open in the closest new setting instead of resetting to default.
const LEGACY_THEME_MODES = {
	ivory: 'system',
	linen: 'system',
	bloom: 'system',
	tide: 'system',
	midnight: 'dark',
	custom: 'system',
};

export function isDarkMode(colorMode, prefersDark) {
	if (colorMode === 'dark') return true;
	if (colorMode === 'light') return false;
	return Boolean(prefersDark);
}

export function systemPrefersDark() {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
	return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Accepts both the current settings shape and any legacy record.
 *  `fallback` supplies already-normalised values when the source omits a field. */
export function appearanceFromSettings(settings = {}, fallback = {}) {
	const source = settings && typeof settings === 'object' ? settings : {};
	const base = fallback && typeof fallback === 'object' ? fallback : {};
	const legacyMode = source.colorMode === undefined ? LEGACY_THEME_MODES[source.theme] : undefined;
	const colorMode = COLOR_MODE_IDS.includes(source.colorMode)
		? source.colorMode
		: COLOR_MODE_IDS.includes(legacyMode)
			? legacyMode
			: COLOR_MODE_IDS.includes(base.colorMode)
				? base.colorMode
				: DEFAULT_APPEARANCE.colorMode;
	const accent = ACCENT_IDS.includes(source.accent)
		? source.accent
		: ACCENT_IDS.includes(base.accent)
			? base.accent
			: DEFAULT_APPEARANCE.accent;
	const fontId = FONT_IDS.includes(source.font)
		? source.font
		: FONT_IDS.includes(base.font)
			? base.font
			: DEFAULT_APPEARANCE.font;
	const font = FONTS.find((entry) => entry.id === fontId) || FONTS[0];
	return {
		colorMode,
		accent,
		font,
		mode: isDarkMode(colorMode, systemPrefersDark()) ? 'dark' : 'light',
	};
}

/** Normalises any stored or imported settings record to the current shape. */
export function migrateAppearance(settings = {}, fallback = {}) {
	const { colorMode, accent, font } = appearanceFromSettings(settings, fallback);
	return { colorMode, accent, font: font.id };
}

export function appearanceCss(settings = {}) {
	const { colorMode, accent, font, mode } = appearanceFromSettings(settings);
	return { colorMode, accent, mode, vars: { '--font-ui': font.stack } };
}

let systemWatcher = null;

function syncSystemWatcher(listener) {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
	if (systemWatcher) {
		systemWatcher.media.removeEventListener('change', systemWatcher.listener);
		systemWatcher = null;
	}
	if (!listener) return;
	const media = window.matchMedia('(prefers-color-scheme: dark)');
	media.addEventListener('change', listener);
	systemWatcher = { media, listener };
}

export function applyAppearance(settings, onChange) {
	if (typeof document === 'undefined') return appearanceCss(settings);
	const { colorMode, accent, mode, vars } = appearanceCss(settings);
	const root = document.documentElement;
	root.dataset.colorMode = mode;
	root.dataset.accent = accent;
	for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);

	// The wallpaper carries its own text colours for each mode; they replace the
	// palette ink while it is on, and drop back to tokens.css when removed.
	const wallpaper = wallpaperModeTokens(settings?.wallpaper, mode);
	const meta = document.querySelector('meta[name="theme-color"]');
	if (wallpaper) {
		root.dataset.wallpaper = 'on';
		root.style.setProperty('--wallpaper-image', `url("${wallpaper.image}")`);
		root.style.setProperty('--wallpaper-veil', wallpaper.veil);
		root.style.setProperty('--wall-veil', wallpaper.veilColor);
		root.style.setProperty('--wall-ink', wallpaper.ink);
		root.style.setProperty('--wall-muted', wallpaper.muted);
		root.style.setProperty('--ink', wallpaper.ink);
		root.style.setProperty('--ink-2', wallpaper.ink2);
		root.style.setProperty('--muted', wallpaper.muted);
		root.style.setProperty('--icon', wallpaper.muted);
		if (meta) meta.setAttribute('content', wallpaper.meta);
	} else {
		delete root.dataset.wallpaper;
		for (const key of [
			'--wallpaper-image',
			'--wallpaper-veil',
			'--wall-veil',
			'--wall-ink',
			'--wall-muted',
			'--ink',
			'--ink-2',
			'--muted',
			'--icon',
		]) {
			root.style.removeProperty(key);
		}
		if (meta) meta.setAttribute('content', mode === 'dark' ? '#0c1218' : '#f8fafc');
	}

	if (colorMode === 'system') {
		syncSystemWatcher(() => {
			const next = applyAppearance(settings, onChange);
			if (typeof onChange === 'function') onChange(next);
		});
	} else {
		syncSystemWatcher(null);
	}
	return { colorMode, accent, mode, vars };
}
