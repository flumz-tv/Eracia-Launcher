/**
 * @author Luuxis
 * Luuxis License v1.0 (voir fichier LICENSE pour les détails en FR/EN)
 */

const require = window.require;

const { ipcRenderer } = require('electron');
const pkg = require('../package.json');
const os = require('os');
import { config, database, setTexts, applyTexts, t, list, applyTheme, randomBackground } from './utils.js';
const nodeFetch = require("node-fetch");

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[char]));
}

function toSafeHttpUrl(value) {
    if (typeof value !== 'string') return null;
    try {
        const parsed = new URL(value);
        return ['https:', 'http:'].includes(parsed.protocol) ? parsed.toString() : null;
    } catch {
        return null;
    }
}


class Splash {
    constructor() {
        this.splash = document.querySelector(".splash");
        this.splashMessage = document.querySelector(".splash-message");
        this.splashAuthor = document.querySelector(".splash-author");
        this.message = document.querySelector(".message");
        this.progress = document.querySelector(".progress");
        document.addEventListener('DOMContentLoaded', async () => {
            // Textes et apparence du serveur web (2,5 s max, sinon valeurs par défaut)
            let [remoteTexts, remoteTheme] = await Promise.all([
                Promise.race([config.getTexts(), sleep(2500).then(() => ({}))]),
                Promise.race([config.getTheme(), sleep(2500).then(() => ({}))])
            ]);
            setTexts(remoteTexts);
            applyTexts(document);
            applyTheme(remoteTheme, config.getThemeUrl());
            let background = randomBackground();
            if (background) {
                document.querySelector('.splash-bg').style.backgroundImage =
                    `linear-gradient(180deg, rgba(var(--scrim), .55) 0%, rgba(var(--scrim), .82) 45%, rgba(var(--scrim), .97) 72%), url("${background}")`;
            }
            let databaseLauncher = new database();
            let configClient = await databaseLauncher.readData('configClient');
            let theme = configClient?.launcher_config?.theme || "auto"
            let isDarkTheme = await ipcRenderer.invoke('is-dark-theme', theme).then(res => res)
            document.body.className = isDarkTheme ? 'dark global' : 'light global';
            if (process.platform == 'win32') ipcRenderer.send('update-window-progress-load')
            this.startAnimation()
        });
    }

    async startAnimation() {
        let tips = list('splash.astuces', [
            "Allouez au moins 4 Go de RAM dans les réglages pour un jeu fluide.",
            "Les événements de la communauté sont annoncés en avant-première sur le Discord.",
            "Votre compte reste enregistré : un clic sur Jouer et c’est parti.",
            "Plusieurs comptes ? Changez-en depuis la barre de jeu, en bas de l’accueil."
        ]).filter(tip => typeof tip === 'string' && tip);
        let tip = tips.length ? tips[Math.floor(Math.random() * tips.length)] : '';
        this.splashMessage.textContent = tip;
        this.splashAuthor.children[0].textContent = tip ? t('splash.astuce_titre', 'Astuce') : '';
        let version = document.querySelector(".splash-version");
        if (version) version.textContent = t('splash.version', 'Launcher v{version}', { version: pkg.version });
        await sleep(100);
        document.querySelector("#splash").style.display = "block";
        await sleep(500);
        this.splash.classList.add("opacity");
        await sleep(500);
        this.splash.classList.add("translate");
        this.splashMessage.classList.add("opacity");
        this.splashAuthor.classList.add("opacity");
        this.message.classList.add("opacity");
        await sleep(1000);
        this.checkUpdate();
    }

