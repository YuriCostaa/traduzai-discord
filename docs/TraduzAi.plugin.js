/**
 * @name TraduzAi
 * @author YuriCostaa
 * @description Tradutor para Discord: traduz tudo para português em tempo real, com Mostrar original, e envia no idioma que você escolher.
 * @version 1.7.0
 * @authorLink https://github.com/YuriCostaa
 * @website https://github.com/YuriCostaa/traduzai-discord
 * @source https://github.com/YuriCostaa/traduzai-discord
 */

// Núcleo compartilhado entre o plugin do BetterDiscord e o userscript.
const ENDPOINT = "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=pt-BR&q=";
const PAUSA_APOS_BLOQUEIO_MS = 5 * 60 * 1000;
const INTERVALO_MS = 250;
const MAX_CACHE = 2000;

// Texto das mensagens e das caixas de bots (embeds).
const SELETOR_MENSAGEM = '[id^="message-content-"], [class*="embedTitle"], [class*="embedDescription"], ' +
    '[class*="embedFieldName"], [class*="embedFieldValue"]';
// Trechos que não vão para o tradutor e voltam intactos.
const SELETOR_PROTEGIDO = 'pre, code, a, img, [class*="mention"], [class*="emoji"], [class*="spoiler"], [class*="timestamp"]';
// Elementos que reagem a clique: o clique na cópia é repassado ao original do Discord.
const SELETOR_CLICAVEL = 'a, [class*="mention"], [class*="spoiler"]';
const MARCA_EDITADO = /^\s*\((edited|editado)\)\s*$/i;
const MAX_TENTATIVAS = 3;

// Textos curtos (botões, rodapés, enquetes, canais): trocados no lugar, com o original na dica.
// Prévia da mensagem respondida (usa o mesmo id das mensagens).
const SELETOR_PREVIA = '[class*="repliedTextContent"]';
// Eventos, palco, regras e boas-vindas: nomes de classe ainda não conferidos no Discord.
const SELETOR_CURTO = SELETOR_PREVIA + ', [class*="eventName"], [class*="eventDescription"], [class*="stageTopic"], ' +
    '[class*="onboarding"] [class*="description"], [class*="verification"] [class*="rule"], [id^="message-accessories-"], [class*="channelName"], [class*="topic_"], [class*="postTitle"], ' +
    '[data-list-item-id^="channels___"] [class*="name"]';
const IGNORADO_BASE = '.traduzai, pre, code, [class*="mention"], [class*="username"], [class*="fileName"], ' +
    '[class*="filename"], [class*="timestamp"], [class*="embedAuthor"], [class*="invite"]';
const SELETOR_IGNORADO = IGNORADO_BASE + ', ' + SELETOR_MENSAGEM;
// Botões comuns de bots que o tradutor erra sem contexto.
const GLOSSARIO = { "claim": "Assumir", "close": "Fechar", "close with reason": "Fechar com motivo" };

// Só palavras que não existem em espanhol, francês etc.
const PALAVRAS_PT = /(^|\s)(não|nao|você|voce|vc|vcs|vocês|pra|isso|essa|tá|também|tambem|então|entao|muito|obrigado|obrigada)(?=\s|$|[.,!?])/gi;
const PALAVRAS_EN = /(^|\s)(the|is|are|you|and|to|of|it|that|this|what|how|with|have|not|for|my|your|can|will|do|i'm|don't)(?=\s|$|[.,!?])/gi;

