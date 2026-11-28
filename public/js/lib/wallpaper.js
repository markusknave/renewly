// Wallpaper support: strict PNG/JPG validation, on-device resizing, palette
// sampling, and contrast-checked text colours for light and dark modes.
//
// The image never leaves the device. A wallpaper stores both variants, so
// switching the colour mode keeps text readable without re-analysing.

export const WALLPAPER_ACCEPT = 'image/png,image/jpeg,.png,.jpg,.jpeg';
export const WALLPAPER_MAX_EDGE = 1600;
export const MAX_WALLPAPER_FILE_BYTES = 15 * 1024 * 1024;
// ~2.6 MB of base64 in the settings record; backups stay small enough to move.
export const MAX_WALLPAPER_DATA_URL = 2_600_000;

const EXTENSIONS = ['png', 'jpg', 'jpeg'];
const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const VEIL = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|0?\.\d+|1(?:\.0+)?)\s*\)$/i;
const STYLE_IDS = ['neutral', 'tint', 'image'];

const WHITE = { r: 255, g: 255, b: 255 };
const BLACK = { r: 0, g: 0, b: 0 };
const INK_LIGHT = { r: 20, g: 28, b: 36 }; // grey-900
const INK_DARK = { r: 241, g: 245, b: 248 }; // grey-100
const MUTED_LIGHT = { r: 82, g: 94, b: 107 }; // grey-600
const MUTED_DARK = { r: 154, g: 166, b: 177 }; // grey-400

function byte(value) {
	return Math.max(0, Math.min(255, Math.round(value)));
}

