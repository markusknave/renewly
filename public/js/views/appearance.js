// Appearance screen: colour mode, one accent, one font, and a wallpaper.
// Changes apply immediately and are saved with the form.

import { ACCENTS, COLOR_MODES, FONTS, appearanceFromSettings } from '../lib/themes.js';
import { WALLPAPER_ACCEPT } from '../lib/wallpaper.js';
import { backLink, esc, icon } from './shared.js';

const MODE_SAMPLE = {
	system: `<span class="mode-split"><span></span><span></span></span>`,
	light: `<span class="mode-flat mode-flat-light"></span>`,
	dark: `<span class="mode-flat mode-flat-dark"></span>`,
};

function modeCard(mode, selected) {
	return `<label class="choice-card${selected === mode.id ? ' is-active' : ''}" data-mode-card="${mode.id}">
		<input type="radio" name="colorMode" value="${mode.id}" data-mode-choice${selected === mode.id ? ' checked' : ''} />
		<span class="choice-preview" aria-hidden="true">${MODE_SAMPLE[mode.id] || ''}</span>
		<span class="choice-copy"><strong>${esc(mode.name)}</strong></span>
		<span class="choice-check">${icon('check')}</span>
	</label>`;
}

function accentSwatch(accent, selected) {
	return `<label class="accent-swatch${selected === accent.id ? ' is-active' : ''}" data-accent-swatch="${accent.id}" title="${esc(accent.name)}">
		<input type="radio" name="accent" value="${accent.id}" data-accent-choice${selected === accent.id ? ' checked' : ''} />
		<span class="accent-dot" style="--swatch:${esc(accent.light)};--swatch-dark:${esc(accent.dark)}"><span class="accent-tick">${icon('check')}</span></span>
		<span class="accent-name">${esc(accent.name)}</span>
	</label>`;
}

function fontRow(font, selected) {
	return `<label class="font-row${selected === font.id ? ' is-active' : ''}" data-font-card="${font.id}">
		<input type="radio" name="font" value="${font.id}" data-font-choice${selected === font.id ? ' checked' : ''} />
		<span class="font-sample" style="font-family:${esc(font.stack)}">Aa</span>
		<span class="font-copy"><strong style="font-family:${esc(font.stack)}">${esc(font.name)}</strong><span class="meta">${esc(font.note)}</span></span>
		<span class="font-check">${icon('check')}</span>
	</label>`;
}

const WALLPAPER_STYLE_NAMES = { neutral: 'Neutral', tint: 'Image tint', image: 'Image ink' };

function wallpaperPalette(palette = []) {
	return palette
		.map(
			(entry) =>
				`<span class="wallpaper-swatch" style="background:${esc(entry.hex)}" title="${esc(
					entry.hex
				)} · ${Math.round(entry.share * 100)}%"></span>`
		)
		.join('');
}

function wallpaperStyleCard(style, selected) {
	const light = style.light;
	const dark = style.dark;
	return `<label class="choice-card${selected === style.id ? ' is-active' : ''}" data-wallpaper-card="${esc(style.id)}">
		<input type="radio" name="wallpaperStyle" value="${esc(style.id)}" data-wallpaper-style${selected === style.id ? ' checked' : ''} />
		<span class="wallpaper-split" aria-hidden="true">
			<span style="background:${esc(light.preview)};color:${esc(light.ink)}">Aa</span>
			<span style="background:${esc(dark.preview)};color:${esc(dark.ink)}">Aa</span>
		</span>
		<span class="choice-copy">
			<strong>${esc(style.name)}</strong>
			<span class="meta">Light ${light.contrast}:1 · Dark ${dark.contrast}:1</span>
		</span>
		<span class="choice-check">${icon('check')}</span>
	</label>`;
}

