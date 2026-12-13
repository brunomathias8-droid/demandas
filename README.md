# Demandas

App pessoal de gestão de demandas: registre o que precisa fazer, falar ou lembrar, organize por assunto e receba alertas.

**Versão 0.4 — Etapa 4 (WhatsApp)**

| Etapa | Conteúdo | Situação |
|---|---|---|
| 1 | Demandas, itens, tela Hoje, Entrada, busca, três estilos visuais | Pronta |
| 2 | Captura por voz e texto livre, com classificação automática | Pronta |
| 3 | Notificações no iPhone e resumo da manhã | Pronta |
| 4 | Atalho do iPhone para enviar mensagens e áudios do WhatsApp | Pronta |

## Financeiro (passo 2 do app único)

- SQL: `supabase/migrations/004_financas.sql` (cartões, contas a pagar e a receber, lançamentos, avisos enviados, endereço do calendário).
- Telas: **Finanças** (Resumo, Contas, Extrato, Cartões) e, no **Hoje**, as contas atrasadas e as que vencem em 7 dias, com "Paguei" num toque e o código do boleto para copiar.
- Regras do RitMo: valores em centavos, regime de caixa (compra no cartão conta no mês em que a fatura vence), compra no dia do fechamento ou depois entra na fatura seguinte, pagar a fatura não é despesa nova. Cálculo em `src/lib/fin.js`, testado em `tests/fin.test.js` (`npm test`).
- Botão do centro: fale, escreva ou mande a foto de uma nota fiscal, cupom, boleto ou PDF. O Claude lê e separa tarefas e movimentos de dinheiro; você confere antes de salvar.
- Avisos: `api/notify.js` manda, uma vez por dia no horário escolhido (padrão 9:00), as contas que vencem em 3 dias, amanhã, hoje e as atrasadas, até serem marcadas como pagas. Contas em débito automático não avisam.
- Calendário do iPhone: Ajustes › Contas no calendário do iPhone › Criar endereço › Assinar no iPhone. `api/ics.js` entrega os vencimentos do mês anterior aos próximos 3 meses.
- SQL: `supabase/migrations/005_financas_importacao.sql` (marca de importação, categorias com limite do mês, tarefas vindas de foto).
- Trazer do RitMo: Ajustes › Trazer do RitMo. Entra com nome e PIN do RitMo (o PIN não fica guardado), traz cartões, contas fixas, lançamentos dos últimos 24 meses e categorias com limite. Importar de novo atualiza, não duplica. Aportes, resgates e transferências ficam de fora por enquanto.
- Orçamento: em Finanças › Resumo, cada categoria mostra o gasto do mês, o limite e a média dos 3 meses anteriores; aviso aos 85% e ao passar.
- Atalho do iPhone: o mesmo atalho do WhatsApp aceita foto (inclusive HEIC) e PDF. Nota ou boleto é lançado direto em Finanças.

## Agenda (passo 3 do app único)

- SQL: `supabase/migrations/006_agenda.sql` (compromissos e calendários de fora).
- **Agenda** no menu: compromissos do app, eventos do calendário do iPhone, tarefas com prazo e contas a pagar, dia a dia, de 2 em 2 semanas. No **Hoje**, a agenda do dia aparece no topo.
- Compromissos: dia todo ou com hora, vários dias, repetição (dia, semana, mês, ano) com "só este dia", local, assunto e aviso antes (push, `api/notify.js`).
- Botão do centro: "dentista quinta às 15h" vira compromisso; convite ou print com data e hora também. O Atalho do iPhone faz o mesmo.
- Ler o iPhone: Ajustes › Calendários do iPhone dentro do app. Cola o link de "Calendário Público" do iCloud (ou o ICS do Google/Outlook). `api/calendars.js` lê, abre as repetições e converte para o seu fuso.
- Mandar para o iPhone: o endereço de Ajustes › Agenda e contas no calendário do iPhone agora leva compromissos, tarefas com prazo e vencimentos.
- Menu: Hoje · Agenda · + · Tarefas · Finanças. A Entrada fica em Tarefas (com o número no ícone) e no Hoje.

## Viagens, compras e hábitos (passo 4 do app único)

Rode `supabase/migrations/007_viagens_casa.sql` no SQL Editor do Supabase, depois do 004, 005 e 006.

- **Viagens** (o essencial do Rumo, para uma pessoa): roteiro por dia, reservas (código, prazo para pagar, cancelamento grátis até), mala com lista pronta e gastos na moeda local com cotação em reais. O custo da viagem e o que falta pagar ficam no topo, comparados com o orçamento. Cada gasto pode ir para o extrato do financeiro (categoria Viagens).
- A viagem, o roteiro, as reservas e os prazos aparecem na Agenda e no calendário assinado do iPhone.
- **Compras**: listas Mercado e Para a casa; vários itens de uma vez separados por vírgula.
- **Hábitos**: dias da semana de cada um, marcar hoje ou ontem, sequência de dias e taxa dos últimos 30 dias. Os de hoje aparecem no Hoje.
- Fora por enquanto: divisão de gastos entre famílias, votações e mapa do Rumo.

