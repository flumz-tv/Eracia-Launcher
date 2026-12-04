/**
 * @author Luuxis
 * Luuxis License v1.0 (voir fichier LICENSE pour les détails en FR/EN)
 */

const require = window.require;

const { ipcRenderer } = require('electron')
const { Status } = require('minecraft-java-core')
const fs = require('fs');
const pkg = require('../package.json');

import config from './utils/config.js';
import database from './utils/database.js';
import logger from './utils/logger.js';
import popup from './utils/popup.js';
import { skin2D } from './utils/skin.js';
import slider from './utils/slider.js';
import { setTexts, getText, t, th, list, applyTexts, safeUrl } from './utils/texts.js';
import { applyTheme, randomBackground } from './utils/theme.js';

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

async function setBackground(theme) {
    if (typeof theme == 'undefined') {
        let databaseLauncher = new database();
        let configClient = await databaseLauncher.readData('configClient');
        theme = configClient?.launcher_config?.theme || "auto"
        theme = await ipcRenderer.invoke('is-dark-theme', theme).then(res => res)
    }
    let background
    let body = document.body;
    body.className = theme ? 'dark global' : 'light global';
    if (fs.existsSync(`${__dirname}/assets/images/background/easterEgg`) && Math.random() < 0.005) {
        let backgrounds = fs.readdirSync(`${__dirname}/assets/images/background/easterEgg`);
        let Background = backgrounds[Math.floor(Math.random() * backgrounds.length)];
        background = `url(./assets/images/background/easterEgg/${Background})`;
    } else if (randomBackground()) {
        // Fonds d'écran choisis dans theme.json (serveur web)
        background = `url("${randomBackground()}")`;
    } else if (fs.existsSync(`${__dirname}/assets/images/background/${theme ? 'dark' : 'light'}`)) {
        let backgrounds = fs.readdirSync(`${__dirname}/assets/images/background/${theme ? 'dark' : 'light'}`);
        let Background = backgrounds[Math.floor(Math.random() * backgrounds.length)];
        background = `url(./assets/images/background/${theme ? 'dark' : 'light'}/${Background})`;
    }
    body.style.backgroundImage = background ? background : theme ? '#000' : '#fff';
    body.style.backgroundSize = 'cover';
    body.style.backgroundPosition = 'center';
}

async function changePanel(id) {
    let panel = document.querySelector(`.${id}`);
    let active = document.querySelector(`.active`)
    if (active) active.classList.toggle("active");
    panel.classList.add("active");
}

async function appdata() {
    return await ipcRenderer.invoke('appData').then(path => path)
}

async function addAccount(data) {
    let skin = false
    if (data?.profile?.skins[0]?.base64) skin = await new skin2D().creatHeadTexture(data.profile.skins[0].base64);
    let div = document.createElement("div");
    div.classList.add("account");
    div.id = data.ID;
    div.innerHTML = `
        <div class="profile-image" ${skin ? 'style="background-image: url(' + skin + ');"' : ''}></div>
        <div class="profile-infos">
            <div class="profile-pseudo">${escapeHtml(data.name)}</div>
            <div class="profile-uuid">${escapeHtml(accountTypeLabel(data))}</div>
        </div>
        <div class="delete-profile" id="${data.ID}">
            <div class="icon-account-delete delete-profile-icon"></div>
        </div>
    `
    return document.querySelector('.accounts-list').appendChild(div);
}

async function accountSelect(data) {
    let account = document.getElementById(`${data.ID}`);
    let activeAccount = document.querySelector('.account-select')

    if (activeAccount) activeAccount.classList.toggle('account-select');
    account.classList.add('account-select');
    let playerName = document.querySelector('.player-name');
    let playerType = document.querySelector('.player-type');
    if (playerName) playerName.textContent = data?.name || 'Joueur';
    if (playerType) playerType.textContent = accountTypeLabel(data);
    if (data?.profile?.skins[0]?.base64) headplayer(data.profile.skins[0].base64);
}

function accountTypeLabel(data) {
    let type = data?.meta?.type;
    if (type === 'Xbox') return t('comptes.type_microsoft', 'Compte Microsoft');
    if (type === 'AZauth') return t('comptes.type_site', 'Compte du site');
    if (type === 'Mojang') return data?.meta?.online === false ? t('comptes.type_hors_ligne', 'Mode hors-ligne') : t('comptes.type_mojang', 'Compte Mojang');
    return t('comptes.type_inconnu', 'Compte joueur');
}

async function headplayer(skinBase64) {
    let skin = await new skin2D().creatHeadTexture(skinBase64);
    document.querySelector(".player-head").style.backgroundImage = `url(${skin})`;
}

let statusInterval = null;

async function setStatus(opt) {
    let statusBlocks = document.querySelectorAll('.server-status');
    let statusLabel = document.querySelector('.server-status-label');
    let statusText = document.querySelector('.server-status-text');
    let nameServerElement = document.querySelector('.server-status-name');

    const setPlayers = (count) => {
        let word = count > 1 ? t('accueil.mot_joueurs', 'joueurs') : t('accueil.mot_joueur', 'joueur');
        document.querySelectorAll('.players-some').forEach(el => {
            el.innerHTML = th('accueil.joueurs', '**{nombre} {joueurs}** en ligne en ce moment', { nombre: count, joueurs: word });
        });
        document.querySelectorAll('.hero-players').forEach(el => el.classList.toggle('empty', !count));
    };

    const setOffline = () => {
        statusBlocks.forEach(el => el.classList.add('offline'));
        if (statusLabel) statusLabel.textContent = t('statut.hors_ligne', 'Serveur hors ligne');
        if (statusText) statusText.textContent = t('statut.injoignable', 'Impossible de joindre le serveur');
        setPlayers(0);
    };

    if (!opt) return setOffline();

    let { ip, port, nameServer } = opt;
    if (nameServerElement && nameServer) nameServerElement.textContent = nameServer;
    let status = new Status(ip, port);
    let statusServer = await status.getStatus().then(res => res).catch(err => err);

    if (!statusServer.error) {
        statusBlocks.forEach(el => el.classList.remove('offline'));
        if (statusLabel) statusLabel.textContent = t('statut.en_ligne', 'Serveur en ligne');
        if (statusText) statusText.textContent = t('statut.details', '{ms} ms · {nombre} / {max} joueurs', {
            ms: statusServer.ms,
            nombre: statusServer.playersConnect,
            max: statusServer.playersMax ?? '?'
        });
        setPlayers(statusServer.playersConnect);
    } else {
        setOffline();
    }
}

async function startStatusLoop(opt, everyMs = 1000) {
    if (!opt) return setStatus(opt);
    if (statusInterval) clearInterval(statusInterval);
    const ping = () => setStatus(opt);
    await ping();              // ping immédiat
    statusInterval = setInterval(ping, everyMs);
}

function stopStatusLoop() {
    if (statusInterval) clearInterval(statusInterval);
    statusInterval = null;
}

export {
    appdata as appdata,
    changePanel as changePanel,
    config as config,
    database as database,
    logger as logger,
    popup as popup,
    setBackground as setBackground,
    skin2D as skin2D,
    addAccount as addAccount,
    accountSelect as accountSelect,
    slider as Slider,
    pkg as pkg,
    setStatus as setStatus,
    startStatusLoop,
    stopStatusLoop,
    setTexts,
    getText,
    t,
    th,
    list,
    applyTexts,
    safeUrl,
    applyTheme,
    randomBackground
}