// An empty screen explains itself (0.10.7): a title, a sentence, the actions, a note.

import { Icon } from './Icon.jsx';

/**
 * @param {{ icon: string, title: string, text: string, actions?: import('preact').ComponentChildren, note?: string }} props
 */
export function EmptyState({ icon, title, text, actions, note }) {
  return (
    <div class="sy-empty">
      <Icon name={icon} large class="sy-empty__icon" />
      <h2 class="section-title">{title}</h2>
      <p class="body">{text}</p>
      {actions && <div class="sy-empty__actions">{actions}</div>}
      {note && <p class="meta sy-empty__note">{note}</p>}
    </div>
  );
}
