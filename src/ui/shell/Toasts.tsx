import { useToasts } from '../../store/toast';
import { Icon } from '../pixel/Icon';

export function Toasts() {
  const list = useToasts((s) => s.list);
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="toast">
          <Icon name={t.icon} size={20} />
          {t.text}
        </div>
      ))}
    </div>
  );
}
