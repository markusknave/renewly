import { test } from 'vitest';
import assert from 'node:assert/strict';

import { createMemoryBackend } from '../public/js/db.js';
import { getSettings, saveSettings } from '../public/js/store.js';
import { buildExport, normalizeBackup } from '../public/js/backup.js';
import {
	MAX_WALLPAPER_DATA_URL,
	analyzeWallpaperPixels,
	contrastRatio,
	imageFormatFromBytes,
	mixRgb,
	parseHex,
	relativeLuminance,
	sanitizeWallpaper,
	wallpaperFileProblem,
	wallpaperModeTokens,
} from '../public/js/lib/wallpaper.js';

function pixelsFor(colors, size = 4) {
	const data = new Uint8ClampedArray(size * size * 4);
	colors.forEach((hex, index) => {
		const color = parseHex(hex);
		const offset = index * 4;
		data[offset] = color.r;
		data[offset + 1] = color.g;
		data[offset + 2] = color.b;
		data[offset + 3] = 255;
	});
	return data;
}

function sampleWallpaper() {
	const data = pixelsFor(['#1a2a3a', '#1a2a3a', '#2f4f6f']);
	const analysis = analyzeWallpaperPixels(data, 4, 4);
	const style = analysis.styles[0];
	return sanitizeWallpaper({
		image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
		style: style.id,
		light: style.light,
		dark: style.dark,
	});
}

test('colour maths follows WCAG luminance and mixing', () => {
	const black = parseHex('#000000');
	const white = parseHex('#ffffff');
	assert.ok(Math.abs(contrastRatio(black, white) - 21) < 1e-9);
	assert.equal(relativeLuminance(black), 0);
	assert.ok(Math.abs(relativeLuminance(white) - 1) < 1e-9);
	const mid = mixRgb(black, white, 0.5);
	assert.equal(mid.r, 127.5);
});

test('only PNG and JPEG wallpapers pass the file gate', async () => {
	assert.equal(wallpaperFileProblem('photo.png', 'image/png', 1000), null);
	assert.equal(wallpaperFileProblem('photo.JPG', 'image/jpeg', 1000), null);
	assert.equal(wallpaperFileProblem('photo.jpeg', '', 1000), null);

	for (const [name, type] of [
		['photo.webp', 'image/webp'],
		['photo.gif', 'image/gif'],
		['photo.svg', 'image/svg+xml'],
		['photo.avif', 'image/avif'],
		['statement.pdf', 'application/pdf'],
		['photo.png', 'image/webp'],
		['noextension', ''],
	]) {
		assert.match(wallpaperFileProblem(name, type, 1000), /png or \.jpg/i);
	}
	assert.match(wallpaperFileProblem('huge.png', 'image/png', 99 * 1024 * 1024), /larger than/);

	assert.equal(imageFormatFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d])), 'png');
	assert.equal(imageFormatFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'jpeg');
	assert.equal(imageFormatFromBytes(new TextEncoder().encode('GIF89a')), null);
});

