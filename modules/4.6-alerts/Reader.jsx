// An alert's part of the reader (4.6.1), and an incident's (5.5.1), above its text: an
// agency's alert shows its severity, the area, when it started and when it expires (or
// expired); a status page's incident shows whether it's open or resolved, and what it
// affects. The text below is the alert's own, or the incident's updates, newest first.

import { t } from '../../core/catalog.js';
import { exact } from '../../core/time.js';

/** @param {{ item: any }} props */
export default function AlertPart({ item }) {
  const now = Date.now();
  const ended = !!item.endTime && item.endTime <= now;
  if (item.feedType === 'Status') {
    return (
      <div class="alert" data-ended={ended ? 'true' : undefined}>
        <span class={`alert__state label${ended ? ' is-resolved' : ' is-open'}`}>{ended ? t('alerts.incident.resolved', { when: exact(item.endTime) }) : t('alerts.incident.open')}</span>
        {item.area && <span class="meta">{t('alerts.incident.affects', { area: item.area })}</span>}
      </div>
    );
  }
  const severity = item.severity ? String(item.severity) : null;
  return (
    <div class="alert" data-severity={severity ? severity.toLowerCase() : undefined} data-ended={ended ? 'true' : undefined}>
      {severity && <span class="alert__severity label">{t(`alerts.severity.${severity}`)}</span>}
      {item.area && <p class="body alert__area">{item.area}</p>}
      <p class="meta alert__times">
        {item.startTime ? <span>{t('alerts.started', { when: exact(item.startTime) })}</span> : null}
        {item.endTime ? <span>{ended ? t('alerts.expired', { when: exact(item.endTime) }) : t('alerts.expires', { when: exact(item.endTime) })}</span> : null}
      </p>
    </div>
  );
}
