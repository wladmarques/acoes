# Emojis padrão do VANTUS (card de agendamento)

Pack de **21 ícones** (estilo *app icon*: círculo em gradiente + símbolo branco) usados nos cards
do fluxo de agendamento — cabeçalho, passos 1/2/3, controles e card expirado.

- Formato: PNG 128×128, cantos transparentes, < 256 KB (formato exato de emoji do Discord)

### Subir automaticamente (recomendado)
```bash
node scripts/subir-emojis.js                # usa o DISCORD_GUILD_ID do .env
node scripts/subir-emojis.js <guildId>      # servidor específico
node scripts/subir-emojis.js <guildId> --forcar   # substitui emojis com o mesmo nome
```
Requisitos: `.env` com `DISCORD_TOKEN` (token do bot), o bot **no servidor** com as permissões
**Gerenciar Emojis** + **Criar Expressões** (ou cargo de admin). A execução é idempotente (pula o que já existe) e salva os códigos em
`emoji-codes.json` na raiz.

### Subir manualmente
Configurações do Servidor → **Emojis e Adesivos** → **Enviar Emoji** (permissão de Gerenciar Emojis).
- Os **códigos** dos emojis (ex.: `<:osso:123>`) mudam a cada servidor — ao trocar de servidor,
  envie os novos códigos para reconfigurar o bot.

## Mapa dos arquivos

| Arquivo | Função | Onde aparece |
|---|---|---|
| `calendario.png` | 📅 Título "Agendar Nova Ação" | Cabeçalho dos passos 1/2/3 + botão "Agendar Ação" do card público |
| `porte_pequeno.png` | 🟢 Pequeno Porte | Botão + textos do passo 1 (e linha "Tipo:" dos passos 2/3) |
| `porte_medio.png` | 🟡 Médio Porte | Idem |
| `porte_grande.png` | 🔴 Grande Porte | Idem |
| `cronometro.png` | ⏱ Antecedência mínima | Passo 1 |
| `grafico.png` | 📊 Vagas abertas no momento | Passo 1 |
| `check.png` | ✅ Vagas livres / Disponível | Passos 1/2/3 |
| `x_mark.png` | ❌ Sem vagas no momento | Passos 1/2 |
| `osso.png` | 💀 Botão de cada ação | Passo 2 |
| `clipboard.png` | 📋 Header "Ações disponíveis" | Passo 2 + botão "Minhas Solicitações" do card público |
| `alerta.png` | ⚠️ Sem vagas / avisos | Passos 2/3 |
| `info.png` | ℹ️ Descrição/nota da ação | Passo 2 |
| `relogio_horarios.png` | 🕒 Header "Horários disponíveis" | Passo 3 |
| `relogio_botao.png` | 🕐 Botão de cada horário | Passo 3 |
| `cadeado.png` | 🔒 Reservada até / Ocupado / Encerrado | Passo 3 |
| `ampulheta.png` | ⏳ Expiração (5 min) / Passo expirado | Rodapé dos passos + card expirado |
| `paginas.png` | 📄 Paginação (Página X de Y) | Passos 2/3 |
| `voltar.png` | ↩️ Botão Voltar | Passos 2/3 |
| `anterior.png` | ◀️ Botão Anterior | Passos 2/3 |
| `proximo.png` | ▶️ Botão Próximo | Passos 2/3 |
| `refresh.png` | 🔄 Recomeçar (passo expirado) | Card expirado + botão "Atualizar Painel" do card público |
