/**
 * @author Luuxis
 * Luuxis License v1.0 (voir fichier LICENSE pour les détails en FR/EN)
 */
const require = window.require;

import { config, database, logger, changePanel, appdata, startStatusLoop, pkg, popup, t, th, list } from '../utils.js'

const { Launch } = require('minecraft-java-core')
const { ipcRenderer } = require('electron')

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

class Home {
    static id = "home";
    async init(config) {
        this.config = config;
        this.db = new database();
        this.news()
        this.socialLick()
        this.instancesSelect()
        this.navigation()
    }

    navigation() {
        document.querySelector('.settings-btn').addEventListener('click', () => changePanel('settings'))

        document.querySelector('.player-options').addEventListener('click', () => {
            document.querySelector('.settings #account')?.click()
            changePanel('settings')
        })

        // Boutons sous le titre : liste "accueil.liens" de texts.json ([{ "texte": "...", "url": "https://..." }])
        let actions = document.querySelector('.hero-actions')
        let links = list('accueil.liens', [{ texte: 'Rejoindre le Discord', url: 'https://discord.gg/suyume' }])
        for (let link of links) {
            let url = toSafeHttpUrl(link?.url)
            if (!url || typeof link?.texte !== 'string' || !link.texte) continue
            let button = document.createElement('button')
            button.className = 'btn-ghost social-block'
            button.dataset.url = url
            button.textContent = link.texte
            actions.appendChild(button)
        }
        actions.style.display = actions.children.length ? '' : 'none'
    }

    // Image d'une actualité : URL complète, ou chemin relatif au dossier de news.json (ex. "images/saison3.jpg")
    newsImage(image) {
        if (typeof image !== 'string' || !image.trim()) return null
        try {
            return toSafeHttpUrl(new URL(image.trim(), config.getNewsUrl()).toString())
        } catch {
            return null
        }
    }

    newsCard({ title, content, author, day, month, image = null, featured = false }) {
        let blockNews = document.createElement('article');
        blockNews.classList.add('news-block');
        if (featured) blockNews.classList.add('news-featured');
        let date = [day, month].filter(Boolean).join(' ')
        blockNews.innerHTML = `
            <div class="news-meta">
                <span class="news-date">${escapeHtml(date)}</span>
                ${featured ? `<span class="news-badge">${escapeHtml(t('actualites.a_la_une', 'À la une'))}</span>` : ''}
            </div>
            <h3 class="news-title">${escapeHtml(title)}</h3>
            <div class="news-content bbWrapper"><p>${content}</p></div>
            <div class="news-footer">
                <span class="news-author">${author ? escapeHtml(t('actualites.auteur', 'Par {auteur}', { auteur: author })) : ''}</span>
                <span class="news-more">${escapeHtml(t('actualites.lire', 'Lire la suite'))}</span>
            </div>`

        if (image) {
            blockNews.classList.add('has-image')
            let img = document.createElement('img')
            img.className = 'news-image'
            img.alt = ''
            img.loading = 'lazy'
            img.addEventListener('error', () => {
                img.remove()
                blockNews.classList.remove('has-image')
            })
            img.src = image
            blockNews.prepend(img)
        }

        blockNews.addEventListener('click', e => {
            if (blockNews.classList.contains('open') && e.target.closest('.news-content')) return
            let open = blockNews.classList.toggle('open')
            blockNews.querySelector('.news-more').textContent = open ? t('actualites.reduire', 'Réduire') : t('actualites.lire', 'Lire la suite')
        })
        return blockNews
    }

    async news() {
        let newsElement = document.querySelector('.news-list');
        let news = await config.getNews().then(res => res).catch(err => false);
        if (news) {
            if (!news.length) {
                newsElement.appendChild(this.newsCard({
                    title: t('actualites.vide_titre', 'Aucune actualité pour le moment'),
                    content: th('actualites.vide_texte', 'Vous pourrez suivre ici toutes les nouveautés du serveur.'),
                    day: '', month: ''
                }));
            } else {
                news.forEach((News, index) => {
                    let date = this.getdate(News.publish_date)
                    newsElement.appendChild(this.newsCard({
                        title: News.title,
                        content: escapeHtml(News.content).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>'),
                        author: News.author,
                        day: date.day,
                        month: date.month,
                        image: this.newsImage(News.image),
                        featured: index === 0
                    }));
                })
            }
        } else {
            newsElement.appendChild(this.newsCard({
                title: t('actualites.erreur_titre', 'Actualités indisponibles'),
                content: th('actualites.erreur_texte', 'Impossible de contacter le serveur des actualités.\nMerci de vérifier votre connexion.'),
                day: '', month: ''
            }));
        }
    }

