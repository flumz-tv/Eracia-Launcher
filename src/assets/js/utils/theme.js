/**
 * Apparence du launcher, modifiable depuis le serveur web
 * (launcher/theme-launcher/theme.json) : couleurs et fonds d'écran.
 *
 * Seules quelques couleurs de base sont demandées ; les nuances (survol, contours,
 * texte lisible sur fond clair ou sombre) sont calculées ici.
 * Une couleur absente, invalide ou identique à la couleur d'origine ne change rien.
 */

import { safeUrl } from './texts.js';

const DEFAULTS = {
    principale: '#ff6fae',
    fond_sombre: '#0f0a13',
    fond_clair: '#f6f1f7',
    or: '#ffc861',
    en_ligne: '#4ade80',
    hors_ligne: '#ff5d73'
};

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

let backgrounds = [];

function parseHex(value) {
    if (typeof value !== 'string') return null;
    let hex = value.trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.split('').map(c => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
    return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
}

const toHex = (rgb) => '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
const mix = (a, b, amount) => a.map((c, i) => c + (b[i] - c) * amount);
const triplet = (rgb) => rgb.map(Math.round).join(', ');
const rgba = (rgb, alpha) => `rgba(${triplet(rgb)}, ${alpha})`;

function luminance(rgb) {
    let [r, g, b] = rgb.map(c => {
        c /= 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
    let [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
}

// Éclaircit (vers le blanc) ou assombrit (vers le noir) jusqu'à être lisible sur `background`
function readableOn(color, background, toward, start = 0) {
    for (let amount = start; amount <= 1; amount += 0.05) {
        let candidate = mix(color, toward, amount);
        if (contrast(candidate, background) >= 4.5) return candidate;
    }
    return toward;
}

// Couleur fournie et différente de celle d'origine ?
function custom(colors, key) {
    let rgb = parseHex(colors?.[key]);
    if (!rgb) return null;
    return toHex(rgb) === DEFAULTS[key] ? null : rgb;
}

function cssBlock(selector, vars) {
    let lines = Object.entries(vars).map(([name, value]) => `    ${name}: ${value};`);
    return lines.length ? `${selector} {\n${lines.join('\n')}\n}` : '';
}

function applyTheme(data, baseUrl) {
    let theme = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    let colors = theme.couleurs && typeof theme.couleurs === 'object' ? theme.couleurs : {};
    let global = {}, dark = {}, light = {};

    let darkBg = custom(colors, 'fond_sombre');
    let lightBg = custom(colors, 'fond_clair');
    let darkBase = darkBg || parseHex(DEFAULTS.fond_sombre);
    let lightBase = lightBg || parseHex(DEFAULTS.fond_clair);

    if (darkBg) {
        global['--scrim'] = triplet(darkBg);
        dark['--background'] = toHex(darkBg);
        dark['--backdrop'] = rgba(darkBg, 0.8);
        dark['--surface'] = dark['--background-transparent'] = rgba(mix(darkBg, WHITE, 0.03), 0.84);
        dark['--surface-strong'] = rgba(mix(darkBg, WHITE, 0.05), 0.97);
    }

    if (lightBg) {
        light['--background'] = toHex(lightBg);
        light['--backdrop'] = rgba(lightBg, 0.82);
        light['--surface'] = light['--background-transparent'] = rgba(mix(lightBg, WHITE, 0.35), 0.9);
        light['--surface-strong'] = rgba(mix(lightBg, WHITE, 0.6), 0.98);
    }

    let accent = custom(colors, 'principale');
    if (accent) {
        let hex = toHex(accent);
        global['--accent'] = global['--element-color'] = hex;
        global['--accent-rgb'] = triplet(accent);
        global['--accent-hover'] = toHex(mix(accent, WHITE, 0.15));
        global['--accent-soft'] = rgba(accent, 0.16);
        global['--accent-line'] = rgba(accent, 0.6);
        global['--accent-glow'] = rgba(accent, 0.35);
        global['--accent-tint'] = toHex(mix(accent, WHITE, 0.85));
        global['--accent-on-image'] = toHex(readableOn(accent, darkBase, WHITE, 0.4));
    }
    if (accent || darkBg) dark['--accent-text'] = toHex(readableOn(accent || parseHex(DEFAULTS.principale), darkBase, WHITE, 0.3));
    if (accent || lightBg) light['--accent-text'] = toHex(readableOn(accent || parseHex(DEFAULTS.principale), lightBase, BLACK));

    // Texte posé sur la couleur principale : "auto", ou une couleur
    let ink = parseHex(colors.texte_sur_principale);
    if (ink) global['--accent-ink'] = toHex(ink);
    else if (accent) {
        let darkInk = mix(accent, BLACK, 0.83);
        global['--accent-ink'] = toHex(contrast(darkInk, accent) >= contrast(WHITE, accent) ? darkInk : WHITE);
    }

    let gold = custom(colors, 'or');
    if (gold) {
        global['--gold-dot'] = toHex(gold);
        global['--gold'] = toHex(readableOn(gold, darkBase, WHITE, 0.3));
        global['--gold-soft'] = rgba(gold, 0.14);
        global['--gold-line'] = rgba(gold, 0.42);
    }

    let online = custom(colors, 'en_ligne');
    if (online) {
        global['--online'] = toHex(online);
        global['--online-rgb'] = triplet(online);
        global['--online-on-image'] = toHex(readableOn(online, darkBase, WHITE, 0.4));
    }
    if (online || darkBg) dark['--online-text'] = toHex(readableOn(online || parseHex(DEFAULTS.en_ligne), darkBase, WHITE, 0.3));
    if (online || lightBg) light['--online-text'] = toHex(readableOn(online || parseHex(DEFAULTS.en_ligne), lightBase, BLACK));

    let offline = custom(colors, 'hors_ligne');
    if (offline) {
        global['--offline'] = toHex(offline);
        global['--offline-rgb'] = triplet(offline);
    }

    let css = [cssBlock('.global', global), cssBlock('.dark', dark), cssBlock('.light', light)].filter(Boolean).join('\n');
    let style = document.getElementById('theme-distant');
    if (css) {
        if (!style) {
            style = document.createElement('style');
            style.id = 'theme-distant';
            document.head.appendChild(style);
        }
        style.textContent = css;
    } else if (style) {
        style.remove();
    }

    // Fonds d'écran : adresses complètes ou chemins relatifs au dossier de theme.json
    backgrounds = (Array.isArray(theme.fonds_ecran) ? theme.fonds_ecran : [])
        .map(image => {
            if (typeof image !== 'string' || !image.trim()) return null;
            try { return safeUrl(new URL(image.trim(), baseUrl).toString()); } catch { return null; }
        })
        .filter(Boolean);
}

function getBackgrounds() {
    return backgrounds;
}

function randomBackground() {
    return backgrounds.length ? backgrounds[Math.floor(Math.random() * backgrounds.length)] : null;
}

export { applyTheme, getBackgrounds, randomBackground };
