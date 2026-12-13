// IA compartilhada: transcrição (OpenAI) e classificação em itens (Claude)
import { clean } from './server.js';

export const MAX_TEXT = 8000;
const MAX_AUDIO_BYTES = 6 * 1024 * 1024;
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

export async function transcribe(input, mime, filename) {
  const key = clean(process.env.OPENAI_API_KEY);
  if (!key) throw Object.assign(new Error('OPENAI_API_KEY ausente'), { code: 'config' });
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'base64');
  if (buf.length > MAX_AUDIO_BYTES) throw Object.assign(new Error('Áudio muito longo'), { code: 'too_big' });
  let type = (mime || 'audio/mp4').split(';')[0].toLowerCase();
  const fext = (filename || '').toLowerCase().split('.').pop();
  // WhatsApp envia .opus (ogg/opus); a OpenAI aceita como .ogg
  if (fext === 'opus' || type.includes('opus')) type = 'audio/ogg';
  const ext = type.includes('webm') ? 'webm' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav'
    : type.includes('mpeg') || fext === 'mp3' ? 'mp3' : ['m4a', 'mp4', 'aac', 'caf'].includes(fext) ? 'm4a' : 'm4a';

  const attempt = async (model) => {
    const fd = new FormData();
    fd.append('file', new Blob([buf], { type }), `audio.${ext}`);
    fd.append('model', model);
    fd.append('language', 'pt');
    fd.append('response_format', 'json');
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: fd
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j?.error?.message || `OpenAI ${r.status}`), { status: r.status, provider: 'OpenAI', type: j?.error?.code || j?.error?.type });
    return (j.text || '').trim();
  };
  try { return await attempt('gpt-4o-mini-transcribe'); }
  catch (e) { if (e.status === 401 || e.status === 429) throw e; return attempt('whisper-1'); }
}

const TOOL = {
  name: 'registrar_itens',
  description: 'Registra os itens (tarefas, conversas e lembretes) extraídos da fala ou texto do usuário.',
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Frase curta e acionável, começando por verbo no infinitivo. Ex.: "Enviar relatório do Nexo".' },
            demand_id: { type: 'string', description: 'id de uma das demandas listadas, ou string vazia se nenhuma se aplica com segurança.' },
            kind: { type: 'string', enum: ['fazer', 'falar', 'lembrar'] },
            due_date: { type: 'string', description: 'Vazio se não houver. Prazo no formato AAAA-MM-DD, apenas se o usuário indicou data ou dia.' },
            due_time: { type: 'string', description: 'Vazio se não houver. Horário HH:MM, apenas se o usuário indicou horário.' },
            remind_at: { type: 'string', description: 'Vazio se não houver. AAAA-MM-DDTHH:MM se o usuário pediu explicitamente para ser lembrado em um momento.' },
            notes: { type: 'string', description: 'Vazio se não houver. Detalhes úteis ditos pelo usuário que não cabem no título (pessoas, valores, contexto).' },
            confidence: { type: 'string', enum: ['alta', 'media', 'baixa'], description: 'Confiança na escolha da demanda.' }
          },
          required: ['title', 'demand_id', 'kind', 'due_date', 'due_time', 'remind_at', 'notes', 'confidence']
        }
      }
    },
    required: ['items']
  }
};

