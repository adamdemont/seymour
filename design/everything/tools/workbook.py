"""Builds the review workbook from the specs. Usage: python3 tools/workbook.py <specs.json> <out.xlsx> [decisions.json]
Every row has yellow cells for Adam (Decision, Priority, Notes); blank means fine as is."""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
S = json.load(open(sys.argv[1])); out = sys.argv[2]
G = S['groups']  # framework order: Core first, then life areas A to Z
DEC = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else []
SENS = S.get('sensitive') or {}; STARTERS = S.get('starters') or []
YEL = PatternFill('solid', fgColor='FFF4C2'); HEAD = PatternFill('solid', fgColor='1F5130'); WH = Font(color='FFFFFF', bold=True)
wb = Workbook(); first = wb.active
REVIEW = ['Decision', 'Priority', 'Your notes']
def sheet(name, cols, rows, widths=None, review=True, ask=None):
    ws = wb.create_sheet(name); hdr = cols + (REVIEW if review else ask or []); ws.append(hdr)
    for c in ws[1]: c.fill = HEAD; c.font = WH; c.alignment = Alignment(wrap_text=True, vertical='top')
    for r in rows: ws.append([('' if v is None else v) for v in r] + ([''] * 3 if review else []))
    n = len(rows) + 1
    if review and rows:
        for row in ws.iter_rows(min_row=2, max_row=n, min_col=len(cols) + 1, max_col=len(hdr)):
            for c in row: c.fill = YEL
        dv = DataValidation(type='list', formula1='"Approve,Change,Remove,Not sure"', allow_blank=True); ws.add_data_validation(dv); dv.add(f'{ws.cell(2, len(cols)+1).coordinate}:{ws.cell(n, len(cols)+1).coordinate}')
        dp = DataValidation(type='list', formula1='"Must,Should,Nice"', allow_blank=True); ws.add_data_validation(dp); dp.add(f'{ws.cell(2, len(cols)+2).coordinate}:{ws.cell(n, len(cols)+2).coordinate}')
    if ask and rows:
        for row in ws.iter_rows(min_row=2, max_row=n, min_col=len(cols) + 1, max_col=len(hdr)):
            for c in row: c.fill = YEL
        dv = DataValidation(type='list', formula1='"Approve,Reject,Change"', allow_blank=True); ws.add_data_validation(dv); dv.add(f'{ws.cell(2, len(cols)+1).coordinate}:{ws.cell(n, len(cols)+1).coordinate}')
    for i, w in enumerate((widths or []) + [14, 10, 40]):
        ws.column_dimensions[ws.cell(1, i + 1).column_letter].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row: c.alignment = Alignment(wrap_text=True, vertical='top')
    ws.freeze_panes = 'B2'; ws.auto_filter.ref = ws.dimensions
    return ws
# rows
grp, mods, tabs, cols, tools, rules, team, links = [], [], [], [], [], [], [], []
used = {}
for g in G:
    grp.append([f"G-{g['id']}", g['name'], 'Core (always on)' if g.get('core') else 'Life area', g['pitch'], len(g['modules']), ', '.join(m['name'] for m in g['modules'])])
    for e in g['team']: team.append([g['name'], e['who'], e.get('on', ''), ' '.join(e['says']), ' '.join(e.get('changed', []))])
    for r in g.get('rules', []): rules.append([g['name'], r['when'], '; '.join(r['then']), ', '.join(r['to'])])
    for m in g['modules']:
        mid = f"{g['id']}.{m['id']}"
        for d in m.get('data', []): used.setdefault(d, []).append(f"{g['name']} > {m['name']}")
        starts = 'Always on' if g.get('core') else ({'locked': 'Off until you turn it on (asks for your passkey or PIN)', 'device': 'Off until you turn it on (stays on this device, never synced)'}.get(SENS.get(mid)) or 'On with Everything')
        sets = ', '.join(st['name'] for st in STARTERS if not g.get('core') and not SENS.get(mid) and (st.get('all') or g['id'] in st.get('groups', []) or mid in st.get('modules', [])))
        mods.append([f"M-{mid}", g['name'], m['name'], starts, sets, m['pitch'], ', '.join(t['name'] for t in m['tabs']), len(m.get('tools', [])), ', '.join(m.get('data', [])), '; '.join(m.get('premium', [])), '; '.join(m.get('income', []))])
        for l in m.get('links', []): links.append([g['name'], m['name'], l['to'], l['how']])
        for t in m.get('tools', []): tools.append([f"TL-{mid}.{t['id']}", g['name'], m['name'], t['name'], t['status'], t['about'], ', '.join(t.get('uses', []))])
        for t in m['tabs']:
            tid = f"{mid}.{t['id']}"
            tabs.append([f"T-{tid}", g['name'], m['name'], t['name'], t['table'], {'commons': 'Commons', 'new': 'New (gap for commons)', 'view': 'View'}[t['from']], t.get('filter', ''), t.get('view', 'table'), t.get('about', ''), len(t['cols'])])
            for c in t['cols']:
                fl = (c[4] if len(c) > 4 else '').split()
                cols.append([f"C-{tid}.{c[0]}", g['name'], m['name'], t['name'], t['table'], c[0], c[2], c[1], c[3] if len(c) > 3 else '',
                             'Yes' if 'req' in fl else '', 'Yes' if 'list' in fl else '', 'More details' if 'adv' in fl else 'Main',
                             'Yes' if 'priv' in fl else '', 'New column' if 'new' in fl else ('New list values' if 'more' in fl else ''),
                             ', '.join(f[5:] for f in fl if f.startswith('auto='))])
