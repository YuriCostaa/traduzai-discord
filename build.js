// Junta o núcleo com cada plataforma: node build.js
const fs = require("fs");
const path = require("path");

const ler = f => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\r\n/g, "\n");
const VERSAO = "1.6.1";
const DESCRICAO = "Tradutor para Discord: traduz tudo para português em tempo real, com Mostrar original, e envia no idioma que você escolher.";

const metaBD = `/**
 * @name TraduzAi
 * @author YuriCostaa
 * @description ${DESCRICAO}
 * @version ${VERSAO}
 * @authorLink https://github.com/YuriCostaa
 * @website https://github.com/YuriCostaa/traduzai-discord
 * @source https://github.com/YuriCostaa/traduzai-discord
 */
`;

const metaUS = `// ==UserScript==
// @name         TraduzAí para Discord
// @namespace    https://github.com/YuriCostaa/traduzai-discord
// @version      ${VERSAO}
// @description  ${DESCRICAO} O texto é enviado ao Google Tradutor.
// @author       YuriCostaa
// @license      MIT
// @homepageURL  https://github.com/YuriCostaa/traduzai-discord
// @supportURL   https://github.com/YuriCostaa/traduzai-discord/issues
// @downloadURL  https://github.com/YuriCostaa/traduzai-discord/releases/latest/download/traduzai.user.js
// @updateURL    https://github.com/YuriCostaa/traduzai-discord/releases/latest/download/traduzai.user.js
// @match        https://discord.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @connect      clients5.google.com
// @run-at       document-idle
// ==/UserScript==
`;

const core = ler("src/core.js");
fs.mkdirSync(path.join(__dirname, "dist"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "dist/TraduzAi.plugin.js"), `${metaBD}\n${core}\n${ler("src/betterdiscord.js")}`);
fs.writeFileSync(path.join(__dirname, "dist/traduzai.user.js"), `${metaUS}\n(function () {\n${core}\n${ler("src/userscript.js")}})();\n`);
// A demonstração do site usa o mesmo arquivo do plugin.
fs.copyFileSync(path.join(__dirname, "dist/TraduzAi.plugin.js"), path.join(__dirname, "docs/TraduzAi.plugin.js"));
console.log("dist/ gerado");
