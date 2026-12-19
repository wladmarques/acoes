# 🚔 Bot de Gerenciamento de Ações FiveM RP — Square Cloud & SQLite

Bot profissional para Discord desenvolvido em **TypeScript** e **discord.js v14**, arquitetado especificamente para cidades de **FiveM Roleplay** e homologado para hospedagem na **Square Cloud**.

Utiliza **SQLite local persistente** (com Journal Mode WAL, chaves estrangeiras ativas e transações atômicas `BEGIN IMMEDIATE`), garantindo **100% de integridade contra reservas duplicadas**, sem qualquer dependência de banco de dados externo ou servidor HTTP adicional.

---

## 🌟 Principais Recursos

- **🌐 Painel Web Administrativo Integrado**: Interface web responsiva no navegador com tema escuro (Dark Theme FiveM) para cadastrar, editar, clonar e excluir ações, montar a grade diária de horários fixos, gerenciar regras, analisar pedidos da polícia e baixar backups do SQLite diretamente pelo navegador.
- **🔁 Grade Diária Automática**: Cadastre só os horários fixos de cada ação (ex.: 20:00 e 22:00). O bot abre as vagas de hoje/amanhã sozinho, apaga as vencidas sem uso e mantém a aba de horários limpa, filtrada por dia. Vagas com histórico nunca são apagadas.
- **📅 Agendamento somente para hoje**: Por padrão o jogador só consegue marcar ações do dia atual (no fuso da cidade). Pode ser desligado nas Configurações.
- **🧹 Canal sempre limpo**: As mensagens privadas ("Somente você pode ver") do painel são reaproveitadas durante o agendamento e apagadas sozinhas após 60s sem uso (configurável).
- **🚨 Ocorrências em ações aprovadas**: Cada ação aprovada ganha o botão **[🚨 Registrar Ocorrência]**. A Polícia escolhe o motivo (bandidos não compareceram, desrespeito, quebra de regras, atraso, outro), descreve o que houve e pode anexar um print. Se a ação ainda estava aprovada, ela é **cancelada** na hora, o horário fica fechado e o jogador recebe DM. Tudo aparece no Relatório Geral e no CSV.
- **❌ Ações negadas anunciadas**: Toda rejeição é publicada no canal de ações negadas marcando o jogador que pediu, com o motivo e o nome do policial.
- **📣 Avisos da Polícia**: Embed fixo com o botão **[📢 Enviar Aviso]**. O policial preenche título, mensagem, quem marcar (ninguém, cargo da Polícia, @everyone ou @here) e pode anexar uma imagem; o aviso sai no canal de avisos com o nome dele.
- **🪪 Nome do servidor nos relatórios**: O Painel Web mostra o apelido usado no Discord da Polícia (ex.: "Cel Marques"), e não o nome de usuário do Discord (ex.: "wlad"). Os nomes são atualizados automaticamente quando a patente/apelido muda.
- **🛡️ 100% em Português Brasileiro (pt-BR)**: Todos os comandos, embeds, modais, botões e mensagens no idioma da comunidade.
- **⚡ Prevenção Absoluta de Concorrência**: Bloqueio transacional atômico no SQLite. Se 10 jogadores tentarem agendar o mesmo horário no mesmo milésimo de segundo, apenas um obterá a reserva.
- **👮 Fluxo Policial Seguro**: Painel restrito para a Polícia analisar pedidos com botões interativos `[Aceitar]`, `[Rejeitar]` (modal com justificativa obrigatória) e `[Ver Detalhes]`. Verificação de cargo em tempo real no Discord.
- **📢 Notificações Automáticas e Resilientes**: Fila persistente em SQLite com retry exponencial para anúncios de aprovações, horários liberados novamente e DMs aos jogadores.
- **🏛️ Gestão Completa de Ações e Regras**: Efetivo mínimo/máximo de criminosos e policiais, proporções táticas, armamento mínimo, regras de negociação, saída de perímetro e veículos utilitários.
- **💾 Sistema Robusto de Backups**: Backups manuais (`/backup criar`), backups automáticos periódicos (intervalo configurável), verificação contínua de integridade (`PRAGMA integrity_check`) e rotação de arquivos antigos.
- **☁️ Pronto para Square Cloud**: Arquivo `squarecloud.app` padronizado, gerenciamento de persistência em disco NVMe e script de inicialização automática.