data = []
for k, d in sorted(S['D'].items(), key=lambda x: x[1]['name']):
    data.append([k, d['name'], d.get('by', ''), d.get('access', ''), d.get('how', ''), d.get('cost', ''), d.get('license', ''), d.get('secret', '') or ('Your own token' if d.get('userKey') else ''), 'Yes' if d.get('optional') else '', 'Yes' if d.get('premium') else '', d.get('refresh', ''), d.get('url', ''), '; '.join(used.get(k, [])), d.get('note', ''), (S.get('licenseClasses') or {}).get(d.get('use', ''), d.get('use', '')), d.get('useNote', '')])
progs = [[k, p['name'], p.get('kind', ''), p.get('who', ''), p.get('why', ''), p.get('url', '')] for k, p in sorted(S['P'].items(), key=lambda x: x[1]['name'])]
# start sheet
cover = [[c['list'], c.get('code', ''), c['area'], ', '.join(c['modules']), c.get('note', '')] for c in (S.get('cover') or [])]
ws = first; ws.title = 'Start here'
lines = ['Seymour framework and expert plans: design workbook (December 18, 2026)', '',
 'The framework: a Core layer that is always on (Inbox, Calendar, Tasks, People, Places, Organizations, Things, Files, Notes, Lists) plus life areas you switch on or off module by module. Turning a module off hides it and never deletes anything. Each life area was filled in by its expert team, checked against a whole-of-life checklist (US time-use and spending surveys, life events, the WHO disability framework).',
 'Plans and decisions doc: https://claude.ai/artifact/FTJZWmLQ7duzn7XqTT5m7b',
 'Clickable prototype: https://claude.ai/artifact/Dr3qsoU1oQ8WNt2vLrKzJB (sample person Jordan Ellis is made up; try Modules, Trash and editing any record).',
 'Source of truth: seymour repo, branch claude/project-thread-adovz7, folder design/everything (specs drive both the prototype and this workbook).', '',
 'How to review: yellow cells are yours. On Decisions, pick Approve, Reject or Change. Elsewhere, Decision = Approve, Change, Remove or Not sure, and Priority = Must, Should, Nice. Blank = fine as is.', '',
 f"Totals: {len(G)} groups (Core + {len(G) - 1} life areas), {len(mods)} modules, {len(tabs)} tabs, {len(cols)} columns, {len(tools)} tools, {len(rules)} rules, {len(data)} data sources, {len(progs)} free programs, {len(team) + len(S['team'])} expert findings, {len(cover)} life checklist items, {len(DEC)} decisions.", '',
 'Sheets: Decisions (start here), Life checklist, Starter sets, Module contracts (what each module owns, reads and feeds), Life events, Groups, Modules, Tabs, Columns, Tools, Rules (what Seymour does on its own), Connections (module to module), Experts, Data sources, API keys, Free help, App-wide.']
for l in lines: ws.append([l])
ws['A1'].font = Font(bold=True, size=14); ws.column_dimensions['A'].width = 140
for row in ws.iter_rows():
    for c in row: c.alignment = Alignment(wrap_text=True)
sheet('Decisions', ['ID', 'Decision', 'Recommendation'], DEC, [8, 80, 50], review=False, ask=['Your call', 'Notes'])
sheet('Life checklist', ['List', 'Code', 'Part of life', 'Covered by', 'Note'], cover, [8, 8, 50, 50, 50])
sheet('Starter sets', ['Set', 'What it turns on', 'Groups', 'Modules'], [[st['name'], st.get('about', ''), 'All life areas' if st.get('all') else ', '.join(st.get('groups', [])), ', '.join(st.get('modules', []))] for st in STARTERS], [22, 60, 40, 60])
# Module contracts: what each module owns, reads from others, feeds others, and how it starts.
mid_of = {}
for g in G:
    for m in g['modules']: mid_of[(g['id'], m['id'])] = m
def mod_of(ref, gid):
    p = ref.split('.')
    if len(p) >= 2 and (p[0], p[1]) in mid_of: return p[0] + '.' + p[1]
    return None
inbound = {}; fed = {}
for g in G:
    for r in g.get('rules', []):
        for t in r.get('to', []):
            k = mod_of(t, g['id'])
            if k: fed.setdefault(k, []).append(r['when'])
    for m in g['modules']:
        for l in m.get('links', []):
            k = mod_of(l['to'], g['id'])
            if k: inbound.setdefault(k, set()).add(g['id'] + '.' + m['id'])
