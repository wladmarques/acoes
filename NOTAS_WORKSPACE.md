# Notas do Workspace

Este workspace contém o bot **Ações VANTUS** (FiveM RP · Discord · Square Cloud) pronto para desenvolvimento.

## O que foi importado (2026-12-05)

- `dist/` — build de produção compilado (TypeScript → JS), **versionado** (é o artefato executável).
- `data/acoes.sqlite` + `backups/` — banco e backups de produção, **NÃO versionados** (`.gitignore`).
- `package.json`, `package-lock.json`, configs da Square Cloud, docs.

## ⚠️ O que está FALTANDO para reconstruir do zero

- `src/` — código-fonte TypeScript original.
- `tsconfig.json` e `tsconfig.test.json`.
- `tests/` — suíte de testes (37 cenários).
- `.env` — variáveis do bot (token do Discord, IDs de canais/cargos, senha do painel web).

Sem `src/` + `tsconfig.json`, o `npm run build` não funciona. Para atualizações:
1. **Ideal:** enviar o projeto-fonte completo (com `src/`, `tsconfig.json` e `tests/`); ou
2. **Alternativa:** editar os arquivos compilados em `dist/` diretamente (viável para mudanças pontuais; os `.js.map` indicam os caminhos originais em `src/`).

## Como o ambiente foi preparado neste sandbox

O sandbox bloqueia `nodejs.org` e `release-assets.githubusercontent.com`, então o `npm install` padrão falha no módulo nativo `sqlite3` (não baixa o prebuild nem os headers do Node para o node-gyp). O que funcionou:

```bash
# 1. Instala tudo sem scripts de build
npm install --ignore-scripts

# 2. Headers do Node v22.22.3 (clone esparsdo do nodejs/node, só o necessário)
git clone --depth 1 --branch v22.22.3 --filter=blob:none --sparse https://github.com/nodejs/node /home/user/node-src
cd /home/user/node-src && git sparse-checkout set src deps/uv/include deps/v8/include

# 3. Compila o sqlite3 nativo contra esses headers (o amalgamation SQLite já vem no pacote)
cd node_modules/sqlite3 && npx node-gyp rebuild --nodedir=/home/user/node-src
```

- `node-gyp` usa o `process.config` do Node corrente quando `include/node/config.gypi` não existe no nodedir.
- O binário fica em `node_modules/sqlite3/build/Release/node_sqlite3.node`.
- Validação feita: banco de produção abre em WAL, `integrity_check` OK, todas as dependências carregam.

## Comandos

| Comando | Observação |
| :--- | :--- |
| `npm start` | Sobe o bot (exige `.env` com `DISCORD_TOKEN` etc. — o sandbox não alcança o Discord). |
| `npm run init-db` | Cria/inicializa um banco vazio no `DB_PATH`. |
| `npm test` | Exige `src/` + `tsconfig.test.json` (ausentes). |
| `npm run build` | Exige `src/` + `tsconfig.json` (ausentes). |