---

## 📁 Estrutura do Projeto

```
├── .env.example                  # Modelo de variáveis de ambiente
├── squarecloud.app               # Arquivo oficial de configuração da Square Cloud
├── squarecloud.config            # Arquivo alternativo (mesmo conteúdo, compatibilidade macOS)
├── squarecloud.ignore            # Arquivos ignorados no upload/deploy
├── package.json                  # Dependências e scripts de automação
├── tsconfig.json                 # Configuração do compilador TypeScript
├── tsconfig.test.json            # Configuração TypeScript para suíte de testes
├── README.md                     # Manual principal de instruções
├── DEPLOY_SQUARECLOUD.md         # Guia passo a passo de deploy na Square Cloud
├── data/                         # (criado automaticamente) banco SQLite acoes.sqlite
├── backups/                      # (criado automaticamente) cópias de segurança do SQLite
├── src/
│   ├── index.ts                  # Ponto de entrada, inicialização e graceful shutdown
│   ├── config/
│   │   ├── env.ts                # Validação de variáveis de ambiente
│   │   └── constants.ts          # Cores, emojis e textos padronizados
│   ├── database/
│   │   ├── connection.ts         # Conexão SQLite (WAL, Foreign Keys, Timeout)
│   │   ├── schema.ts             # Migrações seguras e verificação de integridade
│   │   ├── init.ts               # Inicialização opcional de um banco vazio (npm run init-db)
│   │   └── repositories/         # Camada de acesso a dados (Ações, Horários, etc.)
│   ├── discord/
│   │   ├── client.ts             # Instância do Discord Client com intents necessárias
│   │   ├── deployCommands.ts     # Registro de Slash Commands na API do Discord
│   │   ├── commands/             # Definição e execução dos Slash Commands
│   │   ├── handlers/             # Tratamento de botões, modais e select menus
│   │   └── embeds/               # Construtores de embeds visuais
│   ├── services/
│   │   ├── agendamentoService.ts # Lógica atômica e transacional de agendamento
│   │   ├── policiaService.ts     # Aprovações, rejeições e liberação de vagas
│   │   ├── notificacaoWorker.ts  # Fila persistente de entrega de avisos
│   │   ├── painelService.ts      # Renderização e atualização do painel público
│   │   ├── gradeService.ts       # Grade diária: abre vagas do dia e limpa as vencidas
│   │   ├── ocorrenciaService.ts  # Ocorrências em ações aprovadas (cancelamento atômico)
│   │   ├── avisosService.ts      # Painel e publicação de avisos da Polícia
│   │   ├── nomesService.ts       # Nome no servidor da Polícia (apelido) para relatórios
│   │   └── backupService.ts      # Backups atômicos via VACUUM INTO e rotação
│   ├── types/                    # Interfaces e tipos do TypeScript
│   └── utils/
│       ├── logger.ts             # Sistema central de logs com timestamps
│       ├── mutex.ts              # Mutex assíncrono para serialização de transações
│       ├── permissions.ts        # Validação de cargos administrativos e policiais
│       └── timeUtils.ts          # Manipulação de fuso horário (America/Belem)
└── tests/
    ├── bootstrap.ts              # Isola os testes em diretório temporário
    └── runner.ts                 # Suíte de testes com 37 cenários automatizados
```

---

## 🛠️ Comandos Slash Disponíveis