    socialLick() {
        document.addEventListener('click', e => {
            let social = e.target.closest?.('.social-block')
            if (!social) return
            const safeUrl = toSafeHttpUrl(social.dataset.url);
            if (!safeUrl) return;
            ipcRenderer.send('open-external-url', safeUrl)
        })
    }

    async instancesSelect() {
        let configClient = await this.db.readData('configClient')
        let auth = await this.db.readData('accounts', configClient.account_selected)
        let instancesList = await config.getInstanceList()
        let instanceSelect = instancesList.find(i => i.name == configClient?.instance_selct) ? configClient?.instance_selct : null

        let playBTN = document.querySelector('.play-btn')
        let instanceSelectBTN = document.querySelector('.instance-select')
        let instanceName = document.querySelector('.instance-name')
        let instancePopup = document.querySelector('.instance-popup')
        let instancesTab = document.querySelector('.instances-tab')
        let instancesListPopup = document.querySelector('.instances-List')
        let instanceCloseBTN = document.querySelector('.close-popup')

        if (instancesList.length === 1) {
            instanceSelectBTN.classList.add('single')
            instanceSelectBTN.setAttribute('aria-disabled', 'true')
        }

        if (!instanceSelect) {
            let newInstanceSelect = instancesList.find(i => i.whitelistActive == false)
            let configClient = await this.db.readData('configClient')
            configClient.instance_selct = newInstanceSelect.name
            instanceSelect = newInstanceSelect.name
            await this.db.updateData('configClient', configClient)
        }

        for (let instance of instancesList) {
            if (instance.whitelistActive) {
                let whitelist = instance.whitelist.find(whitelist => whitelist == auth?.name)
                if (whitelist !== auth?.name) {
                    if (instance.name == instanceSelect) {
                        let newInstanceSelect = instancesList.find(i => i.whitelistActive == false)
                        let configClient = await this.db.readData('configClient')
                        configClient.instance_selct = newInstanceSelect.name
                        instanceSelect = newInstanceSelect.name
                        startStatusLoop(newInstanceSelect.status)
                        await this.db.updateData('configClient', configClient)
                    }
                }
            } else console.log(`Initializing instance ${instance.name}...`)
            if (instance.name == instanceSelect) await startStatusLoop(instance.status)
        }

        instanceName.textContent = instanceSelect

        const closeInstancePopup = () => {
            instancePopup.style.display = 'none'
            instanceSelectBTN.setAttribute('aria-expanded', 'false')
        }

        instancePopup.addEventListener('click', async e => {
            if (e.target === instancePopup) return closeInstancePopup()
            if (!e.target.classList.contains('instance-elements')) return

            let configClient = await this.db.readData('configClient')
            let newInstanceSelect = e.target.id
            let activeInstanceSelect = document.querySelector('.active-instance')

            if (activeInstanceSelect) activeInstanceSelect.classList.toggle('active-instance');
            e.target.classList.add('active-instance');

            configClient.instance_selct = newInstanceSelect
            await this.db.updateData('configClient', configClient)
            instanceName.textContent = newInstanceSelect
            closeInstancePopup()
            let instance = await config.getInstanceList()
            let options = instance.find(i => i.name == configClient.instance_selct)
            await startStatusLoop(options.status)
        })

        instanceSelectBTN.addEventListener('click', async () => {
            if (instancesList.length === 1) return
            if (document.querySelector('.play-dock').classList.contains('launching')) return

            let configClient = await this.db.readData('configClient')
            let instanceSelect = configClient.instance_selct
            let auth = await this.db.readData('accounts', configClient.account_selected)

            instancesListPopup.innerHTML = ''
            for (let instance of instancesList) {
                if (instance.whitelistActive && !instance.whitelist.includes(auth?.name)) continue
                let active = instance.name == instanceSelect ? ' active-instance' : ''
                instancesListPopup.innerHTML += `<button id="${escapeHtml(instance.name)}" class="instance-elements${active}">${escapeHtml(instance.name)}</button>`
            }

            let containerRect = document.querySelector('.home .container').getBoundingClientRect()
            let buttonRect = instanceSelectBTN.getBoundingClientRect()
            instancesTab.style.left = `${Math.max(16, buttonRect.left - containerRect.left)}px`
            instancesTab.style.bottom = `${containerRect.bottom - buttonRect.top + 22}px`

            instancePopup.style.display = 'block'
            instanceSelectBTN.setAttribute('aria-expanded', 'true')
        })

        playBTN.addEventListener('click', () => {
            if (document.querySelector('.play-dock').classList.contains('launching')) return
            this.startGame()
        })

        instanceCloseBTN.addEventListener('click', closeInstancePopup)
    }