export function parseHex(value) {
	const match = String(value || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
	if (!match) return null;
	return {
		r: parseInt(match[1], 16),
		g: parseInt(match[2], 16),
		b: parseInt(match[3], 16),
	};
}

export function rgbToHex(color) {
	return `#${[color.r, color.g, color.b].map((part) => byte(part).toString(16).padStart(2, '0')).join('')}`;
}

export function mixRgb(from, to, weight) {
	const t = Math.max(0, Math.min(1, Number(weight) || 0));
	return {
		r: from.r + (to.r - from.r) * t,
		g: from.g + (to.g - from.g) * t,
		b: from.b + (to.b - from.b) * t,
	};
}

export function relativeLuminance(color) {
	const [r, g, b] = [color.r, color.g, color.b].map((part) => {
		const channel = Math.max(0, Math.min(255, part)) / 255;
		return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
	const first = relativeLuminance(a);
	const second = relativeLuminance(b);
	const lighter = Math.max(first, second);
	const darker = Math.min(first, second);
	return (lighter + 0.05) / (darker + 0.05);
}

function composite(veil, color, alpha) {
	return mixRgb(color, veil, alpha);
}

function rgbaString(color, alpha) {
	return `rgba(${byte(color.r)}, ${byte(color.g)}, ${byte(color.b)}, ${Number(alpha).toFixed(2)})`;
}

function lightenTo(color, target) {
	let result = { ...color };
	for (let step = 0; step < 40 && relativeLuminance(result) < target; step += 1) {
		result = mixRgb(result, WHITE, 0.14);
	}
	return result;
}

function darkenTo(color, target) {
	let result = { ...color };
	for (let step = 0; step < 40 && relativeLuminance(result) > target; step += 1) {
		result = mixRgb(result, BLACK, 0.14);
	}
	return result;
}

// Pushes a colour toward black or white until it clears `target` on every
// background sample (the veiled image colours plus the solid surface).
function ensureContrast(color, backgrounds, target) {
	const meanLuminance =
		backgrounds.reduce((sum, background) => sum + relativeLuminance(background), 0) /
		backgrounds.length;
	const pole = meanLuminance < 0.4 ? WHITE : BLACK;
	let result = { ...color };
	let best = result;
	let bestRatio = 0;
	for (let step = 0; step < 48; step += 1) {
		const ratio = Math.min(...backgrounds.map((bg) => contrastRatio(result, bg)));
		if (ratio > bestRatio) {
			bestRatio = ratio;
			best = result;
		}
		if (ratio >= target) return result;
		result = mixRgb(result, pole, 0.12);
	}
	return best;
}

function closestBackground(color, backgrounds) {
	let closest = backgrounds[0];
	let ratio = Infinity;
	for (const background of backgrounds) {
		const value = contrastRatio(color, background);
		if (value < ratio) {
			ratio = value;
			closest = background;
		}
	}
	return { background: closest, ratio };
}

/**
 * Samples an RGBA buffer. Returns the dominant colours and three text styles,
 * each with a light and a dark variant.
 */
export function analyzeWallpaperPixels(data, width, height) {
	if (!data || !width || !height) return null;
	const buckets = new Map();
	let count = 0;
	let sumR = 0;
	let sumG = 0;
	let sumB = 0;

	for (let index = 0; index < data.length; index += 4) {
		if (data[index + 3] < 40) continue;
		const r = data[index];
		const g = data[index + 1];
		const b = data[index + 2];
		count += 1;
		sumR += r;
		sumG += g;
		sumB += b;
		const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
		const bucket = buckets.get(key);
		if (bucket) {
			bucket.count += 1;
			bucket.r += r;
			bucket.g += g;
			bucket.b += b;
		} else {
			buckets.set(key, { count: 1, r, g, b });
		}
	}
	if (!count) return null;

	const palette = [...buckets.values()]
		.sort((a, b) => b.count - a.count)
		.slice(0, 8)
		.map((bucket) => ({
			hex: rgbToHex({
				r: bucket.r / bucket.count,
				g: bucket.g / bucket.count,
				b: bucket.b / bucket.count,
			}),
			share: bucket.count / count,
		}));
	const dominant = parseHex(palette[0].hex);
	const average = { r: sumR / count, g: sumG / count, b: sumB / count };

	const makeVariant = (mode, veil, alpha, ink, muted) => {
		const samples = [...palette.slice(0, 4).map((entry) => parseHex(entry.hex)), average];
		const backgrounds = samples.map((color) => composite(veil, color, alpha));
		const surface = mode === 'dark' ? { r: 20, g: 28, b: 36 } : WHITE;
		const checked = [...backgrounds, surface];

		const finalInk = ensureContrast(ink, checked, 7);
		const closest = closestBackground(finalInk, checked);
		const mutedBase = mixRgb(finalInk, closest.background, 0.42);
		const finalMuted = ensureContrast(mutedBase, checked, 4.5);
		const ink2 = ensureContrast(mixRgb(finalInk, closest.background, 0.2), checked, 4.5);
		const contrast = Math.min(...checked.map((bg) => contrastRatio(finalInk, bg)));
		const mutedContrast = Math.min(...checked.map((bg) => contrastRatio(finalMuted, bg)));
		const preview = composite(veil, dominant, alpha);

		return {
			tone: mode,
			veil: rgbaString(veil, alpha),
			ink: rgbToHex(finalInk),
			ink2: rgbToHex(ink2),
			muted: rgbToHex(finalMuted),
			contrast: Math.round(contrast * 10) / 10,
			mutedContrast: Math.round(mutedContrast * 10) / 10,
			preview: rgbToHex(preview),
		};
	};

	const neutralLight = makeVariant('light', WHITE, 0.68, INK_LIGHT, MUTED_LIGHT);
	const neutralDark = makeVariant('dark', BLACK, 0.6, INK_DARK, MUTED_DARK);

	const tintLightVeil = lightenTo(dominant, 0.84);
	const tintDarkVeil = darkenTo(dominant, 0.05);
	const tintLight = makeVariant('light', tintLightVeil, 0.74, INK_LIGHT, MUTED_LIGHT);
	const tintDark = makeVariant('dark', tintDarkVeil, 0.66, INK_DARK, MUTED_DARK);

	const imageLight = makeVariant('light', WHITE, 0.64, dominant, MUTED_LIGHT);
	const imageDark = makeVariant('dark', BLACK, 0.58, dominant, MUTED_DARK);

	return {
		dominant: palette[0].hex,
		average: rgbToHex(average),
		palette: palette.slice(0, 6),
		styles: [
			{ id: 'neutral', name: 'Neutral', light: neutralLight, dark: neutralDark },
			{ id: 'tint', name: 'Image tint', light: tintLight, dark: tintDark },
			{ id: 'image', name: 'Image ink', light: imageLight, dark: imageDark },
		],
	};
}

/** The extension/MIME gate shown before any pixels are read. */
export function wallpaperFileProblem(name, type, size) {
	const extension = String(name || '').toLowerCase().split('.').pop() || '';
	if (!EXTENSIONS.includes(extension)) {
		return 'Use a .png or .jpg image. Other file formats are not allowed.';
	}
	const mime = String(type || '').toLowerCase();
	if (mime && mime !== 'image/png' && mime !== 'image/jpeg') {
		return 'Use a .png or .jpg image. Other file formats are not allowed.';
	}
	if (Number.isFinite(Number(size)) && Number(size) > MAX_WALLPAPER_FILE_BYTES) {
		return `Images larger than ${Math.round(MAX_WALLPAPER_FILE_BYTES / 1024 / 1024)} MB are not used.`;
	}
	return null;
}

export function imageFormatFromBytes(bytes) {
	if (!bytes || bytes.length < 4) return null;
	if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
	return null;
}

export async function validateWallpaperFile(file) {
	const problem = wallpaperFileProblem(file?.name, file?.type, file?.size);
	if (problem) throw new Error(problem);
	if (typeof file?.slice !== 'function') throw new Error('Choose a .png or .jpg image.');
	const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
	if (!imageFormatFromBytes(head)) {
		throw new Error('This file is not a PNG or JPG image, whatever its name says.');
	}
}

async function decodeImage(file) {
	if (typeof createImageBitmap === 'function') {
		try {
			return await createImageBitmap(file, { imageOrientation: 'from-image' });
		} catch {
			// Fall back to the image element below.
		}
	}
	if (typeof document === 'undefined' || typeof Image !== 'function') {
		throw new Error('This image could not be opened.');
	}
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const image = new Image();
		image.decoding = 'async';
		image.onload = () => {
			URL.revokeObjectURL(url);
			resolve(image);
		};
		image.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('This image could not be opened.'));
		};
		image.src = url;
	});
}