| Comando | Descrição | Permissão |
| :--- | :--- | :--- |
| `/acoes` | Abre o painel público com todas as ações e horários | Todos |
| `/painel-admin` | Visão geral da administração e atalhos rápidos | Admin |
| `/solicitacoes` | Consulta solicitações do jogador ou pendentes da polícia | Todos / Polícia |
| `/agendamentos` | Visualiza o calendário de ações aprovadas | Todos |
| `/agendamento detalhes` | Exibe regras, histórico e oficiais de uma solicitação | Todos |
| `/agendamento cancelar` | Cancela solicitação pendente (jogador) ou aprovada (admin) | Jogador / Admin |
| `/agendamento concluir` | Marca uma ação como finalizada na cidade | Polícia / Admin |
| `/agendamento liberar` | Libera um horário vago ou suspenso manualmente | Admin |
| `/acao criar` | Cadastra uma nova ação (criminosos, polícia, regras, imagem) | Admin |
| `/acao editar` | Edita uma ação (só os campos informados mudam; horários e reservas são mantidos) | Admin |
| `/acao clonar` | Cria uma nova ação copiando regras, porte e imagem de outra (opcional: horários futuros) | Admin |
| `/acao excluir` | Exclui uma ação sem solicitações ativas | Admin |
| `/acao suspender` | Suspende temporariamente uma ação do painel público | Admin |
| `/acao ativar` | Reativa uma ação suspensa | Admin |
| `/acao grade-adicionar` | Adiciona um horário fixo diário (as vagas abrem sozinhas todo dia) | Admin |
| `/acao grade-listar` | Lista a grade diária de todas as ações | Admin |
| `/acao grade-remover` | Remove um horário fixo da grade (reservas são mantidas) | Admin |
| `/acao horario-adicionar` | Adiciona uma vaga extra em um dia específico (fora da grade) | Admin |
| `/configurar cargos` | Define os cargos da Polícia e da Administração | Admin |
| `/configurar canais` | Vincula os canais de texto para painéis e avisos (inclui ações negadas, painel de avisos e avisos da Polícia) | Admin |
| `/configurar parametros` | Define fuso horário, antecedência, limites, grade diária, regra "somente hoje" e limpeza de mensagens | Admin |
| `/configurar status` | Exibe a configuração atual completa do bot | Admin |
| `/backup criar` | Executa um backup atômico imediato do SQLite | Admin |
| `/backup status` | Consulta integridade, tamanho e histórico de backups | Admin |
| `/painel reconstruir` | Recria ou sincroniza a mensagem do painel público | Admin |
| `/painel avisos` | Publica ou atualiza o embed com o botão "Enviar Aviso" da Polícia | Admin |

---

## 🧪 Testes Automatizados (37 Cenários Validados)

Para executar a bateria de testes completa (37 cenários). Os testes rodam em um **diretório temporário isolado** e nunca alteram `data/acoes.sqlite` nem a pasta `backups/`:

```bash
npm test
```

A suíte valida:
1. Criação de ação com regras completas e imagem.
2. Cadastro de múltiplos horários.
3. Renderização correta do painel público.
4. Solicitação de horário por jogador.
5. Bloqueio para outro jogador tentar o mesmo horário.
6. Teste de alta concorrência simultânea (apenas 1 ganha a reserva).
7. Impedimento de decisões policiais por usuários sem cargo.
8. Aprovação policial e notificação.
9. Rejeição policial com justificativa obrigatória.
10. Liberação imediata do horário após rejeição.
11. Notificação pública de vaga liberada novamente.
12. Cancelamento com justificativa pelo administrador.
13. Recuperação de dados após reinicialização simulada.
14. Recuperação do painel se a mensagem for deletada.
15. Criação de backup consistente via `VACUUM INTO`.
16. Restauração de backup e teste de integridade SQLite.
17. Tolerância a falhas na fila de notificações (DMs bloqueadas).
18. Confirmação de zero duplicidades no SQLite.
19. Execução de migrações sem perda de dados históricos.
20. Conformidade estrutural com o padrão da Square Cloud.
21. Limites diários estritos por porte (grande / médio / total).
22. Painel público categorizado por porte, sem poluição visual.
23. Exclusão de ação com proteção contra solicitações ativas.
24. Edição de ação: alteração parcial, preservação de horários/reservas e validações.
25. Clonagem de ação: nome automático, status SUSPENSA e cópia segura de horários futuros.
26. Fuso horário da cidade aplicado a datas/horas + whitelist de configurações.
27. Grade diária: validações, geração automática de hoje+amanhã e sincronização idempotente.
28. Grade diária: limpeza de vencidas preservando vagas com solicitações e adoção de avulsos.
29. Grade diária: alteração de hora/dias/duração, pausa, suspensão da ação e remoção coerentes.
30. Listas do Discord exibem apenas vagas futuras de ações ativas, respeitando a antecedência.
31. Regra "somente hoje": pedidos para outros dias são recusados e só as vagas de hoje são ofertadas.
32. Limpeza de mensagens efêmeras: apagadas após o tempo sem uso, renovadas durante o agendamento, sem afetar comandos admin.
33. Ação negada: anúncio enfileirado no canal de ações negadas marcando o jogador (sem duplicar).
34. Ocorrência em ação aprovada: validações, cancelamento atômico, horário fechado, DM, auditoria, relatório e CSV.
35. Botão "Pequenas" removido do painel público.
36. Relatórios exibem o apelido do servidor da Polícia e agregam por ID (não pelo nome).
37. Avisos da Polícia: menções controladas, imagem anexada, painel/formulário e auditoria.

