// Servidor local só para a página de simulação: node test/servidor.js
const http = require("http");
const fs = require("fs");
const path = require("path");

const arquivos = {
    "/": ["simulacao.html", "text/html"],
    "/dist/traduzai.user.js": ["../dist/traduzai.user.js", "text/javascript"]
};

http.createServer((req, res) => {
    const alvo = arquivos[req.url];
    if (!alvo) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": `${alvo[1]}; charset=utf-8`, "Cache-Control": "no-store" });
    res.end(fs.readFileSync(path.join(__dirname, alvo[0])));
}).listen(8766, "127.0.0.1");