function drawScaled(source, edge) {
	const width = source.width || source.naturalWidth || 0;
	const height = source.height || source.naturalHeight || 0;
	if (!width || !height) throw new Error('This image could not be opened.');
	const scale = Math.min(1, edge / Math.max(width, height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	const context = canvas.getContext('2d');
	if (!context) throw new Error('This image could not be prepared.');
	context.fillStyle = '#ffffff';
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.imageSmoothingEnabled = true;
	context.imageSmoothingQuality = 'high';
	context.drawImage(source, 0, 0, canvas.width, canvas.height);
	return canvas;
}

export async function prepareWallpaper(file) {
	await validateWallpaperFile(file);
	const source = await decodeImage(file);
	try {
		let dataUrl = '';
		let canvas = null;
		for (const [edge, quality] of [
			[WALLPAPER_MAX_EDGE, 0.82],
			[1400, 0.74],
			[1200, 0.68],
		]) {
			canvas = drawScaled(source, edge);
			dataUrl = canvas.toDataURL('image/jpeg', quality);
			if (dataUrl.length <= MAX_WALLPAPER_DATA_URL) break;
		}
		if (dataUrl.length > MAX_WALLPAPER_DATA_URL) {
			throw new Error('This image is too detailed to store. Try a smaller PNG or JPG.');
		}
		const sample = document.createElement('canvas');
		sample.width = 64;
		sample.height = 64;
		const context = sample.getContext('2d');
		if (!context) throw new Error('This image could not be read.');
		context.drawImage(canvas, 0, 0, 64, 64);
		const analysis = analyzeWallpaperPixels(context.getImageData(0, 0, 64, 64).data, 64, 64);
		if (!analysis) throw new Error('The image has no visible colours to sample.');
		return { dataUrl, analysis };
	} finally {
		source.close?.();
	}
}

function sanitizeVariant(value) {
	if (!value || typeof value !== 'object') return null;
	const veilMatch = String(value.veil || '').match(VEIL);
	if (!veilMatch) return null;
	const channels = veilMatch.slice(1, 4).map(Number);
	if (channels.some((part) => part > 255)) return null;
	const alpha = Number(veilMatch[4]);
	if (!(alpha > 0 && alpha <= 1)) return null;
	const inks = {};
	for (const key of ['ink', 'ink2', 'muted']) {
		const ink = String(value[key] || '');
		if (!HEX.test(ink)) return null;
		inks[key] = ink.toLowerCase();
	}
	const contrast = Number(value.contrast);
	const mutedContrast = Number(value.mutedContrast);
	return {
		veil: `rgba(${channels.join(', ')}, ${Number(alpha.toFixed(2))})`,
		ink: inks.ink,
		ink2: inks.ink2,
		muted: inks.muted,
		contrast: Number.isFinite(contrast) ? Math.round(Math.min(21, Math.max(1, contrast)) * 10) / 10 : 4.5,
		mutedContrast: Number.isFinite(mutedContrast)
			? Math.round(Math.min(21, Math.max(1, mutedContrast)) * 10) / 10
			: 4.5,
	};
}

/** Normalises a stored wallpaper, or returns null when it is not a valid PNG/JPG record. */
export function sanitizeWallpaper(value) {
	if (!value || typeof value !== 'object') return null;
	const image = typeof value.image === 'string' ? value.image.trim() : '';
	if (!IMAGE_DATA_URL.test(image) || image.length > MAX_WALLPAPER_DATA_URL) return null;
	const style = STYLE_IDS.includes(value.style) ? value.style : 'neutral';
	const light = sanitizeVariant(value.light);
	const dark = sanitizeVariant(value.dark);
	if (!light || !dark) return null;
	return { image, style, light, dark };
}

/** CSS custom properties for the active mode, or null without a wallpaper. */
export function wallpaperModeTokens(wallpaper, mode) {
	const clean = sanitizeWallpaper(wallpaper);
	if (!clean) return null;
	const variant = clean[mode === 'dark' ? 'dark' : 'light'];
	const channels = variant.veil.match(/\d+/g).slice(0, 3).map(Number);
	const veilColor = rgbToHex({ r: channels[0], g: channels[1], b: channels[2] });
	return {
		image: clean.image,
		veil: variant.veil,
		veilColor,
		ink: variant.ink,
		ink2: variant.ink2,
		muted: variant.muted,
		meta: `rgb(${channels.join(' ')})`,
	};
}