## Como funciona

- **Sem configuração**, o app roda em modo local: os dados ficam só no navegador do aparelho.
- **Com o Supabase configurado**, os dados ficam na nuvem, com login, e sincronizam entre iPhone e computador.

## Instalação (uma vez, cerca de 20 minutos)

### 1. GitHub
1. Crie um repositório **privado** chamado `demandas`.
2. Envie estes arquivos para ele (ou peça ao Claude para enviar).

### 2. Supabase (banco de dados e login)
1. Em supabase.com, crie um projeto. Região sugerida: São Paulo.
2. Abra **SQL Editor**, cole o conteúdo de `supabase/migrations/001_nucleo.sql` e clique em **Run**.
3. Em **Authentication › Sign In / Providers › Email**, desative **Confirm email** (opcional, simplifica o primeiro acesso).
4. Em **Project Settings › API**, copie:
   - **Project URL**
   - **anon public key**

### 3. Vercel (hospedagem)
1. Em vercel.com, clique em **Add New › Project** e importe o repositório `demandas`.
2. Em **Environment Variables**, adicione:

   | Nome | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL do Supabase |
   | `VITE_SUPABASE_ANON_KEY` | anon public key do Supabase |

3. Clique em **Deploy**. Ao final, a Vercel mostra o endereço do app.

### 4. iPhone
1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar › Adicionar à Tela de Início**.
3. Abra pelo ícone e crie sua conta (e-mail e senha).

As quatro demandas iniciais (Nexo, Café Verde, RM, Saúde) são criadas no primeiro acesso. Você pode renomear, excluir ou criar outras a qualquer momento.

## Segurança

- Cada usuário só acessa os próprios dados (regras de segurança no banco).
- A chave `anon` do Supabase pode ficar no app; ela só funciona dentro dessas regras.
- Chaves de IA (etapa 2) ficam no servidor, nunca no app nem no repositório.
- Ajustes › Exportar cópia de segurança gera um arquivo com todos os seus dados.

## Para desenvolvedores

```bash
npm install
npm run dev        # abre em http://localhost:5173
npm run build      # gera a versão de produção em dist/
```

Estrutura:

```
src/
  lib/store.jsx        dados (local ou Supabase), operações otimistas, desfazer
  lib/dates.js         prazos, agrupamento da tela Hoje, rótulos em pt-BR
  screens/             Hoje, Demandas, Detalhe, Entrada, Buscar, Ajustes, Login
  components/          linha de item, folhas de edição, ícones
  styles.css           três temas por variáveis CSS (escuro é o padrão)
supabase/migrations/   SQL do banco
```

Modelo de dados:

- `demands`: nome, cor, descrição e palavras-chave (usadas pela IA na etapa 2).
- `tasks`: título, demanda, tipo (fazer, falar, lembrar), situação (entrada, aberta, concluída), prazo, lembrete, origem (texto, voz, WhatsApp) e texto original.

## Captura inteligente (etapa 2)

- Botão do centro abre a captura: fale (até 3 minutos) ou escreva livremente.
- O servidor (`api/capture.js`, função da Vercel) confere o login, transcreve o áudio (OpenAI) e separa os itens com o Claude, sugerindo demanda, tipo, prazo e aviso.
- Você confere e ajusta cada item antes de salvar, ou guarda tudo na Entrada para revisar depois.
- Aviso padrão: no horário do prazo, ou às 9:00 do dia do prazo.
- Variáveis na Vercel (só servidor): `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`. Opcional: `ANTHROPIC_MODEL` (padrão `claude-sonnet-5-5`).
- Dica: preencha a descrição e as palavras-chave de cada demanda para melhorar a classificação.

## Notificações (etapa 3)

- SQL: `supabase/migrations/002_notificacoes.sql` (assinaturas, perfil, segredo do agendador e agendamento a cada minuto via pg_cron + pg_net).
- Variável na Vercel (só servidor): `SUPABASE_SERVICE_ROLE_KEY` (chave secreta do Supabase).
- `api/notify.js`: chamado pelo agendador; envia lembretes vencidos e o resumo da manhã no fuso do usuário. Autorizado pelo segredo gerado no banco (`app_secrets.cron_secret`).
- `api/push.js`: entrega a chave pública e envia notificação de teste. As chaves VAPID são geradas no primeiro uso e guardadas em `app_secrets`.
- No iPhone, notificações exigem o app instalado na tela de início (iOS 16.4+). Ativação em Ajustes › Notificações.

## WhatsApp (etapa 4)

- SQL: `supabase/migrations/003_whatsapp.sql` (código pessoal do atalho, guardado como hash).
- `api/inbox.js`: recebe formulário (arquivo de áudio ou texto) ou JSON `{ text }`, autenticado pelo código pessoal (`Authorization: Bearer <código>`). Transcreve, classifica e cria os itens na Entrada; responde em texto para o atalho mostrar.
- Em Ajustes › WhatsApp: gerar o código e ver o passo a passo do Atalho do iPhone.