    async startGame() {
        let launch = new Launch()
        const defaultConfigClient = {
            account_selected: null,
            instance_selct: null,
            java_config: {
                java_path: null,
                java_memory: {
                    min: 2,
                    max: 4
                }
            },
            game_config: {
                screen_size: {
                    width: 854,
                    height: 480
                }
            },
            launcher_config: {
                download_multi: 5,
                theme: 'auto',
                closeLauncher: 'close-launcher',
                intelEnabledMac: true
            }
        }

        let configClient = await this.db.readData('configClient')
        if (!configClient) {
            configClient = JSON.parse(JSON.stringify(defaultConfigClient))
            await this.db.createData('configClient', configClient)
        } else {
            configClient.launcher_config = { ...defaultConfigClient.launcher_config, ...(configClient.launcher_config || {}) }
            configClient.java_config = { ...defaultConfigClient.java_config, ...(configClient.java_config || {}) }
            configClient.java_config.java_memory = { ...defaultConfigClient.java_config.java_memory, ...(configClient.java_config.java_memory || {}) }
            configClient.game_config = { ...defaultConfigClient.game_config, ...(configClient.game_config || {}) }
            configClient.game_config.screen_size = { ...defaultConfigClient.game_config.screen_size, ...(configClient.game_config.screen_size || {}) }
            await this.db.updateData('configClient', configClient, configClient.ID || 1)
        }
        const closeLauncher = configClient.launcher_config.closeLauncher
        let instance = await config.getInstanceList()
        let authenticator = await this.db.readData('accounts', configClient.account_selected)
        let options = instance.find(i => i.name == configClient.instance_selct)

        let playDock = document.querySelector('.play-dock')
        let playBTN = document.querySelector('.play-btn')
        let playLabel = document.querySelector('.play-label')
        let infoStarting = document.querySelector(".info-starting-game-text")
        let infoStartingSub = document.querySelector(".info-starting-game-sub")
        let progressBar = document.querySelector('.progress-bar')
        let progressFill = document.querySelector('.dock-progress-fill')

        const setProgress = (label, progress, size) => {
            let percent = size ? Math.min(100, Math.round((progress / size) * 100)) : 0
            infoStarting.textContent = label
            infoStartingSub.textContent = t('lancement.progression', '{pourcent} % · ne fermez pas le launcher', { pourcent: percent })
            playLabel.textContent = `${percent} %`
            progressFill.style.width = `${percent}%`
            progressBar.value = progress;
            progressBar.max = size;
        }

        const resetPlay = () => {
            playDock.classList.remove('launching')
            playBTN.removeAttribute('aria-busy')
            playLabel.textContent = t('lancement.jouer', 'Jouer')
            progressFill.style.width = '0%'
            infoStarting.textContent = t('lancement.verification_courte', 'Vérification')
            infoStartingSub.textContent = t('lancement.ne_fermez_pas', 'Ne fermez pas le launcher')
        }

        let opt = {
            url: options.url,
            authenticator: authenticator,
            timeout: 10000,
            path: `${await appdata()}/${process.platform == 'darwin' ? this.config.dataDirectory : `.${this.config.dataDirectory}`}`,
            instance: options.name,
            version: options.loadder.minecraft_version,
            detached: closeLauncher == "close-all" ? false : true,
            downloadFileMultiple: configClient.launcher_config.download_multi,
            intelEnabledMac: configClient.launcher_config.intelEnabledMac,

            loader: {
                type: options.loadder.loadder_type,
                build: options.loadder.loadder_version,
                enable: options.loadder.loadder_type == 'none' ? false : true
            },

            verify: options.verify,

            ignored: [...options.ignored],

            java: {
                path: configClient.java_config.java_path,
            },

            JVM_ARGS:  options.jvm_args ? options.jvm_args : [],
            GAME_ARGS: options.game_args ? options.game_args : [],

            screen: {
                width: configClient.game_config.screen_size.width,
                height: configClient.game_config.screen_size.height
            },

            memory: {
                min: `${configClient.java_config.java_memory.min * 1024}M`,
                max: `${configClient.java_config.java_memory.max * 1024}M`
            }
        }

        launch.Launch(opt);

        playDock.classList.add('launching')
        playBTN.setAttribute('aria-busy', 'true')
        playLabel.textContent = '…'
        infoStarting.textContent = t('lancement.preparation', 'Préparation du jeu')
        infoStartingSub.textContent = t('lancement.ne_fermez_pas', 'Ne fermez pas le launcher')
        ipcRenderer.send('main-window-progress-load')

        launch.on('extract', extract => {
            ipcRenderer.send('main-window-progress-load')
            console.log(extract);
        });

        launch.on('progress', (progress, size) => {
            setProgress(t('lancement.telechargement', 'Téléchargement des fichiers'), progress, size)
            ipcRenderer.send('main-window-progress', { progress, size })
        });

        launch.on('check', (progress, size) => {
            setProgress(t('lancement.verification', 'Vérification des fichiers'), progress, size)
            ipcRenderer.send('main-window-progress', { progress, size })
        });

        launch.on('estimated', (time) => {
            let hours = Math.floor(time / 3600);
            let minutes = Math.floor((time - hours * 3600) / 60);
            let seconds = Math.floor(time - hours * 3600 - minutes * 60);
            console.log(`${hours}h ${minutes}m ${seconds}s`);
        })

        launch.on('speed', (speed) => {
            console.log(`${(speed / 1067008).toFixed(2)} Mb/s`)
        })

        launch.on('patch', patch => {
            console.log(patch);
            ipcRenderer.send('main-window-progress-load')
            infoStarting.textContent = t('lancement.correctifs', 'Application des correctifs…')
            playLabel.textContent = '…'
        });

        launch.on('data', (e) => {
            progressFill.style.width = '100%'
            playLabel.textContent = t('lancement.en_jeu', 'En jeu')
            infoStartingSub.textContent = t('lancement.bon_jeu', 'Bonne aventure !')
            if (closeLauncher == 'close-launcher') {
                ipcRenderer.send("main-window-hide")
            };
            new logger('Minecraft', '#36b030');
            ipcRenderer.send('main-window-progress-load')
            infoStarting.textContent = t('lancement.demarre', 'Minecraft est lancé')
            console.log(e);
        })

        launch.on('close', code => {
            if (closeLauncher == 'close-launcher') {
                ipcRenderer.send("main-window-show")
            };
            ipcRenderer.send('main-window-progress-reset')
            resetPlay()
            new logger(pkg.name, '#7289da');
            console.log('Close');
        });

        launch.on('error', err => {
            let popupError = new popup()

            popupError.openPopup({
                title: t('popups.erreur_titre', 'Erreur'),
                content: err.error,
                color: 'red',
                options: true
            })

            if (closeLauncher == 'close-launcher') {
                ipcRenderer.send("main-window-show")
            };
            ipcRenderer.send('main-window-progress-reset')
            resetPlay()
            new logger(pkg.name, '#7289da');
            console.log(err);
        });
    }

    getdate(e) {
        let date = new Date(e)
        let year = date.getFullYear()
        let month = date.getMonth() + 1
        let day = date.getDate()
        let allMonth = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
        return { year: year, month: allMonth[month - 1], day: day }
    }
}
export default Home;