/** Evita mandar para a internet o que claramente não precisa de tradução. */
function precisaTraduzir(texto) {
    const limpo = texto.replace(/⟦\d+⟧/g, " ").trim();
    // Pelo menos duas letras, ou um caractere de escrita sem espaços (japonês, chinês...).
    if (!/\p{L}\p{M}*\p{L}|[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u.test(limpo)) return false;
    // Risadas.
    if (/^(k{3,}|(ha){2,}h?|(rs){2,})[\s!.]*$/i.test(limpo)) return false;
    const pt = (limpo.match(PALAVRAS_PT) || []).length;
    const en = (limpo.match(PALAVRAS_EN) || []).length;
    // ã e õ também existem em vietnamita, que tem letras próprias.
    const vietnamita = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(limpo);
    return !(en === 0 && !vietnamita && (pt > 0 || /[ãõ]/i.test(limpo)));
}

/** Decide se a resposta vale a pena ser mostrada. */
function valeTraduzir(original, traducao, idioma, curto) {
    const codigo = idioma.toLowerCase();
    if (/^(pt|gl)\b/.test(codigo)) return false;
    const simples = t => t.toLowerCase().replace(/[^\p{L}\p{N}⟦⟧]+/gu, "");
    if (simples(original) === simples(traducao)) return false;
    // Em botões e canais de uma ou duas palavras o idioma detectado erra muito fora do inglês.
    return !curto || codigo.startsWith("en") || original.trim().split(/\s+/).length >= 3 || !/\p{sc=Latin}/u.test(original);
}

const nomeDoIdioma = codigo => {
    try {
        return new Intl.DisplayNames(["pt-BR"], { type: "language" }).of(codigo);
    } catch {
        return codigo;
    }
};

/** Lê a resposta [["tradução","en"]] do serviço. */
function lerResposta(json) {
    const item = Array.isArray(json) ? json[0] : null;
    if (!Array.isArray(item) || typeof item[0] !== "string") throw new Error("resposta inesperada do tradutor");
    return { texto: item[0], idioma: String(item[1] || "") };
}

/** Divide a tradução nos pontos onde entram os trechos protegidos. */
function remontar(traducao, total) {
    const partes = [];
    const usados = new Set();
    let ultimo = 0;
    for (const m of traducao.matchAll(/⟦\s*(\d+)\s*⟧/g)) {
        const i = Number(m[1]);
        partes.push(traducao.slice(ultimo, m.index));
        if (i < total) {
            partes.push(i);
            usados.add(i);
        }
        ultimo = m.index + m[0].length;
    }
    partes.push(traducao.slice(ultimo));
    // Se o tradutor engoliu algum marcador, o trecho vai para o fim em vez de sumir.
    for (let i = 0; i < total; i++) if (!usados.has(i)) partes.push(" ", i);
    return partes.filter(p => p !== "");
}

function extrair(no) {
    const protegidos = [];
    let texto = "";
    const andar = atual => {
        for (const filho of atual.childNodes) {
            if (filho.nodeType === 3) texto += filho.textContent;
            else if (filho.nodeType !== 1) continue;
            // Marca "(editado)" do Discord; horários citados na mensagem continuam.
            else if (filho.matches('[class*="timestamp"]') && MARCA_EDITADO.test(filho.textContent)) continue;
            else if (filho.matches(SELETOR_PROTEGIDO)) {
                texto += `⟦${protegidos.length}⟧`;
                protegidos.push(filho);
            } else if (filho.tagName === "BR") texto += "\n";
            else andar(filho);
        }
    };
    andar(no);
    return { texto: texto.trim(), protegidos };
}

const IDIOMAS_ENVIO = [
    ["", "Enviar como escrevi"], ["en", "Inglês"], ["es", "Espanhol"], ["fr", "Francês"], ["de", "Alemão"],
    ["it", "Italiano"], ["ja", "Japonês"], ["ko", "Coreano"], ["ru", "Russo"], ["zh-CN", "Chinês"]
];
// Menções, emojis do servidor, horários, comandos, código, links e marcas de formatação.
const INTOCAVEL = /```[\s\S]*?```|`[^`\n]*`|<a?:\w+:\d+>|<\/[\w -]+:\d+>|<[@#][!&]?\d+>|<t:\d+(?::\w)?>|<?https?:\/\/[^\s<>()]*(?:\([^\s()]*\)[^\s<>()]*)*>?|@everyone|@here|\*\*|~~|\|\||__|^>{1,3} /gm;

/** Traduz o que você escreveu para o idioma escolhido. Lança erro se não der para traduzir com segurança. */
async function traduzirSaida(texto, idioma, buscar) {
    const guardados = [];
    const marcado = texto.replace(INTOCAVEL, trecho => `⟦${guardados.push(trecho) - 1}⟧`);
    if (!/\p{L}\p{M}*\p{L}/u.test(marcado.replace(/⟦\d+⟧/g, ""))) return texto;
    const url = ENDPOINT.replace("tl=pt-BR", "tl=" + encodeURIComponent(idioma)) + encodeURIComponent(marcado);
    const { status, json } = await buscar(url);
    if (status !== 200) throw new Error(`HTTP ${status}`);
    const traducao = lerResposta(json).texto;
    const achados = new Set([...traducao.matchAll(/⟦\s*(\d+)\s*⟧/g)].map(m => Number(m[1])));
    if (guardados.some((_, i) => !achados.has(i))) throw new Error("a tradução perdeu um link ou menção");
    const final = remontar(traducao, guardados.length)
        .map(parte => typeof parte === "number" ? guardados[parte] : parte).join("")
        // O tradutor costuma abrir espaços que quebram a formatação.
        .replace(/(\*\*|~~|\|\||__)[ \t]*([^\n]*?)[ \t]*\1/g, "$1$2$1")
        .replace(/\]\s+\(/g, "](");
    if (!final.trim() || final.length > Math.max(2000, texto.length)) throw new Error("tradução vazia ou longa demais");
    return final;
}

/**
 * Envolve o sendMessage do Discord.
 * idiomaDo(canal) -> código ou ""; aoFalhar(texto, erro) quando a mensagem não pôde ser traduzida.
 */
// Onde estão o chat e o texto em cada tipo de envio do Discord.
const FORMATOS = {
    mensagem: {
        canal: a => a[0],
        texto: a => a[1]?.content,
        trocar: (a, content) => [a[0], { ...a[1], content }, ...a.slice(2)]
    },
    edicao: {
        canal: a => a[0],
        texto: a => a[2]?.content,
        trocar: (a, content) => [a[0], a[1], { ...a[2], content }, ...a.slice(3)]
    },
    // sendStickers(canal, ids, texto): não passa pelo sendMessage.
    figurinha: {
        canal: a => a[0],
        texto: a => typeof a[2] === "string" ? a[2] : a[2]?.content,
        trocar: (a, content) => [a[0], a[1], typeof a[2] === "string" ? content : { ...a[2], content }, ...a.slice(3)]
    }
};

function criarEnvio({ idiomaDo, buscar, aoFalhar }) {
    const filas = new Map();
    return (alvo, args, original, formato = FORMATOS.mensagem) => {
        const canal = formato.canal(args);
        const texto = formato.texto(args);
        const idioma = idiomaDo(canal);
        const pendente = filas.get(canal);
        const precisa = !!(idioma && texto);
        if (!precisa && !pendente) return original.apply(alvo, args);
        const traducao = precisa
            ? traduzirSaida(texto, idioma, buscar).then(
                pronto => formato.trocar(args, pronto),
                erro => {
                    // Não envia em português sem você querer.
                    aoFalhar(texto, erro);
                    return null;
                })
            : Promise.resolve(args);
        // Cada chat mantém a própria ordem.
        const envio = Promise.all([traducao, pendente]).then(([prontos]) =>
            prontos ? original.apply(alvo, prontos) : { ok: false, body: {} });
        const fim = envio.catch(() => {}).then(() => {
            if (filas.get(canal) === fim) filas.delete(canal);
        });
        filas.set(canal, fim);
        return envio;
    };
}

/** Alt+T traduz o texto selecionado em qualquer lugar da tela. Devolve a função que desliga. */
function ligarSelecao(buscar, doc = document) {
    let caixa = null;
    const fechar = () => {
        caixa?.remove();
        caixa = null;
    };
    const aoTeclar = async ev => {
        if (ev.key === "Escape") return fechar();
        if (!ev.altKey || ev.ctrlKey || ev.code !== "KeyT") return;
        const texto = String(doc.getSelection()).trim().slice(0, 2000);
        if (!texto) return;
        ev.preventDefault();
        fechar();
        const janela = caixa = doc.createElement("div");
        janela.className = "traduzai traduzai-janela";
        janela.textContent = "Traduzindo...";
        janela.addEventListener("click", fechar);
        doc.body.append(janela);
        try {
            const { status, json } = await buscar(ENDPOINT + encodeURIComponent(texto));
            if (status !== 200) throw new Error(`HTTP ${status}`);
            const r = lerResposta(json);
            janela.textContent = `${r.texto}\n\nIdioma: ${nomeDoIdioma(r.idioma)} · clique ou Esc para fechar`;
        } catch {
            janela.textContent = "Não consegui traduzir agora. Clique para fechar.";
        }
    };
    doc.addEventListener("keydown", aoTeclar, true);
    return () => {
        doc.removeEventListener("keydown", aoTeclar, true);
        fechar();
    };
}

/**
 * plataforma: { buscar(url) -> Promise<{status, json}>, emDM() -> bool, opcoes() -> {traduzirDM} }
 */
function criarTradutor(plataforma, doc = document) {
    const cache = new Map();
    const originaisAbertos = new Set();
    const fila = [];
    const naFila = new Set();
    const falhas = new Map();
    const origem = new WeakMap();
    const naTela = new WeakSet();
    const curtos = new Map();
    let ocupado = false;
    let pausadoAte = 0;
    let ativo = false;
    let observador = null;
    let visiveis = null;
    let agendado = null;

    const esperar = ms => new Promise(r => setTimeout(r, ms));

    // Partes de embed não têm id; o texto identifica qual está com o original aberto.
    const chave = el => el.id || "embed:" + el.textContent;

    function limpar(el) {
        el.removeAttribute("data-traduzai");
        const caixa = el.nextElementSibling;
        if (caixa && caixa.classList.contains("traduzai")) caixa.remove();
    }

    function aplicarEstado(el, caixa) {
        const aberto = originaisAbertos.has(chave(el));
        el.setAttribute("data-traduzai", aberto ? "original" : "traduzido");
        caixa.querySelector(".traduzai-texto").hidden = aberto;
        const botao = caixa.querySelector(".traduzai-rodape button");
        const rotulo = aberto ? "Mostrar tradução" : "Mostrar original";
        if (botao.textContent !== rotulo) botao.textContent = rotulo;
    }

    function copiar(original) {
        const copia = original.cloneNode(true);
        const alvos = [original, ...original.querySelectorAll(SELETOR_CLICAVEL)];
        [copia, ...copia.querySelectorAll(SELETOR_CLICAVEL)].forEach((no, i) => {
            if (!no.matches(SELETOR_CLICAVEL)) return;
            no.addEventListener("click", ev => {
                // Mantém o aviso de link externo, o spoiler e o perfil do Discord.
                ev.preventDefault();
                ev.stopPropagation();
                alvos[i].click();
            });
        });
        return copia;
    }

    function mostrar(el, traducao, idioma) {
        const { protegidos } = extrair(el);
        const atual = el.nextElementSibling;
        if (atual && atual.classList.contains("traduzai")) {
            const antes = origem.get(atual);
            if (antes && antes.el === el && antes.html === el.innerHTML) return aplicarEstado(el, atual);
            atual.remove();
        }
        const caixa = doc.createElement("div");
        caixa.className = "traduzai";
        origem.set(caixa, { el, html: el.innerHTML });
        const corpo = doc.createElement("div");
        corpo.className = "traduzai-texto";
        if (!el.id) {
            // Mantém o tamanho da letra e a posição na grade do embed.
            const estilo = doc.defaultView.getComputedStyle(el);
            caixa.style.gridColumn = estilo.gridColumn;
            for (const p of ["fontSize", "fontWeight", "lineHeight"]) corpo.style[p] = estilo[p];
        }
        for (const parte of remontar(traducao, protegidos.length)) {
            corpo.append(typeof parte === "number" ? copiar(protegidos[parte]) : doc.createTextNode(parte));
        }
        const rodape = doc.createElement("div");
        rodape.className = "traduzai-rodape";
        const rotulo = doc.createElement("span");
        rotulo.textContent = `Traduzido do ${nomeDoIdioma(idioma)} · `;
        const botao = doc.createElement("button");
        botao.type = "button";
        botao.addEventListener("click", ev => {
            ev.stopPropagation();
            if (originaisAbertos.has(chave(el))) originaisAbertos.delete(chave(el));
            else originaisAbertos.add(chave(el));
            aplicarEstado(el, caixa);
        });
        rodape.append(rotulo, botao);
        caixa.append(corpo, rodape);
        el.after(caixa);
        aplicarEstado(el, caixa);
    }

    function pedir(texto, urgente) {
        const falha = falhas.get(texto);
        if (falha && (falha.n >= MAX_TENTATIVAS || Date.now() < falha.ate)) return;
        if (!naFila.has(texto) && Date.now() >= pausadoAte) {
            naFila.add(texto);
            fila[urgente ? "unshift" : "push"]({ texto, dm: plataforma.emDM() });
            processarFila();
        }
    }

    function tratarCurto(no) {
        const feito = curtos.get(no);
        if (feito) {
            if (no.nodeValue === feito.novo) return;
            curtos.delete(no);
            if (feito.dica) {
                no.parentElement.removeAttribute("title");
                no.parentElement.removeAttribute("data-traduzai-dica");
            }
        }
        const previa = !!no.parentElement.closest(SELETOR_PREVIA);
        if (no.parentElement.closest(previa ? IGNORADO_BASE : SELETOR_IGNORADO)) return;
        // Separa emojis e enfeites do começo (ex.: "📢〉announcements").
        const [, antes, miolo, depois] = no.nodeValue.match(/^([^\p{L}]*)(.*?)(\s*)$/su) || [];
        if (!miolo) return;
        const texto = miolo.includes(" ") ? miolo : miolo.replace(/[-_]+/g, " ");
        let traducao = GLOSSARIO[texto.toLowerCase()];
        if (!traducao) {
            if (!precisaTraduzir(texto)) return;
            if (!cache.has(texto)) return pedir(texto);
            const r = cache.get(texto);
            if (!valeTraduzir(texto, r.texto, r.idioma, !previa)) return;
            traducao = r.texto;
        }
        const original = no.nodeValue;
        const pai = no.parentElement;
        const dica = !pai.title || pai.hasAttribute("data-traduzai-dica");
        curtos.set(no, { original, novo: antes + traducao + depois, dica });
        no.nodeValue = antes + traducao + depois;
        if (dica) {
            pai.title = "Original: " + original.trim();
            pai.setAttribute("data-traduzai-dica", "");
        }
    }

    function varrerCurtos() {
        for (const no of curtos.keys()) if (!no.isConnected) curtos.delete(no);
        if (plataforma.emDM() && !plataforma.opcoes().traduzirDM) return;
        // Nas DMs os nomes da lista são de pessoas e grupos: ali só entram botões e anexos.
        const raizes = plataforma.emDM() ? SELETOR_PREVIA + ', [id^="message-accessories-"]' : SELETOR_CURTO;
        const altura = doc.defaultView.innerHeight;
        for (const raiz of doc.querySelectorAll(raizes)) {
            const area = raiz.getBoundingClientRect();
            if (area.bottom < 0 || area.top > altura) continue;
            const andador = doc.createTreeWalker(raiz, 4 /* só texto */);
            while (andador.nextNode()) tratarCurto(andador.currentNode);
        }
    }

    function restaurarCurtos() {
        for (const [no, feito] of curtos) {
            if (no.nodeValue === feito.novo) no.nodeValue = feito.original;
            if (feito.dica && no.parentElement) {
                no.parentElement.removeAttribute("title");
                no.parentElement.removeAttribute("data-traduzai-dica");
            }
        }
        curtos.clear();
    }

    async function processarFila() {
        if (ocupado) return;
        ocupado = true;
        while (ativo && fila.length && Date.now() >= pausadoAte) {
            const { texto, dm } = fila.shift();
            // A opção de DMs pode ter sido desligada depois de entrar na fila.
            if (dm && !plataforma.opcoes().traduzirDM) {
                naFila.delete(texto);
                continue;
            }
            try {
                const { status, json } = await plataforma.buscar(ENDPOINT + encodeURIComponent(texto));
                if (status === 429 || status === 403) {
                    // Limite do serviço: parar e respeitar, sem tentar contornar.
                    pausadoAte = Date.now() + PAUSA_APOS_BLOQUEIO_MS;
                    console.warn("[TraduzAí] tradutor limitou os pedidos; pausando por 5 minutos");
                    fila.length = 0;
                    naFila.clear();
                    setTimeout(agendar, PAUSA_APOS_BLOQUEIO_MS);
                    break;
                }
                if (status !== 200) throw new Error(`HTTP ${status}`);
                const r = lerResposta(json);
                cache.set(texto, { texto: r.texto, idioma: r.idioma });
                if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
            } catch (e) {
                console.warn("[TraduzAí] falha ao traduzir:", e.message);
                const n = (falhas.get(texto)?.n || 0) + 1;
                const espera = n * 30000;
                falhas.set(texto, { n, ate: Date.now() + espera });
                if (n < MAX_TENTATIVAS) setTimeout(agendar, espera);
            }
            naFila.delete(texto);
            agendar();
            await esperar(INTERVALO_MS);
        }
        ocupado = false;
    }

    function tratar(el) {
        // A prévia de resposta reaproveita o mesmo prefixo de id.
        if (String(el.className).includes("repliedTextContent")) return;
        // Evita traduzir duas vezes quando um trecho está dentro de outro.
        if (el.parentElement.closest(SELETOR_MENSAGEM)) return;
        if (plataforma.emDM() && !plataforma.opcoes().traduzirDM) return limpar(el);
        const { texto } = extrair(el);
        if (!precisaTraduzir(texto)) return limpar(el);
        if (cache.has(texto)) {
            const r = cache.get(texto);
            return valeTraduzir(texto, r.texto, r.idioma, false) ? mostrar(el, r.texto, r.idioma) : limpar(el);
        }
        limpar(el);
        pedir(texto, true);
    }

    function varrer() {
        agendado = null;
        if (!ativo) return;
        for (const caixa of doc.querySelectorAll(".traduzai:not(.traduzai-janela)")) {
            if (!caixa.previousElementSibling?.matches(SELETOR_MENSAGEM)) caixa.remove();
        }
        for (const el of doc.querySelectorAll(SELETOR_MENSAGEM)) {
            // Só traduz o que aparece na tela; o já traduzido é sempre conferido.
            if (visiveis) visiveis.observe(el.parentElement);
            if (!visiveis || naTela.has(el.parentElement) || el.hasAttribute("data-traduzai")) tratar(el);
        }
        varrerCurtos();
    }

    function agendar() {
        if (!agendado) agendado = setTimeout(varrer, 100);
    }

    return {
        iniciar() {
            ativo = true;
            const Visor = doc.defaultView.IntersectionObserver;
            if (Visor) {
                visiveis = new Visor(entradas => {
                    for (const e of entradas) {
                        if (e.isIntersecting) naTela.add(e.target);
                        else naTela.delete(e.target);
                    }
                    agendar();
                });
            }
            observador = new doc.defaultView.MutationObserver(mudancas => {
                // Ignora as mudanças feitas pelo próprio TraduzAí.
                const nossa = m => {
                    const alvo = m.target.nodeType === 1 ? m.target : m.target.parentElement;
                    return alvo && alvo.closest(".traduzai");
                };
                if (mudancas.some(m => !nossa(m))) agendar();
            });
            observador.observe(doc.body, { childList: true, subtree: true, characterData: true });
            doc.addEventListener("scroll", agendar, true);
            varrer();
        },
        parar() {
            ativo = false;
            observador?.disconnect();
            doc.removeEventListener("scroll", agendar, true);
            visiveis?.disconnect();
            clearTimeout(agendado);
            agendado = null;
            fila.length = 0;
            naFila.clear();
            restaurarCurtos();
            for (const el of doc.querySelectorAll(SELETOR_MENSAGEM)) {
                limpar(el);
            }
        },
        atualizar() {
            restaurarCurtos();
            agendar();
        }
    };
}

const CSS = `
[data-traduzai="traduzido"] { display: none !important; }
.traduzai-idioma { align-self: center; max-width: 130px; margin: 0 4px; border: 0; border-radius: 4px; padding: 2px 4px;
    background: var(--background-secondary, #2b2d31); color: var(--text-muted, #949ba4); font-size: 12px; cursor: pointer; }
.traduzai-idioma.ativo { background: #5865f2; color: #fff; }
.traduzai-chave { -webkit-app-region: no-drag; display: inline-flex; flex: none; align-items: center; gap: 6px; margin-right: 8px;
    padding: 0; border: 0; background: none; color: var(--text-muted, #949ba4); font-size: 12px; cursor: pointer; }
.traduzai-chave i { position: relative; width: 28px; height: 16px; border-radius: 8px; background: #80848e; }
.traduzai-chave i::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #fff; transition: left .15s; }
.traduzai-chave[aria-checked="true"] i { background: #248046; }
.traduzai-chave[aria-checked="true"] i::after { left: 14px; }
.traduzai-chave.solta { position: fixed; top: 40px; right: 12px; z-index: 1000; padding: 4px 8px; border-radius: 12px; background: #111214; }
.traduzai-janela { position: fixed; right: 16px; bottom: 80px; z-index: 10000; max-width: 420px; max-height: 50vh; overflow: auto;
    white-space: pre-wrap; padding: 12px; border-radius: 8px; box-shadow: 0 8px 24px #0008; cursor: pointer;
    background: #111214; color: #dbdee1; font-size: 14px; }
.traduzai-texto { white-space: pre-wrap; color: var(--text-default, var(--text-normal, inherit)); }
.traduzai-rodape { font-size: 12px; line-height: 18px; color: var(--text-muted, #949ba4); }
.traduzai-rodape button { background: none; border: 0; padding: 0; font: inherit; cursor: pointer; color: var(--text-link, #00a8fc); }
.traduzai-rodape button:hover { text-decoration: underline; }
`;

const AVISO = "O TraduzAí envia os textos que aparecem na sua tela (mensagens, botões, caixas de bots e nomes de canais) para o Google Tradutor. " +
    "Mensagens privadas (DMs) ficam de fora da leitura, a menos que você ligue essa opção. " +
    "Se você escolher um idioma de envio num chat, o que escrever nele também passa pelo Google. " +
    "Mods e userscripts violam os Termos do Discord e podem levar à suspensão da conta. Ativar?";

module.exports = class TraduzAi {
    start() {
        this.ligado = true;
        if (BdApi.Data.load("TraduzAi", "consentiu")) return this.ligar();
        BdApi.UI.showConfirmationModal("TraduzAí", AVISO, {
            confirmText: "Ativar",
            cancelText: "Agora não",
            onConfirm: () => {
                BdApi.Data.save("TraduzAi", "consentiu", true);
                if (this.ligado) this.ligar();
            }
        });
    }

    ligar() {
        BdApi.DOM.addStyle("TraduzAi", CSS);
        const buscar = async url => {
            const r = await BdApi.Net.fetch(url, { timeout: 8000 });
            return { status: r.status, json: r.status === 200 ? await r.json() : null };
        };
        this.ligarEnvio(buscar);
        this.desligarSelecao = ligarSelecao(buscar);
        this.tradutor = criarTradutor({
            buscar,
            emDM: () => location.pathname.startsWith("/channels/@me"),
            opcoes: () => ({ traduzirDM: !!BdApi.Data.load("TraduzAi", "traduzirDM") })
        });
        if (BdApi.Data.load("TraduzAi", "automatica") !== false) this.tradutor.iniciar();
        this.ligarChave();
    }

    /** Chave no topo da janela que liga e desliga a tradução automática. */
    ligarChave() {
        const chave = this.chave = document.createElement("button");
        chave.type = "button";
        chave.className = "traduzai-chave";
        chave.setAttribute("role", "switch");
        const nome = document.createElement("span");
        nome.textContent = "Traduzir";
        chave.append(nome, document.createElement("i"));
        const pintar = ligada => {
            chave.setAttribute("aria-checked", String(ligada));
            chave.title = ligada ? "Tradução automática ligada" : "Tradução automática desligada";
        };
        pintar(BdApi.Data.load("TraduzAi", "automatica") !== false);
        chave.addEventListener("click", () => {
            const ligada = chave.getAttribute("aria-checked") !== "true";
            BdApi.Data.save("TraduzAi", "automatica", ligada);
            pintar(ligada);
            if (ligada) this.tradutor.iniciar();
            else this.tradutor.parar();
        });
        // Ao lado da Caixa de Entrada; sem ela, solta no canto superior direito.
        const montar = () => {
            const entrada = document.querySelector('[aria-label="Caixa de Entrada"], [aria-label="Inbox"]');
            if (entrada) {
                if (entrada.previousElementSibling === chave) return;
                chave.classList.remove("solta");
                entrada.before(chave);
            } else if (!chave.isConnected) {
                chave.classList.add("solta");
                document.body.append(chave);
            }
        };
        this.observadorChave = new MutationObserver(montar);
        this.observadorChave.observe(document.body, { childList: true, subtree: true });
        montar();
    }

    /** Traduz o que você envia, só quando um idioma está escolhido no seletor. */
    ligarEnvio(buscar) {
        const acoes = BdApi.Webpack.getByKeys("sendMessage", "editMessage");
        if (!acoes) return BdApi.UI.showToast("TraduzAí: tradução de envio indisponível nesta versão do Discord", { type: "warning" });
        const escolhas = () => BdApi.Data.load("TraduzAi", "idiomasPorChat") || {};
        // A escolha global de versões antigas não vale mais.
        BdApi.Data.delete("TraduzAi", "idiomaEnvio");
        const envio = criarEnvio({
            idiomaDo: canal => escolhas()[canal] || "",
            buscar,
            aoFalhar: (texto, erro) => {
                navigator.clipboard.writeText(texto).catch(() => {});
                BdApi.UI.showToast("TraduzAí: não traduziu, então NÃO enviei. Seu texto foi copiado (Ctrl+V)",
                    { type: "error", timeout: 8000 });
                console.warn("[TraduzAí] envio:", erro.message);
            }
        });
        const interceptar = (modulo, metodo, formato) => BdApi.Patcher.instead("TraduzAi", modulo, metodo,
            (alvo, args, original) => envio(alvo, args, original, formato));
        interceptar(acoes, "sendMessage", FORMATOS.mensagem);
        interceptar(acoes, "editMessage", FORMATOS.edicao);
        // Anexos também passam pelo sendMessage; figurinhas têm caminho próprio.
        if (acoes.sendStickers) interceptar(acoes, "sendStickers", FORMATOS.figurinha);
        // O painel lateral de um tópico é outro canal, diferente do que está no endereço.
        const canalDe = area => {
            let no = BdApi.ReactUtils.getInternalInstance(area);
            for (let i = 0; no && i < 40; i++, no = no.return) {
                const id = no.memoizedProps?.channel?.id;
                if (id) return id;
            }
            return location.pathname.split("/")[3] || "";
        };
        const criarSeletor = () => {
            const seletor = document.createElement("select");
            seletor.className = "traduzai-idioma";
            seletor.title = "Idioma em que suas mensagens deste chat serão enviadas";
            for (const [valor, nome] of IDIOMAS_ENVIO) seletor.add(new Option(nome, valor));
            seletor.addEventListener("change", () => {
                const todas = escolhas();
                if (seletor.value) todas[seletor.dataset.canal] = seletor.value;
                else delete todas[seletor.dataset.canal];
                BdApi.Data.save("TraduzAi", "idiomasPorChat", todas);
                seletor.classList.toggle("ativo", !!seletor.value);
            });
            return seletor;
        };
        // Um seletor por caixa de texto: o chat e, se aberto, o tópico ao lado.
        const montar = () => {
            this.montagem = null;
            for (const barra of document.querySelectorAll('[class*="channelTextArea"] [class*="buttons"]')) {
                if (barra.closest('[id^="chat-messages-"]')) continue;
                const area = barra.closest('[class*="channelTextArea"]');
                let seletor = area.querySelector(".traduzai-idioma");
                const canal = canalDe(area);
                if (!seletor) barra.prepend(seletor = criarSeletor());
                else if (seletor.dataset.canal === canal) continue;
                seletor.dataset.canal = canal;
                seletor.value = escolhas()[canal] || "";
                seletor.classList.toggle("ativo", !!seletor.value);
            }
        };
        this.observadorEnvio = new MutationObserver(() => { this.montagem ||= setTimeout(montar, 100); });
        this.observadorEnvio.observe(document.body, { childList: true, subtree: true });
        montar();
    }

    stop() {
        this.ligado = false;
        this.observadorEnvio?.disconnect();
        this.observadorChave?.disconnect();
        this.chave?.remove();
        clearTimeout(this.montagem);
        this.montagem = null;
        this.desligarSelecao?.();
        BdApi.Patcher.unpatchAll("TraduzAi");
        document.querySelectorAll(".traduzai-idioma").forEach(s => s.remove());
        this.tradutor?.parar();
        this.tradutor = null;
        BdApi.DOM.removeStyle("TraduzAi");
    }

    getSettingsPanel() {
        const rotulo = document.createElement("label");
        rotulo.style.cssText = "display:flex;gap:8px;color:var(--text-default, var(--text-normal));cursor:pointer";
        const caixa = document.createElement("input");
        caixa.type = "checkbox";
        caixa.checked = !!BdApi.Data.load("TraduzAi", "traduzirDM");
        caixa.addEventListener("change", () => {
            BdApi.Data.save("TraduzAi", "traduzirDM", caixa.checked);
            this.tradutor?.atualizar();
        });
        rotulo.append(caixa, "Traduzir também mensagens privadas (DMs)");
        return rotulo;
    }
};
