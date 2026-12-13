import { useEffect, useState } from 'react';
import { loadProfile, saveProfile } from '../lib/push';
import { useStore } from '../lib/store';

const newToken = () => {
  const a = new Uint8Array(24); crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
};

/** Vencimentos no calendário do iPhone (assinatura) e horário do aviso de contas. */
export default function CalendarSettings() {
  const { showToast } = useStore();
  const [prof, setProf] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadProfile().then(setProf).catch(() => setProf({})); }, []);

  const token = prof?.calendar_token;
  const url = token ? `webcal://${location.host}/api/ics?t=${token}` : '';
  const create = async () => {
    setBusy(true);
    try { setProf(await saveProfile({ calendar_token: newToken() })); }
    catch { showToast('Rode o SQL do financeiro (004) no Supabase primeiro.'); }
    setBusy(false);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(url.replace('webcal://', 'https://')); showToast('Endereço copiado'); } catch { showToast('Não consegui copiar'); } };
  const setTime = async (v) => { setProf((p) => ({ ...p, bills_alert_time: v })); try { await saveProfile({ bills_alert_time: v }); } catch { /* */ } };

  return (
    <section className="section">
      <h2 className="section-title tone-muted">Agenda e contas no calendário do iPhone</h2>
      <div className="card settings-list">
        {token ? (
          <>
            <a className="settings-row as-btn" href={url}><span>Assinar no iPhone</span><span className="muted">abre o Calendário</span></a>
            <button type="button" className="settings-row as-btn" onClick={copy}><span>Copiar endereço</span><span className="muted">para o computador</span></button>
            <button type="button" className="settings-row as-btn" disabled={busy} onClick={() => { if (confirm('Trocar o endereço? O antigo para de funcionar.')) create(); }}><span className="tone-warn">Trocar endereço</span></button>
          </>
        ) : (
          <button type="button" className="settings-row as-btn" disabled={busy || !prof} onClick={create}><span>Criar endereço do calendário</span><span className="muted">uma vez</span></button>
        )}
        <div className="settings-row">
          <label htmlFor="bills-time">Aviso de contas</label>
          <input id="bills-time" className="input input-time" type="time" value={prof?.bills_alert_time || '09:00'} onChange={(e) => setTime(e.target.value || '09:00')} />
        </div>
      </div>
      <p className="hint">Compromissos criados no app, tarefas com prazo e vencimentos aparecem num calendário "Agenda e contas", que o iPhone atualiza sozinho. O aviso das contas chega 3 dias antes, 1 dia antes e no dia, até você marcar como pago.</p>
    </section>
  );
}
