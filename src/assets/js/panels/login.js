/**
 * @author Luuxis
 * Luuxis License v1.0 (voir fichier LICENSE pour les détails en FR/EN)
 */
const require = window.require;

const { AZauth, Mojang } = require('minecraft-java-core');
const { ipcRenderer } = require('electron');

import { popup, database, changePanel, accountSelect, addAccount, config, setStatus, pkg, t, list } from '../utils.js';

class Login {
    static id = "login";
    async init(config) {
        this.config = config;
        this.db = new database();
        document.querySelector('.login-version').textContent = t('connexion.version', 'Launcher v{version}', { version: pkg.version });

        let tags = document.querySelector('.login-tags');
        for (let tag of list('connexion.etiquettes', ['Survie & aventure', 'Donjons', 'Événements communautaires'])) {
            if (typeof tag !== 'string' || !tag) continue;
            let span = document.createElement('span');
            span.textContent = tag;
            tags.appendChild(span);
        }
        tags.style.display = tags.children.length ? '' : 'none';

        if (typeof this.config.online == 'boolean') {
            this.config.online ? this.getMicrosoft() : this.getCrack()
        } else if (typeof this.config.online == 'string') {
            if (this.config.online.match(/^(http|https):\/\/[^ "]+$/)) {
                this.getAZauth();
            }
        }
        
        document.querySelector('.cancel-home').addEventListener('click', () => {
            document.querySelector('.cancel-home').style.display = 'none'
            changePanel('settings')
        })
    }

    async getMicrosoft() {
        console.log('Initializing Microsoft login...');
        let popupLogin = new popup();
        let loginHome = document.querySelector('.login-home');
        let microsoftBtn = document.querySelector('.connect-home');
        loginHome.style.display = 'block';

        microsoftBtn.addEventListener("click", () => {
            popupLogin.openPopup({
                title: t('popups.connexion_titre', 'Connexion'),
                content: t('popups.patienter', 'Veuillez patienter…'),
                color: 'var(--color)'
            });

            ipcRenderer.invoke('Microsoft-window', this.config.client_id).then(async account_connect => {
                if (account_connect == 'cancel' || !account_connect) {
                    popupLogin.closePopup();
                    return;
                } else {
                    await this.saveData(account_connect)
                    popupLogin.closePopup();
                }

            }).catch(err => {
                popupLogin.openPopup({
                    title: t('popups.erreur_titre', 'Erreur'),
                    content: err,
                    options: true
                });
            });
        })
    }

    async getCrack() {
        console.log('Initializing offline login...');
        let popupLogin = new popup();
        let loginOffline = document.querySelector('.login-offline');

        let emailOffline = document.querySelector('.email-offline');
        let connectOffline = document.querySelector('.connect-offline');
        loginOffline.style.display = 'block';

        connectOffline.addEventListener('click', async () => {
            if (emailOffline.value.length < 3) {
                popupLogin.openPopup({
                    title: t('popups.erreur_titre', 'Erreur'),
                    content: t('popups.pseudo_trop_court', 'Votre pseudo doit faire au moins 3 caractères.'),
                    options: true
                });
                return;
            }

            if (emailOffline.value.match(/ /g)) {
                popupLogin.openPopup({
                    title: t('popups.erreur_titre', 'Erreur'),
                    content: t('popups.pseudo_espaces', 'Votre pseudo ne doit pas contenir d’espaces.'),
                    options: true
                });
                return;
            }

            let MojangConnect = await Mojang.login(emailOffline.value);

            if (MojangConnect.error) {
                popupLogin.openPopup({
                    title: t('popups.erreur_titre', 'Erreur'),
                    content: MojangConnect.message,
                    options: true
                });
                return;
            }
            await this.saveData(MojangConnect)
            popupLogin.closePopup();
        });
    }

    async getAZauth() {
        console.log('Initializing AZauth login...');
        let AZauthClient = new AZauth(this.config.online);
        let PopupLogin = new popup();
        let loginAZauth = document.querySelector('.login-AZauth');
        let loginAZauthA2F = document.querySelector('.login-AZauth-A2F');

        let AZauthEmail = document.querySelector('.email-AZauth');
        let AZauthPassword = document.querySelector('.password-AZauth');
        let AZauthA2F = document.querySelector('.A2F-AZauth');
        let connectAZauthA2F = document.querySelector('.connect-AZauth-A2F');
        let AZauthConnectBTN = document.querySelector('.connect-AZauth');
        let AZauthCancelA2F = document.querySelector('.cancel-AZauth-A2F');

        loginAZauth.style.display = 'block';

        AZauthConnectBTN.addEventListener('click', async () => {
            PopupLogin.openPopup({
                title: t('popups.connexion_en_cours', 'Connexion en cours…'),
                content: t('popups.patienter', 'Veuillez patienter…'),
                color: 'var(--color)'
            });

            if (AZauthEmail.value == '' || AZauthPassword.value == '') {
                PopupLogin.openPopup({
                    title: t('popups.erreur_titre', 'Erreur'),
                    content: t('popups.champs_vides', 'Veuillez remplir tous les champs.'),
                    options: true
                });
                return;
            }

            let AZauthConnect = await AZauthClient.login(AZauthEmail.value, AZauthPassword.value);

            if (AZauthConnect.error) {
                PopupLogin.openPopup({
                    title: t('popups.erreur_titre', 'Erreur'),
                    content: AZauthConnect.message,
                    options: true
                });
                return;
            } else if (AZauthConnect.A2F) {
                loginAZauthA2F.style.display = 'block';
                loginAZauth.style.display = 'none';
                PopupLogin.closePopup();

                AZauthCancelA2F.addEventListener('click', () => {
                    loginAZauthA2F.style.display = 'none';
                    loginAZauth.style.display = 'block';
                });

                connectAZauthA2F.addEventListener('click', async () => {
                    PopupLogin.openPopup({
                        title: t('popups.connexion_en_cours', 'Connexion en cours…'),
                        content: t('popups.patienter', 'Veuillez patienter…'),
                        color: 'var(--color)'
                    });

                    if (AZauthA2F.value == '') {
                        PopupLogin.openPopup({
                            title: t('popups.erreur_titre', 'Erreur'),
                            content: t('popups.code_vide', 'Veuillez entrer le code de sécurité.'),
                            options: true
                        });
                        return;
                    }

                    AZauthConnect = await AZauthClient.login(AZauthEmail.value, AZauthPassword.value, AZauthA2F.value);

                    if (AZauthConnect.error) {
                        PopupLogin.openPopup({
                            title: t('popups.erreur_titre', 'Erreur'),
                            content: AZauthConnect.message,
                            options: true
                        });
                        return;
                    }

                    await this.saveData(AZauthConnect)
                    PopupLogin.closePopup();
                });
            } else if (!AZauthConnect.A2F) {
                await this.saveData(AZauthConnect)
                PopupLogin.closePopup();
            }
        });
    }

    async saveData(connectionData) {
        // Log de diagnostic temporaire -> %APPDATA%/Eracia-Launcher/launcher-debug.log
        const fs = require('fs');
        let debugLog = async (msg) => {
            try {
                let userData = await ipcRenderer.invoke('path-user-data');
                fs.appendFileSync(`${userData}/launcher-debug.log`, `[${new Date().toISOString()}] ${msg}\n`);
            } catch (e) { /* ignore */ }
        }
        try {
            await debugLog(`login: sauvegarde du compte "${connectionData?.name}" (type=${connectionData?.meta?.type}, error=${JSON.stringify(connectionData?.error) || 'aucune'})`)
            let configClient = await this.db.readData('configClient');
            let account = await this.db.createData('accounts', connectionData)
            await debugLog(`login: compte "${account?.name}" enregistré avec ID=${account?.ID}`)
            let instanceSelect = configClient.instance_selct
            let instancesList = await config.getInstanceList()
            configClient.account_selected = account.ID;

        for (let instance of instancesList) {
            if (instance.whitelistActive) {
                let whitelist = instance.whitelist.find(whitelist => whitelist == account.name)
                if (whitelist !== account.name) {
                    if (instance.name == instanceSelect) {
                        let newInstanceSelect = instancesList.find(i => i.whitelistActive == false)
                        configClient.instance_selct = newInstanceSelect.name
                        await setStatus(newInstanceSelect.status)
                    }
                }
            }
        }

        await this.db.updateData('configClient', configClient);
        await addAccount(account);
        await accountSelect(account);
        await debugLog(`login: configClient mis à jour (account_selected=${configClient.account_selected}), passage au panel home`)
        changePanel('home');
        } catch (err) {
            await debugLog(`login: ERREUR pendant la sauvegarde -> ${err?.message || err}`)
            throw err;
        }
    }
}
export default Login;