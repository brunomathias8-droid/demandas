import { useState } from 'react';
import { useAgenda } from '../lib/agendaStore';

const COLORS = ['#5B9CFF', '#3DDC97', '#FF5C93', '#FFB020', '#B38CFF', '#2FD4E6'];

/** Ajustes › Calendários do iPhone: endereços .ics que o app lê (iCloud público, Google, Outlook). */
export default function ExternalCalendars() {
  const { calendars, addCalendar, removeCalendar } = useAgenda();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(!calendars.length);
  const valid = name.trim() && /^(webcals?|https?):\/\/.+/i.test(url.trim());
  const add = async () => {
    setBusy(true);
    const ok = await addCalendar({ name: name.trim(), url: url.trim(), color: COLORS[calendars.length % COLORS.length] });
    if (ok) { setName(''); setUrl(''); }
    setBusy(false);
  };
  return (
    <section className="section">
      <h2 className="section-title tone-muted">Calendários do iPhone dentro do app</h2>
      <div className="card settings-list">
        {calendars.map((c) => (
          <div key={c.id} className="settings-row">
            <span><span className="dot" style={{ background: c.color }} /> {c.name}{c.last_error ? <span className="tone-warn small"> · {c.last_error}</span> : null}</span>
            <button type="button" className="link-btn" onClick={() => { if (confirm(`Tirar "${c.name}" da agenda do app?`)) removeCalendar(c); }}>Tirar</button>
          </div>
        ))}
        <div className="card-pad">
          <input className="input" placeholder="Nome (ex.: Pessoal, Trabalho)" aria-label="Nome do calendário" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input mono small" placeholder="webcal://p…icloud.com/published/…" aria-label="Endereço do calendário" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="button" className="btn btn-soft" disabled={!valid || busy} onClick={add}>Adicionar calendário</button>
        </div>
      </div>
      <button type="button" className="link-btn" onClick={() => setHelp(!help)}>{help ? 'Esconder passo a passo' : 'Como pegar o endereço no iPhone'}</button>
      {help && (
        <ol className="wa-steps">
          <li>Abra o app <strong>Calendário</strong> e toque em <strong>Calendários</strong>, embaixo.</li>
          <li>Toque no <strong>ⓘ</strong> ao lado do calendário (ex.: Pessoal ou Casa).</li>
          <li>Ligue <strong>Calendário Público</strong> e toque em <strong>Compartilhar Link…</strong> › <strong>Copiar</strong>.</li>
          <li>Cole aqui, dê um nome e toque em <strong>Adicionar calendário</strong>.</li>
          <li>Agenda do trabalho no Outlook ou no Google: use o link <strong>ICS</strong> de publicação do calendário (Outlook: Configurações › Calendário › Calendários compartilhados › Publicar; Google: Configurações › Endereço secreto no formato iCal).</li>
        </ol>
      )}
      <p className="hint">O link é secreto, mas quem tiver o endereço consegue ver os compromissos. O app só lê; para mudar um compromisso desses, use o Calendário.</p>
    </section>
  );
}