contracts = []
for g in G:
    for m in g['modules']:
        k = g['id'] + '.' + m['id']
        owns = sorted(set(t['table'] for t in m['tabs'] if t['from'] != 'view'))
        reads = set()
        for t in m['tabs']:
            for c in t['cols']:
                for f in (c[4] if len(c) > 4 else '').split():
                    if f.startswith('auto='):
                        for a in f[5:].split(','):
                            x = mod_of(a, g['id'])
                            if x and x != k: reads.add(x)
        for tl in m.get('tools', []):
            for u in tl.get('uses', []):
                x = mod_of(u, g['id'])
                if x and x != k: reads.add(x)
        starts = 'Always on' if g.get('core') else ('Off (sensitive)' if SENS.get(k) else 'On with Everything')
        contracts.append([k, g['name'], m['name'], starts, ', '.join(owns), ', '.join(sorted(reads)), ', '.join(sorted(inbound.get(k, []))), len(fed.get(k, [])), len(m.get('data', [])), len(m.get('tools', [])), 'Device only' if SENS.get(k) == 'device' else ('App lock' if SENS.get(k) else 'Normal')])
sheet('Module contracts', ['Module', 'Group', 'Name', 'Starts', 'Owns (tables)', 'Reads from (autofill and tools)', 'Linked from', 'Rules that feed it', 'Data sources', 'Tools', 'Privacy'], contracts, [24, 12, 16, 16, 40, 40, 40, 8, 8, 8, 12])
lev = [[ev['name'], i + 1, st[0], st[1], st[2]] for ev in (S.get('lifeEvents') or []) for i, st in enumerate(ev['steps'])]
sheet('Life events', ['Life event', 'Step', 'What to do', 'Module', 'Official link'], lev, [22, 6, 70, 24, 50])
sheet('Groups', ['ID', 'Group', 'Layer', 'What it is', 'Modules', 'Module list'], grp, [16, 14, 14, 60, 8, 60])
sheet('Modules', ['ID', 'Group', 'Module', 'Starts', 'In starter sets', 'What it is', 'Tabs', 'Tools', 'Data sources', 'Premium ideas', 'Income ideas'], mods, [26, 12, 16, 24, 30, 50, 40, 6, 30, 30, 30])
sheet('Tabs', ['ID', 'Group', 'Module', 'Tab', 'Table', 'Table source', 'Filter', 'Layout', 'About', 'Columns'], tabs, [34, 12, 14, 16, 20, 14, 26, 12, 50, 8])
sheet('Columns', ['ID', 'Group', 'Module', 'Tab', 'Table', 'Column', 'Label', 'Type', 'Help', 'Needed', 'In list', 'Form section', 'Private (app lock)', 'Commons gap', 'Fills from'], cols, [40, 12, 14, 16, 18, 20, 20, 16, 36, 7, 7, 12, 9, 14, 24])
sheet('Tools', ['ID', 'Group', 'Module', 'Tool', 'Status', 'What it does', 'Uses'], tools, [36, 12, 14, 22, 8, 60, 30])
sheet('Rules', ['Group', 'When', 'Seymour does', 'Shows in'], rules, [12, 50, 60, 30])
sheet('Connections', ['Group', 'Module', 'Connects to', 'How'], links, [12, 16, 26, 60])
sheet('Experts', ['Group', 'Expert', 'On', 'What they insisted on', 'What changed'], team + [['All groups', e['who'], e.get('on', ''), ' '.join(e['says']), ' '.join(e.get('changed', []))] for e in S['team']], [12, 34, 12, 70, 60])
sheet('Data sources', ['ID', 'Source', 'By', 'Access', 'How Seymour gets it', 'Cost', 'License', 'Secret', 'Optional', 'Premium', 'Refresh', 'URL', 'Used in', 'Note', 'License check', 'License note'], data, [18, 40, 24, 8, 10, 20, 24, 24, 8, 8, 16, 30, 30, 40, 22, 40])
keys = {}
for r in data:
    for k in [x for x in str(r[7]).replace(',', ' ').split() if x.isupper()]:
        keys.setdefault(k, []).append(r)
sheet('API keys', ['Secret name', 'For', 'Cost', 'Optional', 'Sign up', 'Used in'], [[k, '; '.join(r[1] for r in v), v[0][5], 'Yes' if all(r[8] for r in v) else '', v[0][11], '; '.join(sorted(set(x for r in v for x in r[12].split('; ') if x)))] for k, v in sorted(keys.items())], [30, 50, 24, 8, 40, 40])
sheet('Free help', ['ID', 'Program', 'Kind', 'For', 'Why', 'URL'], progs, [20, 36, 10, 26, 60, 36])
A = S['app']; app = [['Spine', x['name'], x['about']] for x in A['spine']] + [['Today', c['name'], c['example'] + ' (from ' + c['from'] + ')'] for c in A['today']['cards']] + [['See more', x['name'], x['about']] for x in A['seeMore']['sections']] + [['Autofill', x['from'], x['fills']] for x in A['autofill']['sources']] + [['Security', '', x] for x in A['security']] + [['Costs', '', x] for x in A['costs']] + [['Accessibility', '', x] for x in A['accessibility']]
sheet('App-wide', ['Area', 'Item', 'Detail'], app, [14, 40, 90])
wb.save(out); print('wrote', out, len(cols), 'columns')
