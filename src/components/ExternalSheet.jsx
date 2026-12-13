import Sheet from './Sheet';

/** Evento do calendário do iPhone: só leitura (muda no próprio Calendário). */
export default function ExternalSheet({ item, onClose }) {
  const when = item.start ? `${item.start}${item.end ? ` às ${item.end}` : ''}` : 'Dia todo';
  const days = item.end_date && item.end_date !== item.date ? `${item.date.split('-').reverse().join('/')} a ${item.end_date.split('-').reverse().join('/')}` : item.date.split('-').reverse().join('/');
  return (
    <Sheet title={item.title} onClose={onClose}>
      <div className="settings-list card">
        <div className="settings-row"><span>Quando</span><strong>{days} · {when}</strong></div>
        {item.location && <div className="settings-row"><span>Local</span><strong className="ellipsis">{item.location}</strong></div>}
        <div className="settings-row"><span>Calendário</span><strong>{item.calendar}</strong></div>
      </div>
      <p className="hint">Este compromisso vem do calendário do iPhone. Para mudar, abra o app Calendário.</p>
    </Sheet>
  );
}