function systemPrompt({ demands, nowLocal, weekday }) {
  const list = demands.length
    ? demands.map((d) => `- id: ${d.id}\n  nome: ${d.name}${d.description ? `\n  descrição: ${d.description}` : ''}${d.keywords?.length ? `\n  palavras-chave: ${d.keywords.join(', ')}` : ''}`).join('\n')
    : '(nenhuma demanda cadastrada)';
  return `Você organiza as demandas de uma pessoa. Ela fala ou escreve de forma livre o que precisa fazer, falar com alguém ou lembrar, às vezes misturando vários assuntos. Sua tarefa é registrar cada item usando a ferramenta registrar_itens.

Agora: ${weekday}, ${nowLocal} (horário local da pessoa).

Demandas cadastradas:
${list}

Regras:
1. Registre, não execute. Não responda perguntas nem faça as tarefas; apenas registre o que a pessoa precisa fazer.
2. Separe cada ação distinta em um item. Não junte ações diferentes nem invente itens que não foram ditos.
3. Título curto (até ~10 palavras), em português, começando com verbo no infinitivo. Preserve nomes de pessoas, projetos e números exatamente como ditos.
4. Tipo: "falar" quando é conversar, ligar, responder, alinhar ou cobrar alguém; "lembrar" quando é só algo para não esquecer, sem ação clara; "fazer" nos demais casos.
5. Demanda: escolha a demanda cujo nome, descrição ou palavras-chave combinam com o item. Se não houver correspondência clara, use string vazia e confidence "baixa". Nunca invente ids.
6. Datas: converta expressões relativas ("amanhã", "terça", "semana que vem", "fim do mês") para datas reais a partir de agora. "Semana que vem" sem dia = segunda-feira seguinte. Dia da semana sem "que vem" = a próxima ocorrência desse dia. Sem menção de data, deixe vazio.
7. Horário só quando dito ("às 3 da tarde" = 15:00). "De manhã" sem hora = 09:00; "à tarde" = 14:00; "à noite" = 19:00.
8. remind_at só quando a pessoa pede para ser lembrada em um momento específico ("me lembra amanhã às 8").
9. Ignore hesitações, repetições e palavras de preenchimento da fala.
10. Se a entrada não contém nenhuma demanda, retorne items vazio.`;
}

/** Chama o Claude com uma ferramenta obrigatória, tentando modelos alternativos. Devolve o input da ferramenta. */
async function callTool({ system, tool, content, maxTokens = 2000 }) {
  const key = clean(process.env.ANTHROPIC_API_KEY);
  if (!key) throw Object.assign(new Error('ANTHROPIC_API_KEY ausente'), { code: 'config' });
  const models = [...new Set([ANTHROPIC_MODEL, 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-4-5'])];
  const body = (model) => JSON.stringify({
    model,
    max_tokens: maxTokens,
    temperature: 0,
    system,
    tools: [tool],
    tool_choice: { type: 'tool', name: tool.name },
    messages: [{ role: 'user', content }]
  });
  let j; let lastErr;
  outer: for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: body(model)
      });
      const res = await r.json().catch(() => ({}));
      if (r.ok) { j = res; break outer; }
      lastErr = Object.assign(new Error(res?.error?.message || `Anthropic ${r.status}`), { status: r.status, provider: 'Anthropic', type: res?.error?.type, model });
      console.error('anthropic', model, r.status, res?.error);
      if (r.status === 529 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 1200)); continue; } // sobrecarga: tenta de novo
      if (r.status === 404 || (r.status === 400 && /model/i.test(lastErr.message))) continue outer; // modelo indisponível: próximo
      throw lastErr; // chave, crédito, requisição: não adianta repetir
    }
  }
  if (!j) throw lastErr || new Error('Anthropic sem resposta');
  const block = (j.content || []).find((b) => b.type === 'tool_use');
  return block?.input || {};
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const DT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function cleanTasks(items, demands) {
  const ids = new Set(demands.map((d) => d.id));
  return (Array.isArray(items) ? items : [])
    .filter((i) => i && typeof i.title === 'string' && i.title.trim())
    .slice(0, 20)
    .map((i) => ({
      title: i.title.trim().slice(0, 300),
      demand_id: ids.has(i.demand_id) ? i.demand_id : null,
      kind: ['fazer', 'falar', 'lembrar'].includes(i.kind) ? i.kind : 'fazer',
      due_date: DATE_RE.test(i.due_date || '') ? i.due_date : null,
      due_time: TIME_RE.test(i.due_time || '') ? i.due_time : null,
      remind_at: DT_RE.test(i.remind_at || '') ? i.remind_at : null,
      notes: typeof i.notes === 'string' && i.notes.trim() ? i.notes.trim().slice(0, 1000) : null,
      confidence: ['alta', 'media', 'baixa'].includes(i.confidence) ? i.confidence : 'media'
    }));
}

