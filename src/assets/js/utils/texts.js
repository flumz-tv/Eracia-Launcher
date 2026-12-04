/**
 * Textes de l'interface, modifiables depuis le serveur web
 * (launcher/texts-launcher/texts.json).
 *
 * - Dans le HTML : data-ui="cle" (contenu), data-ui-placeholder, data-ui-title, data-ui-url (lien).
 * - Dans le JS : t('cle', 'texte par défaut', { variable }) pour du texte brut,
 *   th(...) pour du HTML (gras avec **texte**, retour à la ligne avec \n).
 * - Une valeur absente ou d'un autre type garde le texte par défaut ; une chaîne vide masque l'élément.
 */

let texts = {};

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

function safeUrl(value) {
    if (typeof value !== 'string') return null;
    try {
        const parsed = new URL(value);
        return ['https:', 'http:'].includes(parsed.protocol) ? parsed.toString() : null;
    } catch {
        return null;
    }
}

function setTexts(data) {
    texts = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

function getText(key) {
    return key.split('.').reduce((node, part) => (node && typeof node === 'object') ? node[part] : undefined, texts);
}

function fill(value, vars = {}, escape = false) {
    return value.replace(/\{(\w+)\}/g, (match, name) => {
        if (!(name in vars)) return match;
        return escape ? escapeHtml(vars[name]) : String(vars[name]);
    });
}

function formatHtml(value, vars = {}) {
    return fill(escapeHtml(value), vars, true)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
}

// Texte brut (textContent, popups, attributs)
function t(key, fallback, vars = {}) {
    let value = getText(key);
    if (typeof value !== 'string') value = fallback;
    return fill(String(value ?? ''), vars).replace(/\*\*/g, '');
}

// Texte mis en forme (innerHTML)
function th(key, fallback, vars = {}) {
    let value = getText(key);
    if (typeof value !== 'string') value = fallback;
    return formatHtml(String(value ?? ''), vars);
}

// Liste (liens, étiquettes, astuces) : la valeur du serveur si c'est un tableau, sinon la liste par défaut
function list(key, fallback = []) {
    let value = getText(key);
    return Array.isArray(value) ? value : fallback;
}

function applyTexts(root = document) {
    root.querySelectorAll('[data-ui]').forEach(el => {
        let value = getText(el.dataset.ui);
        if (typeof value !== 'string') return;
        if (value === '') el.style.display = 'none';
        else el.innerHTML = formatHtml(value);
    });

    root.querySelectorAll('[data-ui-placeholder]').forEach(el => {
        let value = getText(el.dataset.uiPlaceholder);
        if (typeof value === 'string') el.setAttribute('placeholder', value);
    });

    root.querySelectorAll('[data-ui-title]').forEach(el => {
        let value = getText(el.dataset.uiTitle);
        if (typeof value === 'string') el.setAttribute('title', value);
    });

    root.querySelectorAll('[data-ui-url]').forEach(el => {
        let value = safeUrl(getText(el.dataset.uiUrl));
        if (value) el.dataset.url = value;
    });

    // Badges : data-badge="cle" -> cle.texte + cle.couleur (rose, vert, or, aucun)
    root.querySelectorAll('[data-badge]').forEach(el => {
        let key = el.dataset.badge;
        let label = getText(`${key}.texte`);
        let color = getText(`${key}.couleur`);
        if (!['rose', 'vert', 'or', 'aucun'].includes(color)) color = 'rose';
        let textEl = el.querySelector('.chip-text');
        if (typeof label === 'string' && textEl) textEl.innerHTML = formatHtml(label);
        el.classList.remove('chip-rose', 'chip-vert', 'chip-or');
        el.classList.add(`chip-${color}`);
        el.style.display = (color === 'aucun' || label === '') ? 'none' : '';
    });
}

export { setTexts, getText, t, th, list, applyTexts, escapeHtml, safeUrl };
