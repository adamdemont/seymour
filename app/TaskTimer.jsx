// The task timer's controls (5.1.1; app/task-timer.js): Start timer on a task's page, and
// while one runs, Stop with the time so far; the panel's foot shows the one running.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { running, startTimer, stopTimer, clockWords } from './task-timer.js';
import { taskPath } from './tasks.js';

/** A clock that moves each second while it shows. @param {{ since: number }} props */
function Ticking({ since }) {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  return <span class="fr-num fr-timer__clock" aria-hidden="true">{clockWords(Date.now() - since)}</span>;
}

/** On a task's page. @param {{ task: { key: string, title: string } }} props */
export function TimerButton({ task }) {
  const r = running.value;
  if (r?.key === task.key) {
    return (
      <button type="button" class="fr-btn is-on" aria-pressed="true" onClick={() => stopTimer()}>
        <Icon name="pause" />{t('frame.timer.stop')}<Ticking since={r.startedAt} />
      </button>
    );
  }
  return <button type="button" class="fr-btn fr-btn--quiet" onClick={() => startTimer(task)}><Icon name="play" />{t('frame.timer.start')}</button>;
}

/** The timer running, wherever you are: its task and Stop. */
export function TimerPill() {
  const r = running.value;
  if (!r) return null;
  return (
    <div class="fr-timer" role="group" aria-label={t('frame.timer.running', { title: r.title })}>
      <a class="fr-timer__task" href={href(taskPath(r.key))}><Icon name="tasks" /><span class="fr-timer__title">{r.title}</span><Ticking since={r.startedAt} /></a>
      <button type="button" class="fr-iconbtn" aria-label={t('frame.timer.stop')} onClick={() => stopTimer()}><Icon name="pause" /></button>
    </div>
  );
}