    async checkUpdate() {
        this.setStatus(t('splash.recherche', 'Recherche de mise à jour…'));

        ipcRenderer.invoke('update-app').then().catch(err => {
            return this.shutdown(t('splash.erreur_maj', 'Erreur lors de la recherche de mise à jour :\n{erreur}', { erreur: err.message }));
        });

        ipcRenderer.on('updateAvailable', () => {
            this.setStatus(t('splash.maj_disponible', 'Mise à jour disponible !'));
            if (os.platform() == 'win32') {
                this.toggleProgress();
                ipcRenderer.send('start-update');
            }
            else return this.dowloadUpdate();
        })

        ipcRenderer.on('error', (event, err) => {
            if (err) return this.shutdown(`${err.message}`);
        })

        ipcRenderer.on('download-progress', (event, progress) => {
            ipcRenderer.send('update-window-progress', { progress: progress.transferred, size: progress.total })
            this.setProgress(progress.transferred, progress.total);
        })

        ipcRenderer.on('update-not-available', () => {
            console.error("Mise à jour non disponible");
            this.maintenanceCheck();
        })
    }

    getLatestReleaseForOS(os, preferredFormat, asset) {
        return asset.filter(asset => {
            const name = asset.name.toLowerCase();
            const isOSMatch = name.includes(os);
            const isFormatMatch = name.endsWith(preferredFormat);
            return isOSMatch && isFormatMatch;
        }).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
    }

    async dowloadUpdate() {
        const repoURL = pkg.repository.url.replace("git+", "").replace(".git", "").replace("https://github.com/", "").split("/");
        const githubAPI = await nodeFetch('https://api.github.com').then(res => res.json()).catch(err => err);

        const githubAPIRepoURL = githubAPI.repository_url.replace("{owner}", repoURL[0]).replace("{repo}", repoURL[1]);
        const githubAPIRepo = await nodeFetch(githubAPIRepoURL).then(res => res.json()).catch(err => err);

        const releases_url = await nodeFetch(githubAPIRepo.releases_url.replace("{/id}", '')).then(res => res.json()).catch(err => err);
        const latestRelease = releases_url[0].assets;
        let latest;

        if (os.platform() == 'darwin') latest = this.getLatestReleaseForOS('mac', '.dmg', latestRelease);
        else if (os == 'linux') latest = this.getLatestReleaseForOS('linux', '.appimage', latestRelease);


        this.setStatus(`${escapeHtml(t('splash.maj_disponible', 'Mise à jour disponible !'))}<br><div class="download-update">${escapeHtml(t('splash.telecharger', 'Télécharger'))}</div>`, true);
        document.querySelector(".download-update").addEventListener("click", () => {
            const safeUrl = toSafeHttpUrl(latest?.browser_download_url);
            if (!safeUrl) return this.shutdown(t('splash.lien_invalide', 'Lien de téléchargement invalide.'));
            ipcRenderer.send('open-external-url', safeUrl);
            return this.shutdown(t('splash.telechargement', 'Téléchargement en cours…'));
        });
    }


    async maintenanceCheck() {
        config.GetConfig().then(res => {
            if (res.maintenance) return this.shutdown(res.maintenance_message);
            this.startLauncher();
        }).catch(e => {
            console.error(e);
            return this.shutdown(t('splash.hors_ligne', 'Aucune connexion internet détectée,\nveuillez réessayer ultérieurement.'));
        })
    }

    startLauncher() {
        this.setStatus(t('splash.demarrage', 'Démarrage du launcher'));
        ipcRenderer.send('main-window-open');
        ipcRenderer.send('update-window-close');
    }

    shutdown(text) {
        const stopIn = (seconds) => `${text}\n${t('splash.arret', 'Arrêt dans {secondes} s', { secondes: seconds })}`;
        this.setStatus(stopIn(5));
        let i = 4;
        setInterval(() => {
            this.setStatus(stopIn(i--));
            if (i < 0) ipcRenderer.send('update-window-close');
        }, 1000);
    }

    setStatus(text, allowHtml = false) {
        if (allowHtml) {
            this.message.innerHTML = text;
            return;
        }
        this.message.innerHTML = escapeHtml(text).replace(/\n/g, '<br>');
    }

    toggleProgress() {
        if (this.progress.classList.toggle("show")) this.setProgress(0, 1);
    }

    setProgress(value, max) {
        this.progress.value = value;
        this.progress.max = max;
    }
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.keyCode == 73 || e.keyCode == 123) {
        ipcRenderer.send("update-window-dev-tools");
    }
})
new Splash();