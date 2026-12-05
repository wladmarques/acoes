# 📖 Guia Completo de Instalação, Deploy na Square Cloud & Manutenção

Este guia prático e detalhado explica o processo de ponta a ponta para configurar o bot no Discord Developer Portal, preparar o projeto e hospedá-lo com segurança na **Square Cloud**.

---

## 1. Criar o Aplicativo no Discord Developer Portal

1. Acesse o [Discord Developer Portal](https://discord.com/developers/applications).
2. Faça login com sua conta do Discord.
3. No canto superior direito, clique em **"New Application"**.
4. Insira o nome do seu bot (exemplo: `Ações FiveM RP`) e clique em **Create**.
5. Na aba lateral **General Information**, você pode adicionar o ícone do bot e copiar o **Application ID** (este é o seu `DISCORD_CLIENT_ID`).

---

## 2. Configurar o Bot e Permissões

1. No menu lateral esquerdo, clique na aba **"Bot"**.
2. Clique no botão **"Reset Token"** (ou "Add Bot") e confirme.
3. **Copie o Token gerado e guarde-o com segurança** (este é o seu `DISCORD_TOKEN`). Nunca compartilhe esse token publicamente.
4. Na mesma página, desça até a seção **Privileged Gateway Intents** e ative as seguintes opções:
   - ✅ **Server Members Intent** (necessário para checagem precisa de cargos)
   - ✅ **Message Content Intent** (necessário para ler interações e comandos de texto)
5. Clique em **"Save Changes"** no rodapé.

---

## 3. Convidar o Bot para o Servidor

1. No menu lateral esquerdo, navegue até **"OAuth2"** > **"URL Generator"**.
2. Na seção **SCOPES**, marque:
   - ✅ `bot`
   - ✅ `applications.commands` (necessário para os comandos slash)
3. Na seção inferior **BOT PERMISSIONS**, selecione as seguintes permissões:
   - ✅ `Administrator` (Recomendado para servidores oficiais de FiveM, ou selecione: `Manage Roles`, `Manage Channels`, `Send Messages`, `Embed Links`, `Attach Files`, `Read Message History`, `Use External Emojis`, `Use Slash Commands` e, se os avisos da Polícia forem marcar todo mundo, `Mention @everyone, @here and All Roles`).
4. Role até o rodapé e copie a URL gerada no campo **"Generated URL"**.
5. Abra essa URL no seu navegador, escolha o seu servidor FiveM e clique em **Autorizar**.

---

## 4. Como Obter os IDs de Cargos e Canais no Discord

Para que o bot saiba quem é a polícia e onde postar os painéis, você precisa dos IDs do Discord:

1. No seu Discord, abra as **Configurações de Usuário** (ícone de engrenagem) > **Avançado**.
2. Ative a opção **Modo Desenvolvedor** (Developer Mode).
3. Agora obtenha os IDs clicando com o **botão direito**:
   - **ID do Servidor (`DISCORD_GUILD_ID`)**: Clique com o botão direito no ícone do servidor na barra lateral esquerda e selecione **Copiar ID do Servidor**.
   - **ID do Cargo da Polícia (`POLICIA_ROLE_ID`)**: Vá em *Configurações do Servidor* > *Cargos*, clique nos três pontinhos ao lado do cargo da Polícia e escolha **Copiar ID do cargo**.
   - **ID do Cargo da Staff/Admin (`ADMIN_ROLE_ID`)**: Faça o mesmo para o cargo de Administrador.
   - **IDs dos Canais de Texto**: Clique com o botão direito sobre cada canal desejado (`painel-de-acoes`, `solicitacoes-policia`, `acoes-aprovadas`, `vagas-liberadas`, `logs-staff`) e clique em **Copiar ID do canal**.

---

## 5. Configurar as Variáveis de Ambiente

Crie ou edite o arquivo `.env` com base no `.env.example`:

```env
# Discord
DISCORD_TOKEN=MTE5OTg4...seu_token_aqui...
DISCORD_CLIENT_ID=123456789012345678
DISCORD_GUILD_ID=987654321098765432
# (Opcional) Servidor da Polícia, se for diferente do servidor acima — usado para mostrar o apelido do policial nos relatórios
DISCORD_GUILD_POLICIA_ID=

# Banco SQLite
DB_PATH=data/acoes.sqlite

# Ambiente e Fuso Horário
NODE_ENV=production
TIMEZONE=America/Belem

# Cargos
POLICIA_ROLE_ID=888888888888888888
ADMIN_ROLE_ID=999999999999999999

# Canais
CANAL_PAINEL_PUBLICO_ID=111111111111111111
CANAL_SOLICITACOES_POLICIA_ID=222222222222222222
CANAL_NOTIFICACOES_DECISOES_ID=333333333333333333
CANAL_HORARIOS_LIVRES_ID=444444444444444444
CANAL_LOGS_ID=555555555555555555

# Painel Web (defina uma senha forte — não existe senha padrão)
WEB_ENABLED=true
PORT=80
WEB_ADMIN_PASSWORD=sua_senha_forte_aqui
SUBDOMAIN=seu-subdominio

# Parâmetros Operacionais
ANTECEDENCIA_MINIMA_MINUTOS=30
MAX_DIAS_AGENDAMENTO=7
INTERVALO_MIN_ACOES_MINUTOS=15
BACKUP_INTERVAL_HOURS=6
MAX_BACKUPS_RETAINED=10
```

> **Dica Square Cloud:** No painel da Square Cloud, você pode cadastrar essas variáveis diretamente na aba **"Configurações" / "Variáveis de Ambiente"**, mantendo seu `.env` protegido e fora do arquivo ZIP.

---

## 6. Persistência do SQLite na Square Cloud

A Square Cloud executa suas aplicações em containers isolados com armazenamento em disco NVMe de alta velocidade.

- O caminho configurado por padrão é `DB_PATH=data/acoes.sqlite`.
- Ao inicializar, o bot cria automaticamente o diretório `data/` e um banco **vazio** (somente estrutura). Nenhuma ação ou horário de exemplo é inserido.
- O arquivo de banco **não faz parte do ZIP de deploy** (e está no `squarecloud.ignore`), então atualizações nunca sobrescrevem os dados de produção.
- O SQLite está configurado em **WAL Mode (Write-Ahead Logging)** com `PRAGMA synchronous = NORMAL`, permitindo alta concorrência de leitura e escrita e prevenindo corrupção em caso de reinicializações.
- Para proteger seus dados contra perda acidental durante atualizações, o bot conta com o sistema de backups automáticos periódicos na pasta `backups/` e suporte para download manual via `/backup criar`.

---

## 7. Preparar o Projeto para Produção

Antes de enviar para a hospedagem, o código TypeScript precisa ser compilado para JavaScript puro:

```bash
# 1. Instale as dependências
npm install

# 2. Compile o TypeScript para a pasta dist/
npm run build

# 3. Teste para garantir 100% de conformidade
npm test
```

A compilação gerará a pasta `dist/` com o arquivo principal `dist/index.js`.

---

## 8. Configuração do `squarecloud.app`

O arquivo `squarecloud.app` já está configurado na raiz do projeto com as diretrizes aceitas pela plataforma para rodar **tanto o Bot quanto o Painel Web**:

```ini
MAIN=dist/index.js
MEMORY=512
VERSION=recommended
DISPLAY_NAME=FiveM Acoes Bot
DESCRIPTION=Sistema de gerenciamento de acoes RP FiveM com Painel Web
AUTORESTART=true
START=node dist/index.js
SUBDOMAIN=fivem-acoes-painel
```

### Explicação dos parâmetros:
- `MAIN=dist/index.js`: Arquivo que a Square Cloud utilizará como inicializador da aplicação.
- `MEMORY=512`: Quantidade de memória RAM alocada em megabytes (512 MB é o ideal para bots com banco de dados local SQLite e painel web integrado).
- `VERSION=recommended`: Utiliza a versão LTS estável do Node.js recomendada pela Square Cloud (Node 20+).
- `DISPLAY_NAME=FiveM Acoes Bot`: Nome exibido no painel de controle.
- `AUTORESTART=true`: Se a aplicação cair ou reiniciar, ela volta automaticamente sem intervenção manual.
- `START=node dist/index.js`: Comando explícito de execução da aplicação.
- `SUBDOMAIN=fivem-acoes-painel`: Habilita o **Painel Web** no endereço oficial da Square Cloud: `https://fivem-acoes-painel.squareweb.app`.

---

## 8.1. Acessando e Usando o Painel Web no Navegador

Ao iniciar o bot na Square Cloud (ou localmente), o Painel Web estará acessível no seu navegador:

- **Endereço Square Cloud:** `https://seu-subdominio.squareweb.app` (configurado em `SUBDOMAIN`)
- **Endereço Local / Testes:** `http://localhost:3000`
- **Senha de Administrador:** a definida na variável `WEB_ADMIN_PASSWORD`. **Não existe senha padrão.** Se a variável não for configurada, o bot gera uma senha temporária aleatória a cada reinício e a exibe apenas no console da Square Cloud.
- **Proteção contra força bruta:** após 5 senhas incorretas, o IP fica bloqueado por 5 minutos.

### Recursos do Painel Web:
1. **Visão Geral**: Métricas em tempo real de ações ativas, horários livres, pedidos pendentes e ações agendadas.
2. **Ações RP**: Cadastro visual de novas ações com todas as regras táticas (criminosos, polícia, armamento, negociação, saída de perímetro e locais proibidos) e ativação/suspensão instantânea.
3. **Horários & Vagas**: Adicione horários específicos ou gere semanas inteiras de vagas em lote com 1 clique.
4. **Análise Policial**: A Polícia e a Staff podem aprovar ou rejeitar solicitações diretamente pelo navegador.
5. **Sincronização em Tempo Real**: Qualquer ação criada, editada ou aprovada no Painel Web atualiza o painel público no Discord automaticamente!
6. **Backups com 1 Clique**: Dispare um backup SQLite pelo navegador e baixe o arquivo `.sqlite` diretamente para o seu computador.

---

## 9. Como Enviar o Projeto para a Square Cloud

### Método 1: Pelo Painel Web da Square Cloud (Recomendado)

1. No seu computador, selecione os arquivos do projeto.
2. Certifique-se de que os seguintes itens estão incluídos na raiz do arquivo `.zip`:
   - `dist/` (pasta com o código compilado)
   - `package.json`
   - `package-lock.json`
   - `squarecloud.app`
   - `squarecloud.config`
3. **NÃO inclua** a pasta `node_modules/` nem a pasta `tests/` no ZIP (a Square Cloud instala as dependências automaticamente a partir do `package.json`).
4. Compacte tudo em um arquivo `.zip` (exemplo: `bot-acoes.zip`).
5. Acesse o [Painel da Square Cloud](https://squarecloud.app/dashboard).
6. Clique em **"Upload"** / **"Adicionar Aplicação"** e selecione o seu arquivo `.zip`.
7. Configure as Variáveis de Ambiente no painel com os dados do seu bot.

### Método 2: Pela Square Cloud CLI

Se você utiliza o terminal com a CLI oficial:

```bash
# Faça login na CLI (se for a primeira vez)
squarecloud auth login

# Faça o upload inicial
squarecloud upload

# Para futuras atualizações parciais sem apagar o banco:
squarecloud commit -r
```

---

## 10. Iniciar e Verificar os Logs

1. No painel da Square Cloud, clique na aplicação e depois no botão **"Iniciar"** (Start).
2. Clique na aba **"Logs"** / **"Terminal"**.
3. Você verá as seguintes mensagens de inicialização com sucesso:
   ```
   [INFO] [BANCO] Diretório persistente criado: /app/data
   [INFO] [BANCO] Conectando ao SQLite em: /app/data/acoes.sqlite
   [INFO] [BANCO] Modo de Journal ativado: wal
   [INFO] [SCHEMA] Tabelas e índices verificados/criados com sucesso.
   [INFO] [DISCORD] Conectado com sucesso como NomeDoBot#1234!
   [INFO] [DEPLOY_COMMANDS] Comandos registrados com sucesso na Guild!
   [INFO] [NOTIFICAÇÕES] Fila persistente de notificações iniciada.
   [INFO] [BACKUP] Agendador de backup automático iniciado (Intervalo: 6h).
   ✅ SISTEMA TOTALMENTE OPERACIONAL NA SQUARE CLOUD!
   ```

---

## 11. Como Cadastrar a Primeira Ação

1. No Discord, vá em qualquer canal onde você tenha permissão de Administrador.
2. Use o comando slash:
   ```
   /acao criar
   ```
3. Preencha os campos interativos conforme as regras da sua cidade:
   - `nome`, `categoria`, `descricao` — identificação da ação
   - `porte` — `PEQUENO`, `MEDIO` ou `GRANDE` (define os limites diários)
   - `min_criminosos` / `max_criminosos` / `min_policiais` / `max_policiais`
   - `armamento`, `proporcao`
   - `negociacao`, `saida_liberada`, `veiculos_utilitarios` — verdadeiro/falso
   - `locais_proibidos`, `imagem_url` e demais campos opcionais

   > Também é possível cadastrar tudo pelo **Painel Web** (aba *Ações RP*), que oferece um formulário visual completo.
4. Em seguida, defina os **horários fixos diários** da ação (Grade Diária — veja a seção 11.2):
   ```
   /acao grade-adicionar acao_id:1 hora:20:00 duracao:60
   /acao grade-adicionar acao_id:1 hora:22:00
   ```
   Pronto: a partir de agora as vagas das 20:00 e 22:00 abrem sozinhas todos os dias.
   - Para uma vaga extra, só em um dia específico (fora da grade):
     ```
     /acao horario-adicionar acao_id:1 data:2026-10-25 hora:18:00 duracao:60
     ```

---

### 11.1. Editar ou Clonar uma Ação

**Pelo Painel Web** (aba *Ações Cadastradas*), cada cartão possui:
- **✏️ Editar**: abre o formulário preenchido com os dados atuais. Horários, reservas e histórico são mantidos e o painel público do Discord é atualizado automaticamente.
- **📄 Clonar**: abre o formulário com uma cópia (nome sugerido `<nome> (Cópia)`), que pode ser ajustada antes de salvar. Opções:
  - *Copiar a grade diária e os horários extras futuros*: horários fixos e vagas extras copiados sempre como 🟢 disponíveis (reservas e solicitações nunca são copiadas);
  - *Ativar imediatamente*: se desmarcado, a cópia nasce **SUSPENSA** para revisão e não aparece no painel público.

**Pelo Discord:**
```
/acao editar id:3 porte:GRANDE max_policiais:12
/acao clonar id:3 novo_nome:Banco Paleto copiar_horarios:True ativar:False
```
No `/acao editar`, apenas os campos preenchidos são alterados. Use `remover_imagem:True` para tirar a imagem. Todas as edições e clonagens ficam registradas na auditoria.

---

### 11.2. Grade Diária (horários fixos que se repetem todo dia)

Como as ações acontecem **todos os dias** e só muda o horário, você não precisa mais cadastrar uma vaga por dia. Cadastre apenas os horários fixos de cada ação (ex.: Joalheria às 20:00 e 22:00) e o bot cuida do resto:

| O que o bot faz sozinho | Quando |
|---|---|
| Abre as vagas de **hoje** e de **amanhã** (configurável) a partir da grade | Ao iniciar e a cada 5 minutos |
| Apaga as vagas que já passaram e **não tiveram nenhuma solicitação** | Ao iniciar e a cada 5 minutos |
| Ajusta as vagas livres quando você muda hora, duração ou dias da semana | Na hora em que salva |
| Remove as vagas livres de ação suspensa ou horário pausado (e recria ao reativar) | Na hora em que salva |
| Atualiza o painel público do Discord | Sempre que algo mudar |

**Segurança dos dados:** vagas reservadas, agendadas ou que já tiveram qualquer solicitação **nunca são apagadas** — o histórico e os relatórios continuam completos. Se uma dessas vagas sair da grade, ela é apenas fechada (⚪ Suspenso).

**Pelo Painel Web** (aba *Horários & Vagas*):
- **🔁 Grade Diária**: cada ação aparece com seus horários (`🕒 20:00 · 60min`). Use **＋ horário** para adicionar, **✏️** para editar (hora, duração, dias da semana, pausar) e **✖** para remover.
- **📅 Vagas do Dia**: mostra **somente o dia selecionado** (Hoje, Amanhã, próximos dias), com filtros por ação e status. A coluna *Origem* indica 🔁 Grade ou ✋ Extra. **Fechar vaga** fecha só aquele dia, sem mexer na grade.
- **➕ Horário Extra (avulso)**: vaga única em um dia específico, fora da grade.
- Em *Configurações*, o campo **"Grade Diária: abrir vagas com quantos dias de antecedência"** define a janela (0 = só hoje, 1 = hoje e amanhã — padrão; máximo 14 e nunca além do "Limite Máximo de Dias no Futuro").

**Pelo Discord:**
```
/acao grade-adicionar acao_id:1 hora:20:00 duracao:60 dias:Todos os dias
/acao grade-listar
/acao grade-remover id:<ID do horário fixo>
/configurar parametros grade_dias:1
```

> O antigo **"Gerar em Lote"** foi substituído pela Grade Diária. As vagas que você já tinha gerado em lote continuam válidas: as que passarem sem uso são limpas automaticamente, e as que coincidirem com um horário fixo (mesma ação, dia e hora) são assumidas pela grade, sem duplicar.

---

### 11.3. Regras do Jogador: Somente Hoje e Canal Limpo

**📅 Agendamento somente para o dia de hoje (ativado por padrão)**
- No Discord, o painel, a lista de vagas e o menu de horários mostram **apenas as vagas de hoje** (no fuso configurado, `America/Belem` por padrão). O painel público exibe o aviso *"As ações só podem ser marcadas para o dia de hoje"*.
- Se alguém tentar confirmar uma vaga de outro dia, o bot recusa com a mensagem *"As ações só podem ser marcadas para o dia de hoje"*. A regra é verificada dentro da mesma transação atômica da reserva.
- A administração continua podendo abrir vagas de outros dias (Grade Diária com antecedência ou Horário Extra). Elas aparecem no Painel Web, mas só ficam disponíveis para os jogadores no próprio dia.
- Na virada do dia, o painel público é renovado automaticamente com as vagas do novo dia.
- Para desligar: Painel Web → *Configurações* → desmarque **"Jogadores só podem marcar ações para o dia de hoje"**, ou use `/configurar parametros somente_hoje:False`.

**🧹 Mensagens privadas que somem sozinhas**
- Todo o agendamento acontece em **uma única mensagem privada**: detalhes da ação → escolha do horário → confirmação → resultado. Cada etapa substitui a anterior, em vez de empilhar mensagens.
- Depois de **60 segundos sem uso** (configurável), a mensagem é apagada automaticamente. Enquanto o jogador continua clicando, o tempo é renovado, então ela nunca some no meio do agendamento.
- O resultado da solicitação continua chegando por **DM** e no canal de avisos, então nada se perde quando a mensagem some.
- Respostas de comandos administrativos (`/acao`, `/configurar`, `/backup`...) **não** são apagadas.
- Para ajustar: Painel Web → *Configurações* → **"Apagar mensagens privadas do painel após (segundos sem uso)"**, ou `/configurar parametros apagar_mensagens_seg:90`. Use `0` para desativar. O máximo é 840 s (14 min): depois de 15 minutos o Discord não permite mais que o bot apague a mensagem.

> Se o bot reiniciar enquanto uma mensagem privada está aberta, ela não é apagada pelo bot. Isso não causa problema: mensagens privadas não ficam gravadas no canal e desaparecem quando o jogador recarrega o Discord ou troca de canal.

### 11.4. Ocorrências, Ações Negadas e Avisos da Polícia

Os três canais abaixo já vêm configurados com os IDs do seu servidor. Para trocar, use o Painel Web → *Configurações* ou `/configurar canais`:

| Função | Opção em `/configurar canais` | Padrão |
| :--- | :--- | :--- |
| Anúncio das ações negadas (marca o jogador) | `acoes_negadas` | `1562836740429971521` |
| Embed com o botão **[📢 Enviar Aviso]** | `painel_avisos` | `1562836740429971518` |
| Canal onde os avisos são publicados | `avisos_policia` | `1562836740429971523` |

**🚨 Registrar ocorrência em uma ação aprovada**
1. No canal de ações aprovadas, cada aprovação traz o botão **[🚨 Registrar Ocorrência]** (somente o cargo da Polícia consegue usar).
2. O formulário pede o **motivo** (Bandidos não compareceram, Desrespeito / conduta inadequada, Descumprimento das regras, Atraso excessivo ou Outro), a **descrição**, os **envolvidos** (opcional) e um **print** (opcional, PNG/JPG/GIF/WEBP até 8 MB).
3. Se a ação ainda estava aprovada, ela é **cancelada** imediatamente: a mensagem de aprovação muda para *CANCELADA*, o botão é desativado e o horário fica **fechado** (não reabre para outro jogador; a administração pode liberá-lo com `/agendamento liberar` se quiser).
4. O bot responde na própria mensagem da ação com o registro da ocorrência (marcando o jogador e com o print anexado), avisa o jogador por DM e registra no canal de logs.
5. Ações já concluídas ou canceladas também aceitam ocorrência (só registro, sem mudar o status).
6. Tudo aparece no Painel Web → *Relatório Geral* → **🚨 Ocorrências** e no CSV exportado.

**❌ Ações negadas**: ao rejeitar uma solicitação (pelo Discord ou pelo Painel Web), o bot publica no canal de ações negadas uma mensagem marcando o jogador, com o motivo e o nome do policial. Só o jogador é marcado.

**📣 Avisos da Polícia**
1. Ao iniciar, o bot publica (ou atualiza) o embed com o botão **[📢 Enviar Aviso]** no canal do painel de avisos. Para republicar: `/painel avisos` ou o botão *Publicar/Atualizar Painel de Avisos* nas Configurações do Painel Web.
2. O policial clica no botão, preenche **título**, **mensagem**, quem **marcar** (ninguém, cargo da Polícia, @everyone ou @here) e pode **anexar uma imagem**.
3. O aviso é publicado no canal de avisos com o nome e a foto do policial, e fica registrado na auditoria.

**🪪 Nomes nos relatórios**: o Painel Web mostra o nome que cada pessoa usa no servidor da Polícia (apelido, ex.: *Cel Marques*) em vez do nome de usuário do Discord (ex.: *wlad*). Se a Polícia usa **outro servidor** do Discord, coloque o ID dele em `DISCORD_GUILD_POLICIA_ID` (o bot precisa estar nesse servidor e com o **Server Members Intent** ativo). Registros antigos são corrigidos automaticamente na primeira vez que aparecem no relatório.

> **Discord atualizado:** o formulário com envio de imagem usa um recurso novo do Discord. Se algum policial não vir o campo de imagem, peça que atualize o aplicativo do Discord.

---

## 12. Publicar e Fixar o Painel Público

1. Certifique-se de que configurou o canal do painel com:
   ```
   /configurar canais painel_publico:#acoes-agendamento
   ```
2. Em seguida, execute o comando:
   ```
   /painel reconstruir
   ```
3. O bot publicará o painel oficial com o menu suspenso de ações, status dos horários e botões de atualização em tempo real.

---

## 13. Testar o Fluxo Completo de Agendamento

1. Como jogador, acesse o canal `#acoes-agendamento`.
2. No menu suspenso do painel, selecione a ação que você cadastrou.
3. O bot exibirá o embed com as regras, imagem e os horários disponíveis.
4. Escolha um horário disponível no segundo menu suspenso.
5. Clique em **"Confirmar Solicitação"**. O bot responderá de forma efêmera que a solicitação foi enviada para análise e o horário passará para `🟡 EM ANÁLISE`.
6. Como Policial (membro com o cargo de polícia), acesse o canal `#solicitacoes-policia`.
7. Você verá a solicitação com os botões `[Aceitar]`, `[Rejeitar]` e `[Ver Detalhes]`.
8. Clique em **"Aceitar Solicitação"**:
   - A mensagem da polícia é atualizada com o carimbo de aprovação.
   - O canal público `#acoes-aprovadas` recebe o anúncio oficial da ação.
   - O jogador recebe uma confirmação na DM.
   - O painel público atualiza o horário para `🔵 AGENDADO`.
9. Se a polícia clicar em **"Rejeitar Solicitação"**:
   - Um modal é aberto solicitando a justificativa.
   - O horário é imediatamente liberado como `🟢 DISPONÍVEL` no painel público.
   - O canal `#vagas-liberadas` publica o aviso para outros jogadores solicitarem.

---

## 14. Realização de Backups

O bot executa backups automáticos a cada 6 horas (configurável pela variável `BACKUP_INTERVAL_HOURS`).

Para realizar um backup manual a qualquer momento:
```
/backup criar
```
O bot executará o comando SQLite `VACUUM INTO`, gerando uma cópia atômica e compacta no diretório `backups/` e validará a integridade com `PRAGMA integrity_check`.

Para consultar a integridade do banco e os últimos backups:
```
/backup status
```

---

## 15. Procedimento de Restauração de Dados

Caso precise restaurar um backup antigo:
1. No Discord, verifique o nome do arquivo com `/backup status`.
2. Os backups ficam armazenados no diretório `/app/backups/`.
3. Pelo Gerenciador de Arquivos da Square Cloud:
   - Baixe uma cópia do arquivo `acoes.sqlite` atual para sua segurança.
   - Renomeie o backup desejado (ex: `backups/backup_acoes_2026-10-25...sqlite`) para `data/acoes.sqlite`.
   - Reinicie a aplicação no painel da Square Cloud.
4. O bot iniciará, verificará a integridade e recuperará todos os agendamentos anteriores.

---

## 16. Como Atualizar o Bot sem Perder Informações

Ao lançar uma nova versão do bot com melhorias ou correções:

1. **Nunca utilize o botão de "Deletar Aplicação"**, pois isso destruirá o container.
2. Na sua máquina local, compile a nova versão:
   ```bash
   npm run build
   ```
3. Utilize a Square Cloud CLI com o comando `commit`:
   ```bash
   squarecloud commit [ID_DA_APLICACAO] -r
   ```
   Ou, se estiver compactando manualmente em `.zip`, gere o pacote com `npm run pack` — o `squarecloud-upload.zip` contém apenas código e configuração (sem `data/` e sem `backups/`), portanto o arquivo `data/acoes.sqlite` permanecerá intacto dentro do container da Square Cloud.
4. Na inicialização, a função `initDatabaseSchema()` aplicará automaticamente quaisquer novos campos ou tabelas via comandos `CREATE TABLE IF NOT EXISTS` e migrações incrementais, **sem apagar nenhum registro anterior**.

### 16.1. Atualizando para a v1.3.0 (Grade Diária)

Basta enviar a nova versão como descrito acima. Na inicialização o bot cria a tabela `grade_horarios` e as colunas `horarios.grade_id` e `configuracoes.grade_dias_antecedencia` automaticamente, sem perder dados. Depois:

1. Os novos comandos (`/acao grade-adicionar`, `grade-remover`, `grade-listar` e a opção `grade_dias`) são registrados automaticamente quando o bot inicia. Se não aparecerem de imediato, feche e reabra o Discord (Ctrl+R).
2. No Painel Web, aba *Horários & Vagas*, cadastre os horários fixos de cada ação.
3. As vagas antigas geradas em lote se resolvem sozinhas (veja a seção 11.2); não é preciso apagá-las manualmente.

> **Correção de fuso horário incluída:** datas e horas agora são sempre interpretadas no fuso configurado (`America/Belem` por padrão), mesmo que o servidor da Square Cloud esteja em UTC. Antes, a antecedência mínima e o bloqueio de horários vencidos podiam ficar deslocados em 3 horas.

### 16.2. Atualizando para a v1.4.0 (Somente Hoje + Canal Limpo)

Envie a nova versão normalmente. As colunas `agendamento_somente_hoje` (padrão: ativado) e `tempo_mensagens_efemeras_seg` (padrão: 60) são criadas automaticamente. **Atenção:** logo após a atualização, a regra "somente hoje" já passa a valer. Pedidos que já existiam para outros dias **não são afetados**.

### 16.3. Atualizando para a v1.5.0 (Ocorrências, Ações Negadas, Avisos e Nomes)

Envie a nova versão normalmente. As tabelas `ocorrencias` e `avisos_policia` e as colunas dos três novos canais são criadas automaticamente, já com os IDs padrão do seu servidor. Após a reinicialização:
- o embed **[📢 Enviar Aviso]** é publicado sozinho no canal do painel de avisos;
- o botão **"Pequenas"** some do painel público na próxima atualização do painel (use `/painel reconstruir` para atualizar na hora);
- somente as **novas** aprovações recebem o botão de ocorrência (mensagens antigas não são alteradas);
- os nomes nos relatórios passam a mostrar o apelido do servidor da Polícia.

---

## 17. Migrando de uma Versão Anterior que Continha Exemplos

Versões de desenvolvimento anteriores inseriam automaticamente as ações de exemplo *Joalheria*, *Loja de Conveniência 24/7* e *Banco Central* a cada inicialização. A versão final **não faz mais isso**. Se a sua aplicação já estava rodando com esses exemplos:

- **Opção A (manter histórico):** no Painel Web, aba *Ações RP*, clique em **🗑️ Excluir** em cada ação de exemplo (ou use `/acao excluir id:<ID>`). Elas não voltarão após reinícios.
- **Opção B (começar do zero):** pare a aplicação, apague `data/acoes.sqlite` (e os arquivos `-wal`/`-shm`, se existirem) e a pasta `backups/` pelo gerenciador de arquivos da Square Cloud, depois inicie novamente. Um banco limpo será criado automaticamente.
