/**
 * @author Luuxis
 * Luuxis License v1.0 (voir fichier LICENSE pour les détails en FR/EN)
 */

const require = window.require;

const pkg = require('../package.json');
const nodeFetch = require("node-fetch");
const convert = require('xml-js');
let url = pkg.user ? `${pkg.url}/${pkg.user}` : pkg.url

let config = `${url}/launcher/config-launcher/config.json`;
let news = `${url}/launcher/news-launcher/news.json`;
let texts = `${url}/launcher/texts-launcher/texts.json`;
let theme = `${url}/launcher/theme-launcher/theme.json`;

class Config {
    GetConfig() {
        return new Promise((resolve, reject) => {
            nodeFetch(config).then(async config => {
                if (config.status === 200) return resolve(config.json());
                else return reject({ error: { code: config.statusText, message: 'server not accessible' } });
            }).catch(error => {
                return reject({ error });
            })
        })
    }

    // Textes de l'interface : en cas d'absence ou d'erreur, le launcher garde ses textes par défaut.
    getTexts() {
        return nodeFetch(`${texts}?t=${Date.now()}`, { timeout: 5000 }).then(async res => {
            if (res.status !== 200) return {};
            return await res.json();
        }).catch(error => {
            console.warn(`[Textes] ${texts} illisible, textes par défaut utilisés :`, error?.message || error);
            return {};
        });
    }

    // Apparence (couleurs, fonds d'écran) : en cas d'absence ou d'erreur, le launcher garde son apparence.
    getTheme() {
        return nodeFetch(`${theme}?t=${Date.now()}`, { timeout: 3000 }).then(async res => {
            if (res.status !== 200) return {};
            return await res.json();
        }).catch(error => {
            console.warn(`[Thème] ${theme} illisible, apparence par défaut utilisée :`, error?.message || error);
            return {};
        });
    }

    getThemeUrl() {
        return theme;
    }

    // Adresse de base des actualités, pour les images en chemin relatif (ex. "images/saison3.jpg")
    getNewsUrl() {
        return news;
    }

    async getInstanceList() {
        let urlInstance = `${url}/files`
        let instances = await nodeFetch(urlInstance).then(res => res.json()).catch(err => err)
        let instancesList = []
        instances = Object.entries(instances)

        for (let [name, data] of instances) {
            let instance = data
            instance.name = name
            instancesList.push(instance)
        }
        return instancesList
    }

    async getNews() {
        let config = await this.GetConfig() || {}

        if (config.rss) {
            return new Promise((resolve, reject) => {
                nodeFetch(config.rss).then(async config => {
                    if (config.status === 200) {
                        let news = [];
                        let response = await config.text()
                        response = (JSON.parse(convert.xml2json(response, { compact: true })))?.rss?.channel?.item;

                        if (!Array.isArray(response)) response = [response];
                        for (let item of response) {
                            news.push({
                                title: item.title._text,
                                content: item['content:encoded']._text,
                                author: item['dc:creator']._text,
                                publish_date: item.pubDate._text,
                                image: item.enclosure?._attributes?.url
                            })
                        }
                        return resolve(news);
                    }
                    else return reject({ error: { code: config.statusText, message: 'server not accessible' } });
                }).catch(error => reject({ error }))
            })
        } else {
            return new Promise((resolve, reject) => {
                nodeFetch(news).then(async config => {
                    if (config.status === 200) return resolve(config.json());
                    else return reject({ error: { code: config.statusText, message: 'server not accessible' } });
                }).catch(error => {
                    return reject({ error });
                })
            })
        }
    }
}

export default new Config;