// A post's part of the reader (2.1.1): the post itself, whole (Post.jsx), and when it's
// part of a thread, the account's other posts in it, in order, this one marked: a run of
// replies to itself reads as one piece. The core leaves out its own title and text for a
// post (ItemTypePlug.ownText), since a post's title is only its words' start.

import { t } from '../../core/catalog.js';
import { useQuery } from '../../core/use-query.js';
import { Post } from './Post.jsx';

/** @param {{ item: any }} props */
export default function PostPart({ item }) {
  const q = useQuery('social.thread', { feedId: item.feedId ?? -1, thread: item.thread ?? '' });
  const thread = /** @type {any[]} */ (item.thread ? q.result.value ?? [] : []);
  const others = thread.length > 1 && thread.some((p) => p.key === item.key);
  if (!others) return <section class="post-reader" aria-labelledby="reader-title"><Post row={item} /></section>;
  return (
    <section class="post-reader" aria-labelledby="reader-title">
      <h2 class="label post-reader__thread">{t('social.thread', { n: thread.length })}</h2>
      <ol class="post-reader__list">
        {thread.map((p) => (
          <li key={p.key} class="post-reader__item" aria-current={p.key === item.key ? 'true' : undefined}>
            <Post row={p.key === item.key ? item : p} current={p.key === item.key} href={p.key === item.key ? null : `/items/all/${encodeURIComponent(p.key)}`} />
          </li>
        ))}
      </ol>
    </section>
  );
}
