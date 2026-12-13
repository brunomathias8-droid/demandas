import { useState } from 'react';
import { useFin } from '../lib/finStore';
import { RITMO_URL_PADRAO, fetchRitmo } from '../lib/ritmo';

/** Ajustes › Trazer do RitMo: cartões, contas fixas, lançamentos dos últimos 24 meses e categorias com limite. */
export default function RitmoImport() {
  const { importRitmo } = useFin();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(RITMO_URL_PADRAO);
  const [nome, setNome] = useState('Bruno');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const run = async () => {
    setBusy(true); setErr(''); setMsg('Entrando no RitMo…');
    try {
      const boot = await fetchRitmo(url.trim(), nome.trim(), pin.trim());
      setMsg('Trazendo os dados…');
      const r = await importRitmo(boot);
      setMsg(`Pronto: ${r.cards} cartões, ${r.bills} contas fixas e ${r.txs} lançamentos.${r.skipped ? ` ${r.skipped} movimentos de investimento ou transferência ficaram de fora por enquanto.` : ''} Pode importar de novo quando quiser: o que já veio é atualizado, não duplica.`);
      setPin('');
    } catch (e) {
      setMsg(''); setErr(e.message || 'Não deu certo. Tente de novo.');
    }
    setBusy(false);
  };

  return (
    <section className="section">
      <h2 className="section-title tone-muted">Trazer do RitMo</h2>
      {!open ? (
        <div className="card settings-list">
          <button type="button" className="settings-row as-btn" onClick={() => setOpen(true)}><span>Importar finanças do RitMo</span><span className="muted">cartões, contas, lançamentos</span></button>
        </div>
      ) : (
        <div className="card card-pad">
          <label className="field-label" htmlFor="rm-url">Endereço do RitMo (Apps Script)</label>
          <input id="rm-url" className="input mono small" value={url} onChange={(e) => setUrl(e.target.value)} />
          <div className="cap-grid">
            <div>
              <label className="field-label" htmlFor="rm-nome">Seu nome no RitMo</label>
              <input id="rm-nome" className="input" value={nome} onChange={(e) => setNome(e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="rm-pin">PIN</label>
              <input id="rm-pin" className="input" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
            </div>
          </div>
          <button type="button" className="btn btn-primary" disabled={busy || !url.trim() || !nome.trim() || !pin.trim()} onClick={run}>{busy ? 'Importando…' : 'Importar'}</button>
          {msg && <p className="hint" role="status">{msg}</p>}
          {err && <p className="hint tone-warn" role="alert">{err}</p>}
          <p className="hint">O PIN só é usado para entrar no RitMo agora e não fica guardado. Vêm os lançamentos dos últimos 24 meses. O RitMo continua funcionando igual.</p>
        </div>
      )}
    </section>
  );
}
