import { test } from 'vitest';
import assert from 'node:assert/strict';

import { createMemoryBackend } from '../public/js/db.js';
import { getSettings, saveSettings } from '../public/js/store.js';
import {
	ACCENTS,
	COLOR_MODES,
	DEFAULT_APPEARANCE,
	FONTS,
	appearanceCss,
	appearanceFromSettings,
	migrateAppearance,
} from '../public/js/lib/themes.js';

test('appearance ships three modes, five accents, and ten bundled fonts', () => {
	assert.deepEqual(COLOR_MODES.map((mode) => mode.id), ['system', 'light', 'dark']);
	assert.deepEqual(ACCENTS.map((accent) => accent.id), ['blue', 'violet', 'green', 'rose', 'graphite']);
	assert.equal(FONTS.length, 10);
	assert.equal(FONTS[0].id, 'inter');
	assert.deepEqual(DEFAULT_APPEARANCE, { colorMode: 'system', accent: 'blue', font: 'inter' });

	const resolved = appearanceFromSettings({ colorMode: 'light', accent: 'rose', font: 'manrope' });
	assert.equal(resolved.mode, 'light');
	assert.equal(resolved.accent, 'rose');
	assert.match(resolved.font.stack, /Manrope/);

	const css = appearanceCss({ colorMode: 'light', accent: 'green', font: 'dm-sans' });
	assert.equal(css.colorMode, 'light');
	assert.equal(css.accent, 'green');
	assert.match(css.vars['--font-ui'], /DM Sans/);
});

test('legacy palettes migrate instead of resetting to the default', () => {
	assert.deepEqual(migrateAppearance({ theme: 'midnight', font: 'poppins' }), {
		colorMode: 'dark',
		accent: 'blue',
		font: 'poppins',
	});
	assert.deepEqual(migrateAppearance({ theme: 'ivory' }), {
		colorMode: 'system',
		accent: 'blue',
		font: 'inter',
	});
	assert.deepEqual(migrateAppearance({ theme: 'custom', customAccent: '#e05a2b', font: 'lato' }), {
		colorMode: 'system',
		accent: 'blue',
		font: 'lato',
	});
	assert.deepEqual(migrateAppearance({ colorMode: 'light', accent: 'violet', theme: 'midnight' }), {
		colorMode: 'light',
		accent: 'violet',
		font: 'inter',
	});
});

test('settings persist mode, accent, and font and reject unknown values', async () => {
	const db = createMemoryBackend();
	assert.equal((await getSettings(db)).colorMode, DEFAULT_APPEARANCE.colorMode);

	const saved = await saveSettings(db, { colorMode: 'dark', accent: 'green', font: 'lato' });
	assert.equal(saved.colorMode, 'dark');
	assert.equal(saved.accent, 'green');
	assert.equal(saved.font, 'lato');

	await assert.rejects(() => saveSettings(db, { colorMode: 'sepia' }), /Colour mode/);
	await assert.rejects(() => saveSettings(db, { accent: 'neon' }), /Accent/);
	await assert.rejects(() => saveSettings(db, { font: 'comic-sans' }), /Font/);
	assert.equal((await getSettings(db)).accent, 'green');
});

test('a stored legacy record opens in its closest new setting', async () => {
	const db = createMemoryBackend();
	await db.put('settings', {
		key: 'profile',
		value: { theme: 'midnight', font: 'poppins', customAccent: '#6d4aff' },
	});
	const settings = await getSettings(db);
	assert.equal(settings.colorMode, 'dark');
	assert.equal(settings.accent, 'blue');
	assert.equal(settings.font, 'poppins');
	assert.equal('theme' in settings, false);
});
