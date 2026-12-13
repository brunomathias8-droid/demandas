import { useFin } from '../lib/finStore';
import { useStore } from '../lib/store';
import { dayLabel, dueWords, isoDate, methodName, money } from '../lib/fin';
import { IconCheck } from './Icons';

/** Uma linha da agenda financeira: conta, lançamento agendado ou fatura. "Paguei" num toque, com desfazer. */
export default function BillRow({ item, onOpen, today = isoDate() }) {
  const { markPaid, undoPaid } = useFin();
  const { showToast } = useStore();
  const paid = item.status === 'pago';
  const code = item.bill?.barcode || item.bill?.pix_code || item.tx?.notes?.match(/\d{40,}/)?.[0];

  const pay = async () => {
    if (navigator.vibrate) navigator.vibrate(12);
    const undo = await markPaid(item);
    showToast(item.income ? 'Marcado como recebido' : 'Marcado como pago', { label: 'Desfazer', fn: () => undo?.() });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(code.replace(/\s+/g, '')); showToast('Código copiado'); }
    catch { showToast('Não consegui copiar'); }
  };

  const sub = [
    paid ? (item.income ? 'recebido' : 'pago') : dueWords(item.due, today),
    dayLabel(item.due),
    item.type === 'invoice' ? item.invoice.status : item.auto ? 'automático' : methodName(item.method)
  ].filter(Boolean).join(' · ');

  return (
    <div className={`bill-row${paid ? ' is-done' : ''}${item.status === 'vencido' ? ' is-late' : ''}`}>
      <button type="button" className="bill-main" onClick={() => onOpen?.(item)}>
        <span className="bill-icon" aria-hidden="true">{item.icon}</span>
        <span className="bill-body">
          <span className="bill-name">{item.name}</span>
          <span className={`bill-sub${item.status === 'vencido' ? ' tone-warn' : ''}`}>{sub}</span>
        </span>
        <span className={`bill-amount${item.income ? ' tone-accent' : ''}`}>{money(item.left ?? item.amount)}</span>
      </button>
      {!paid && (
        <div className="bill-actions">
          {code && <button type="button" className="pill pill-sm" onClick={copy}>Copiar código</button>}
          <button type="button" className="pill pill-sm is-on" onClick={pay}><IconCheck size={11} /> {item.income ? 'Recebi' : 'Paguei'}</button>
        </div>
      )}
      {paid && item.type !== 'invoice' && (
        <div className="bill-actions">
          <button type="button" className="link-btn" onClick={() => undoPaid(item)}>Desfazer</button>
        </div>
      )}
    </div>
  );
}
