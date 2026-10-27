<script>
  import { policy, rows as initial, BODY } from './common.js';
  let rows = $state(initial); let q = $state('');
  let shown = $derived(rows.filter((r) => r.title.includes(q)));
  let body;
  $effect(() => { body.innerHTML = policy.createHTML(BODY); });
</script>
<main>
  <input id="q" bind:value={q} aria-label="Filter">
  <button id="all" onclick={() => { rows = rows.map((r) => ({ ...r, read: true })); }}>Mark all read</button>
  {#if q}<p id="note">Filtered</p>{/if}
  <ul id="list">{#each shown as r (r.id)}<li class={r.read ? 'read' : 'unread'} style:border-left-color={r.color}>
    <span>{r.title}</span><button class="t" onclick={() => { rows = rows.map((x) => (x.id === r.id ? { ...x, read: !x.read } : x)); }}>Toggle</button></li>{/each}</ul>
  <div id="body" bind:this={body}></div>
</main>