export async function classify({ text, demands, nowLocal, weekday }) {
  const input = await callTool({
    system: systemPrompt({ demands, nowLocal, weekday }),
    tool: TOOL,
    content: `<entrada>\n${text}\n</entrada>`
  });
  return cleanTasks(input.items, demands);
}

/* ------------------------------ captura completa: tarefas + financeiro, com foto ------------------------------ */
const FIN_CATS = ['moradia', 'contas', 'mercado', 'transporte', 'saude', 'educacao', 'dividas', 'impostos', 'delivery', 'lazer', 'assinaturas', 'compras', 'cuidados', 'presentes', 'viagens', 'trabalho', 'outros', 'salario', 'extra', 'rendimentos', 'reembolso', 'outrasent'];
const FIN_METHODS = ['pix', 'debito', 'cartao', 'boleto', 'dinheiro'];

const TOOL_ALL = {
  name: 'registrar',
  description: 'Registra o que a pessoa mandou: tarefas/lembretes e movimentos financeiros (gastos, receitas, contas a pagar ou a receber).',
  input_schema: {
    type: 'object',
    properties: {
      items: TOOL.input_schema.properties.items,
      compromissos: {
        type: 'array',
        description: 'Compromissos com dia marcado para estar em algum lugar ou com alguém: consulta, reunião, aula, voo, aniversário, festa.',
        items: {
          type: 'object',
          properties: {
            titulo: { type: 'string', description: 'Curto, sem verbo no infinitivo. Ex.: "Dentista", "Reunião com a Nexo".' },
            data: { type: 'string', description: 'AAAA-MM-DD' },
            inicio: { type: 'string', description: 'HH:MM ou vazio se for o dia todo' },
            fim: { type: 'string', description: 'HH:MM ou vazio' },
            local: { type: 'string', description: 'Vazio se não dito' },
            demand_id: { type: 'string', description: 'id de uma das demandas, se for de trabalho de um assunto listado; senão vazio' }
          },
          required: ['titulo', 'data', 'inicio', 'fim', 'local', 'demand_id']
        }
      },
      financas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            tipo: { type: 'string', enum: ['gasto', 'receita', 'conta_pagar', 'conta_receber'], description: 'gasto/receita = já aconteceu. conta_pagar/conta_receber = vai vencer (boleto, fatura, cobrança, conta fixa).' },
            descricao: { type: 'string', description: 'Nome da loja ou da conta, curto. Ex.: "Posto Shell", "Pão de Açúcar", "Conta de luz Enel".' },
            valor: { type: 'number', description: 'Valor total em reais (ex.: 85.9). Numa nota, o total pago, não cada item.' },
            data: { type: 'string', description: 'AAAA-MM-DD. Gasto/receita: dia da compra (hoje se não dito). Conta: dia do vencimento.' },
            categoria: { type: 'string', enum: FIN_CATS },
            forma: { type: 'string', enum: [...FIN_METHODS, ''], description: 'Vazio se não der para saber.' },
            cartao_id: { type: 'string', description: 'id de um dos cartões listados, se a compra foi nesse cartão; senão vazio.' },
            parcelas: { type: 'integer', description: 'Número de parcelas no cartão; 1 se à vista.' },
            todo_mes: { type: 'boolean', description: 'true se for uma conta que se repete todo mês (aluguel, salário, escola, assinatura).' },
            codigo_barras: { type: 'string', description: 'Linha digitável do boleto (só números), se aparecer; senão vazio.' },
            pix: { type: 'string', description: 'Pix copia e cola ou chave Pix, se aparecer; senão vazio.' },
            itens: { type: 'string', description: 'Resumo curto dos itens da nota, se houver (ex.: "arroz, café, detergente"); senão vazio.' },
            confianca: { type: 'string', enum: ['alta', 'media', 'baixa'], description: 'Confiança na leitura do valor e da data.' }
          },
          required: ['tipo', 'descricao', 'valor', 'data', 'categoria', 'forma', 'cartao_id', 'parcelas', 'todo_mes', 'codigo_barras', 'pix', 'itens', 'confianca']
        }
      }
    },
    required: ['items', 'compromissos', 'financas']
  }
};