---

## 🚀 Como Iniciar Localmente

```bash
# 1. Instalar dependências
npm install

# 2. Configurar o arquivo .env
cp .env.example .env
# Edite o .env com seu DISCORD_TOKEN, DISCORD_CLIENT_ID e DISCORD_GUILD_ID

# 3. Compilar o TypeScript
npm run build

# 4. Iniciar o bot (o banco data/acoes.sqlite é criado VAZIO automaticamente)
npm start
```

> ℹ️ **Versão final de produção:** o sistema é entregue **sem nenhuma ação, horário, solicitação ou log de exemplo**. Todo o conteúdo é cadastrado pela administração (Painel Web ou `/acao criar`). Não existe senha padrão do Painel Web — defina `WEB_ADMIN_PASSWORD`.

Consulte o arquivo **[DEPLOY_SQUARECLOUD.md](./DEPLOY_SQUARECLOUD.md)** para o guia completo de deploy em produção na **Square Cloud**.

### Discord VANTUS (painel de ações adicional)

1. Adicione o bot aos três servidores e habilite o intent privilegiado **Server Members** no Developer Portal; ele precisa consultar os membros e cargos do Discord do ilegal.
2. Configure `DISCORD_GUILD_VANTUS_ID` no ambiente com o ID do Discord VANTUS e reinicie o bot. `DISCORD_GUILD_ID` continua sendo o Discord do ilegal e `DISCORD_GUILD_POLICIA_ID` o da Polícia.
3. No painel web, em **Configurações → Canais do Discord VANTUS**, informe o cargo de cidadão autorizado e os canais de painel, aprovadas, negadas e ocorrências. Alternativamente, o cargo pode ser definido em `VANTUS_CIDADAO_ROLE_ID` no ambiente; o valor do painel tem prioridade. O bot precisa visualizar e enviar mensagens nesses canais.
4. O painel do VANTUS é publicado automaticamente e compartilha as mesmas vagas e limites do painel do ilegal. Ao enviar a solicitação, o cargo de cidadão é verificado novamente. Os cargos do usuário no Discord do ilegal são comparados às organizações cadastradas no painel. Se não for membro daquele servidor ou não possuir cargo de organização, o grupo opcional informado é registrado com o nome e ID do solicitante. Se não for possível consultar o servidor ou houver mais de uma organização identificada, a solicitação é bloqueada até a administração corrigir o acesso/cargos.
5. Aprovadas, negadas e ocorrências também são enviadas aos canais VANTUS configurados. Os relatórios compartilham os mesmos registros por família ou jogador; o grupo livre não se torna uma organização cadastrada. Nos cartões de aprovadas, apenas o solicitante pode usar o botão de cancelamento, respeitando a antecedência existente. A staff mantém o cancelamento pelo painel web.

Teste local: `node --test tests/*.test.js`. Após configurar IDs, valide os três servidores com uma solicitação, uma aprovação, um cancelamento e uma ocorrência antes de usar em produção.