test('analysis samples the dominant colour and checks text in both modes', () => {
	const data = pixelsFor(['#101820', '#101820', '#101820', '#3a6ea5']);
	const analysis = analyzeWallpaperPixels(data, 2, 2);
	assert.equal(analysis.dominant, '#101820');
	assert.equal(analysis.palette.length, 2);
	assert.equal(analysis.styles.length, 3);
	assert.deepEqual(
		analysis.styles.map((style) => style.id),
		['neutral', 'tint', 'image']
	);
	for (const style of analysis.styles) {
		for (const mode of ['light', 'dark']) {
			const variant = style[mode];
			assert.match(variant.veil, /^rgba\(/);
			assert.match(variant.ink, /^#[0-9a-f]{6}$/);
			assert.match(variant.muted, /^#[0-9a-f]{6}$/);
			assert.ok(variant.contrast >= 7, `${style.id} ${mode} contrast ${variant.contrast}`);
			assert.ok(variant.mutedContrast >= 4.5);
			// The reported ratio must hold on the veiled dominant colour.
			const veil = variant.veil.match(/rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/).slice(1).map(Number);
			const alpha = veil[3];
			const dominant = parseHex(analysis.dominant);
			const background = mixRgb(
				dominant,
				{ r: veil[0], g: veil[1], b: veil[2] },
				alpha
			);
			assert.ok(contrastRatio(parseHex(variant.ink), background) >= 7);
		}
	}
	const light = analysis.styles[0].light;
	const dark = analysis.styles[0].dark;
	assert.ok(relativeLuminance(parseHex(light.ink)) < 0.2);
	assert.ok(relativeLuminance(parseHex(dark.ink)) > 0.5);
});

test('a transparent buffer has no colours to sample', () => {
	const empty = new Uint8ClampedArray(4 * 4 * 4);
	assert.equal(analyzeWallpaperPixels(empty, 4, 4), null);
});

test('wallpaper records are sanitised and mode tokens switch with the mode', () => {
	const wallpaper = sampleWallpaper();
	assert.ok(wallpaper);
	assert.equal(wallpaper.style, 'neutral');
	assert.match(wallpaper.light.veil, /^rgba\(255, 255, 255, 0\.68\)$/);
	assert.match(wallpaper.dark.veil, /^rgba\(0, 0, 0, 0\.6\)$/);
	assert.deepEqual(Object.keys(wallpaper).sort(), ['dark', 'image', 'light', 'style']);

	const light = wallpaperModeTokens(wallpaper, 'light');
	const dark = wallpaperModeTokens(wallpaper, 'dark');
	assert.equal(light.image, wallpaper.image);
	assert.equal(light.ink, wallpaper.light.ink);
	assert.equal(dark.ink, wallpaper.dark.ink);
	assert.match(light.meta, /^rgb\(\d+ \d+ \d+\)$/);

	assert.equal(sanitizeWallpaper(null), null);
	assert.equal(sanitizeWallpaper({ ...wallpaper, image: 'data:image/webp;base64,AAAA' }), null);
	assert.equal(
		sanitizeWallpaper({
			...wallpaper,
			image: `data:image/png;base64,${'A'.repeat(MAX_WALLPAPER_DATA_URL)}`,
		}),
		null
	);
	assert.equal(sanitizeWallpaper({ ...wallpaper, light: { ...wallpaper.light, ink: 'navy' } }), null);
	assert.equal(sanitizeWallpaper({ ...wallpaper, light: { ...wallpaper.light, veil: 'rgba(0,0,0,2)' } }), null);
});

test('settings persist a wallpaper and reject invalid image records', async () => {
	const db = createMemoryBackend();
	assert.equal((await getSettings(db)).wallpaper, null);

	const wallpaper = sampleWallpaper();
	const saved = await saveSettings(db, { wallpaper });
	assert.deepEqual(saved.wallpaper, wallpaper);
	assert.deepEqual((await getSettings(db)).wallpaper, wallpaper);

	await assert.rejects(
		() => saveSettings(db, { wallpaper: { ...wallpaper, image: 'data:image/gif;base64,AAAA' } }),
		/PNG or JPG/
	);
	await assert.rejects(() => saveSettings(db, { wallpaper: { image: 'x' } }), /PNG or JPG/);

	const cleared = await saveSettings(db, { wallpaper: null });
	assert.equal(cleared.wallpaper, null);

	// A corrupt stored record falls back to no wallpaper instead of breaking boot.
	await db.put('settings', {
		key: 'profile',
		value: { ...(await getSettings(db)), wallpaper: { image: 'nope' } },
	});
	assert.equal((await getSettings(db)).wallpaper, null);
});

test('backups carry the wallpaper and normalise foreign records', () => {
	const wallpaper = sampleWallpaper();
	const exported = buildExport({ settings: { wallpaper }, groups: [], paymentMethods: [], subscriptions: [] });
	const normalized = normalizeBackup(exported);
	assert.deepEqual(normalized.settings.wallpaper, wallpaper);

	const foreign = normalizeBackup({
		app: 'renewly',
		version: 6,
		settings: { wallpaper: { ...wallpaper, image: 'data:image/webp;base64,AAAA' } },
	});
	assert.equal(foreign.settings.wallpaper, null);
});