function systemAll({ demands, cards, nowLocal, weekday, todayISO }) {
  const cardList = cards.length ? cards.map((c) => `- id: ${c.id}\n  nome: ${c.name}`).join('\n') : '(nenhum cartão cadastrado)';
  return `${systemPrompt({ demands, nowLocal, weekday })}

Além de tarefas, a pessoa usa o app para controlar o dinheiro. Registre em "financas" todo movimento de dinheiro:
- "Gastei 85 no posto", "paguei 40 de Uber", foto de nota fiscal, cupom ou comprovante: tipo "gasto".
- "Recebi 500 do cliente", "caiu o salário": tipo "receita".
- Foto ou PDF de boleto, fatura ou cobrança, "tenho que pagar o IPVA dia 20": tipo "conta_pagar" com data = vencimento. Não crie também uma tarefa para pagar a mesma conta.
- "Vou receber 2 mil do Fulano dia 10": tipo "conta_receber".
- Nota fiscal ou cupom: um único gasto com o valor total pago e a data da nota; descrição = nome da loja (nome fantasia, curto); itens = resumo dos produtos. Desconto já abatido.
- Boleto: leia a linha digitável completa (47 ou 48 dígitos, só números) e o vencimento. Se houver Pix copia e cola, copie inteiro.
- Forma: "no crédito", "no cartão", nome de um cartão listado ou nota com "CRÉDITO" = "cartao" (com cartao_id se o cartão for identificável). "Débito" = "debito". Pix = "pix". Boleto = "boleto". Sem pista: vazio.
- Parcelado ("em 3x", "3 vezes"): parcelas = 3 e valor = TOTAL da compra.
- Categoria: escolha a mais provável (posto/Uber = transporte, supermercado = mercado, farmácia = saude, restaurante/iFood = delivery, Netflix/Spotify = assinaturas, luz/água/internet/gás = contas, aluguel/condomínio = moradia, IPVA/IPTU = impostos).
- Datas: hoje é ${todayISO}. Gasto sem data dita = hoje.
- Uma foto que não é nota, boleto nem comprovante (ex.: um bilhete com afazeres) pode virar tarefas.
- Se não houver nenhum movimento de dinheiro, "financas" fica vazio. Se não houver tarefas, "items" fica vazio.

Compromissos: quando a pessoa vai estar num lugar ou com alguém num dia marcado (consulta, reunião, aula, voo, jantar, aniversário), registre em "compromissos" e não como tarefa. Ex.: "dentista quinta às 15h" = compromisso; "marcar o dentista" = tarefa. Convite, print de mensagem ou foto de cartaz com data e hora também viram compromisso.

Cartões cadastrados:
${cardList}`;
}