function wallpaperSection(settings, draft, mode) {
	if (draft) {
		const { analysis } = draft;
		const selected = draft.styleId || 'neutral';
		return `<section class="section-block" id="wallpaper-section">
			<div class="section-head"><h2 class="section-title">Wallpaper</h2><span class="pill">Preview</span></div>
			<div class="wallpaper-draft">
				<img class="wallpaper-preview" src="${esc(draft.dataUrl)}" alt="Wallpaper preview" />
				<p class="hint">Colours found <span class="wallpaper-palette">${wallpaperPalette(
					analysis.palette
				)}</span> Dominant ${esc(analysis.dominant)} · average ${esc(analysis.average)}. Text colours are checked against the image and the card surface in both modes.</p>
				<div class="choice-grid wallpaper-styles">${analysis.styles
					.map((style) => wallpaperStyleCard(style, selected))
					.join('')}</div>
				<div class="form-actions">
					<button type="button" class="btn btn-secondary" data-action="discard-wallpaper">Discard</button>
					<button type="button" class="btn btn-primary" data-action="apply-wallpaper">${icon(
						'check'
					)} Apply wallpaper</button>
				</div>
			</div>
		</section>`;
	}

	if (settings.wallpaper) {
		const wallpaper = settings.wallpaper;
		const variant = wallpaper[mode === 'dark' ? 'dark' : 'light'] || wallpaper.light;
		const name = WALLPAPER_STYLE_NAMES[wallpaper.style] || WALLPAPER_STYLE_NAMES.neutral;
		return `<section class="section-block" id="wallpaper-section">
			<h2 class="section-title">Wallpaper</h2>
			<div class="wallpaper-applied">
				<span class="wallpaper-thumb" style="background-image:url(&quot;${esc(
					wallpaper.image
				)}&quot;)" aria-hidden="true"></span>
				<span class="wallpaper-copy">
					<strong>Wallpaper on</strong>
					<span class="meta">${esc(name)} · text ${variant.contrast}:1 in ${esc(mode)}</span>
				</span>
				<button type="button" class="btn btn-secondary" data-action="remove-wallpaper">${icon(
					'trash'
				)} Remove</button>
			</div>
			<label class="wallpaper-pick">
				<input type="file" id="wallpaper-file" accept="${WALLPAPER_ACCEPT}" hidden />
				<span class="btn btn-secondary">${icon('upload')} Replace image</span>
			</label>
			<p class="hint">The image stays on this device and travels with JSON backups. PNG and JPG only.</p>
		</section>`;
	}

	return `<section class="section-block" id="wallpaper-section">
		<h2 class="section-title">Wallpaper</h2>
		<label class="wallpaper-pick">
			<input type="file" id="wallpaper-file" accept="${WALLPAPER_ACCEPT}" hidden />
			<span class="btn btn-secondary">${icon('upload')} Choose a PNG or JPG</span>
		</label>
		<p class="hint">Only PNG and JPG are accepted. Renewly reads the image’s main colours and suggests checked text colours before anything is applied; the image never leaves this device.</p>
	</section>`;
}

export function appearanceView({ settings = {}, wallpaperDraft = null }) {
	const { colorMode, accent, font, mode } = appearanceFromSettings(settings);
	return `${backLink('#/more', 'More')}
	<div class="page-head">
		<div><h1>Appearance</h1><p class="muted">Light, dark, or follow the phone. One accent, one font, and an optional wallpaper.</p></div>
	</div>

	<form class="stack appearance-form" data-form="appearance">
		<section class="section-block">
			<h2 class="section-title">Theme</h2>
			<div class="choice-grid">${COLOR_MODES.map((entry) => modeCard(entry, colorMode)).join('')}</div>
			<p class="hint" data-mode-resolved>${
				colorMode === 'system'
					? `System is currently ${mode}.`
					: 'This stays fixed whatever the phone does.'
			}</p>
		</section>

		<section class="section-block">
			<h2 class="section-title">Accent</h2>
			<div class="swatch-row">${ACCENTS.map((entry) => accentSwatch(entry, accent)).join('')}</div>
			<p class="hint">Used for the primary action, the active tab, and focus. Nothing else is coloured.</p>
		</section>

		<section class="section-block">
			<h2 class="section-title">Font</h2>
			<div class="font-list">${FONTS.map((entry) => fontRow(entry, font.id)).join('')}</div>
			<p class="hint">Fonts are bundled with the app, so they work offline in the Android build. Inter is the default.</p>
		</section>

		${wallpaperSection(settings, wallpaperDraft, mode)}

		<div class="form-actions">
			<a class="btn btn-secondary" href="#/more">Cancel</a>
			<button class="btn btn-primary" type="submit">${icon('check')} Save appearance</button>
		</div>
	</form>`;
}
