const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const fonte = fs.readFileSync(path.join(__dirname, "../src/core.js"), "utf8");
const nomes = "{ precisaTraduzir, valeTraduzir, lerResposta, remontar, traduzirSaida, criarEnvio, FORMATOS }";
const { precisaTraduzir, valeTraduzir, lerResposta, remontar, traduzirSaida, criarEnvio, FORMATOS } = new Function(`${fonte}; return ${nomes};`)();

test("envio mantém menções, links e código", async () => {
    let pedido;
    const buscar = async url => {
        pedido = new URL(url);
        return { status: 200, json: [["hello ⟦0⟧ see ⟦1⟧ ⟦2⟧", "pt"]] };
    };
    const saida = await traduzirSaida("oi <@123> veja https://a.co/x `npm i`", "en", buscar);
    assert.strictEqual(saida, "hello <@123> see https://a.co/x `npm i`");
    assert.strictEqual(pedido.searchParams.get("tl"), "en");
    assert.strictEqual(pedido.searchParams.get("q"), "oi ⟦0⟧ veja ⟦1⟧ ⟦2⟧");
});

test("envio sem texto não faz pedido, e erro não passa em silêncio", async () => {
    const falha = async () => ({ status: 429, json: null });
    assert.strictEqual(await traduzirSaida("<@1> https://a.co", "en", falha), "<@1> https://a.co");
    await assert.rejects(traduzirSaida("bom dia", "en", falha));
});

const eco = async url => ({ status: 200, json: [["EN " + new URL(url).searchParams.get("q"), "pt"]] });

test("envio: idioma por chat, ordem mantida e falha não envia", async () => {
    const enviadas = [], falhas = [];
    let soltar;
    const trava = new Promise(r => soltar = r);
    const envio = criarEnvio({
        idiomaDo: canal => canal === "a" ? "en" : "",
        buscar: async url => {
            if (url.includes("falha")) return { status: 429, json: null };
            await trava;
            return eco(url);
        },
        aoFalhar: texto => falhas.push(texto)
    });
    const original = (canal, m) => enviadas.push(canal + ":" + m.content);
    const p1 = envio(null, ["a", { content: "primeira" }], original);
    const p2 = envio(null, ["a", { content: "" }], original);
    envio(null, ["b", { content: "outro chat" }], original);
    assert.deepStrictEqual(enviadas, ["b:outro chat"]);
    soltar();
    await Promise.all([p1, p2]);
    assert.deepStrictEqual(enviadas, ["b:outro chat", "a:EN primeira", "a:"]);
    await envio(null, ["a", { content: "falha aqui" }], original);
    assert.strictEqual(enviadas.length, 3);
    assert.deepStrictEqual(falhas, ["falha aqui"]);
});

test("edição, anexo e figurinha com texto são traduzidos", async () => {
    const envio = criarEnvio({ idiomaDo: () => "en", buscar: eco, aoFalhar: () => assert.fail() });
    const recebidos = [];
    const original = (...a) => recebidos.push(a);
    await envio(null, ["c", "m1", { content: "editada" }], original, FORMATOS.edicao);
    await envio(null, ["c", { content: "com foto" }, undefined, { attachmentsToUpload: [1] }], original, FORMATOS.mensagem);
    await envio(null, ["c", [9], "com figurinha"], original, FORMATOS.figurinha);
    assert.deepStrictEqual(recebidos[0], ["c", "m1", { content: "EN editada" }]);
    assert.deepStrictEqual(recebidos[1], ["c", { content: "EN com foto" }, undefined, { attachmentsToUpload: [1] }]);
    assert.deepStrictEqual(recebidos[2], ["c", [9], "EN com figurinha"]);
});

test("envio preserva formatação e link entre parênteses", async () => {
    const saida = await traduzirSaida("**muito bom** [site](https://a.co/x) </play:1>", "en", eco);
    assert.strictEqual(saida, "EN **muito bom** [site](https://a.co/x) </play:1>");
});

test("vietnamita, hindi, francês e alemão não são confundidos", () => {
    for (const t of ["Tôi đã làm", "क्या हाल है", "je suis né ici", "ich esse gern"]) assert.ok(precisaTraduzir(t), t);
});

test("inglês vai para o tradutor", () => {
    for (const t of ["hello everyone", "What is the best build?", "lol that was crazy", "gg"]) assert.ok(precisaTraduzir(t), t);
});

test("outros idiomas também vão", () => {
    for (const t of ["salut tu veux jouer ce soir", "qué tal estás", "こんにちは", "привет всем"]) assert.ok(precisaTraduzir(t), t);
});

test("só mostra o que mudou e não é português", () => {
    assert.ok(valeTraduzir("salut à tous", "olá a todos", "fr", false));
    assert.ok(!valeTraduzir("fala tropa", "fale tropa", "pt", false));
    assert.ok(!valeTraduzir("blz mn bora", "Blz mn bora.", "es", false));
    assert.ok(!valeTraduzir("geral", "em geral", "es", true));
    assert.ok(valeTraduzir("rules", "regras", "en", true));
});

test("português, emoji e links não vão", () => {
    for (const t of ["não sei o que é isso", "você vem hoje?", "então tá bom", "⟦0⟧", "😂😂", "123"]) assert.ok(!precisaTraduzir(t), t);
});

test("lê a resposta do serviço", () => {
    assert.deepStrictEqual(lerResposta([["Olá", "en"]]), { texto: "Olá", idioma: "en" });
    assert.throws(() => lerResposta({}));
});

test("recoloca trechos protegidos, sem perder nenhum", () => {
    assert.deepStrictEqual(remontar("veja ⟦0⟧ agora", 1), ["veja ", 0, " agora"]);
    assert.deepStrictEqual(remontar("veja ⟦ 1 ⟧ e ⟦0⟧", 2), ["veja ", 1, " e ", 0]);
    assert.deepStrictEqual(remontar("sumiu", 1), ["sumiu", " ", 0]);
});