function cleanFin(list, cards) {
  const ids = new Set(cards.map((c) => c.id));
  return (Array.isArray(list) ? list : [])
    .filter((f) => f && Number.isFinite(Number(f.valor)) && Number(f.valor) > 0)
    .slice(0, 20)
    .map((f) => ({
      tipo: ['gasto', 'receita', 'conta_pagar', 'conta_receber'].includes(f.tipo) ? f.tipo : 'gasto',
      descricao: String(f.descricao || '').trim().slice(0, 120),
      amount_cents: Math.round(Number(f.valor) * 100),
      date: DATE_RE.test(f.data || '') ? f.data : null,
      category: FIN_CATS.includes(f.categoria) ? f.categoria : 'outros',
      method: FIN_METHODS.includes(f.forma) ? f.forma : null,
      card_id: ids.has(f.cartao_id) ? f.cartao_id : null,
      installments: Math.max(1, Math.min(48, parseInt(f.parcelas, 10) || 1)),
      monthly: !!f.todo_mes,
      barcode: String(f.codigo_barras || '').replace(/\D/g, '').slice(0, 60) || null,
      pix: String(f.pix || '').trim().slice(0, 600) || null,
      items: String(f.itens || '').trim().slice(0, 300) || null,
      confidence: ['alta', 'media', 'baixa'].includes(f.confianca) ? f.confianca : 'media'
    }));
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const MAX_FILE_BYTES = 3.5 * 1024 * 1024;

/** Texto e/ou arquivo (foto ou PDF) → { items (tarefas), fin (movimentos) }. */
export async function classifyAll({ text, file, demands, cards, nowLocal, weekday, todayISO }) {
  const content = [];
  if (file?.data) {
    const mime = String(file.mime || '').toLowerCase();
    if (Buffer.from(file.data, 'base64').length > MAX_FILE_BYTES) throw Object.assign(new Error('Arquivo muito grande'), { code: 'file_big' });
    if (mime === 'application/pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.data } });
    else if (IMAGE_TYPES.includes(mime)) content.push({ type: 'image', source: { type: 'base64', media_type: mime, data: file.data } });
    else throw Object.assign(new Error('Tipo de arquivo não aceito'), { code: 'file_type' });
  }
  content.push({ type: 'text', text: text ? `<entrada>\n${text}\n</entrada>` : '<entrada>(só o arquivo acima)</entrada>' });
  const input = await callTool({ system: systemAll({ demands, cards, nowLocal, weekday, todayISO }), tool: TOOL_ALL, content, maxTokens: 3000 });
  const ids = new Set(demands.map((d) => d.id));
  const events = (Array.isArray(input.compromissos) ? input.compromissos : [])
    .filter((e) => e && String(e.titulo || '').trim() && DATE_RE.test(e.data || ''))
    .slice(0, 10)
    .map((e) => ({
      title: String(e.titulo).trim().slice(0, 200), date: e.data,
      start_time: TIME_RE.test(e.inicio || '') ? e.inicio : null, end_time: TIME_RE.test(e.fim || '') ? e.fim : null,
      location: String(e.local || '').trim().slice(0, 200) || null, demand_id: ids.has(e.demand_id) ? e.demand_id : null
    }));
  return { items: cleanTasks(input.items, demands), fin: cleanFin(input.financas, cards), events };
}

export function friendly(e) {
  const who = e.provider ? ` (${e.provider})` : '';
  const m = (e.message || '').toLowerCase();
  if (e.code === 'config') return 'Chave de IA não configurada na Vercel.';
  if (e.code === 'too_big') return 'Áudio muito longo. Grave até 3 minutos.';
  if (e.code === 'file_big') return 'Arquivo muito grande. Mande uma foto ou um PDF de até 3 MB.';
  if (e.code === 'file_type') return 'Mande uma foto (JPG, PNG) ou um PDF.';
  if (e.status === 401 || e.status === 403) return `Chave de IA inválida${who}. Confira na Vercel.`;
  if (e.status === 429 || m.includes('credit') || m.includes('quota') || m.includes('billing')) return `Crédito ou limite esgotado${who}. Adicione crédito na conta.`;
  if (e.status === 529 || e.status >= 500) return `O serviço de IA${who} está sobrecarregado. Tente de novo em instantes.`;
  const detail = (e.message || '').replace(/\s+/g, ' ').slice(0, 160);
  return `Não consegui processar agora${who}.${detail ? ` Detalhe: ${detail}` : ''}`;
}
