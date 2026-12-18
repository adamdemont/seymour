"""Builds the review workbook from the specs. Usage: python3 tools/workbook.py <specs.json> <out.xlsx>
Every row has yellow cells for Adam (Decision, Priority, Notes); blank means fine as is."""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
S = json.load(open(sys.argv[1])); out = sys.argv[2]
G = sorted(S['groups'], key=lambda g: g['name'])
YEL = PatternFill('solid', fgColor='FFF4C2'); HEAD = PatternFill('solid', fgColor='1F5130'); WH = Font(color='FFFFFF', bold=True)
wb = Workbook(); first = wb.active
REVIEW = ['Decision', 'Priority', 'Your notes']
def sheet(name, cols, rows, widths=None, review=True):
    ws = wb.create_sheet(name); hdr = cols + (REVIEW if review else []); ws.append(hdr)
    for c in ws[1]: c.fill = HEAD; c.font = WH; c.alignment = Alignment(wrap_text=True, vertical='top')
    for r in rows: ws.append([('' if v is None else v) for v in r] + ([''] * 3 if review else []))
    n = len(rows) + 1
    if review and rows:
        for row in ws.iter_rows(min_row=2, max_row=n, min_col=len(cols) + 1, max_col=len(hdr)):
            for c in row: c.fill = YEL
        dv = DataValidation(type='list', formula1='"Approve,Change,Remove,Not sure"', allow_blank=True); ws.add_data_validation(dv); dv.add(f'{ws.cell(2, len(cols)+1).coordinate}:{ws.cell(n, len(cols)+1).coordinate}')
        dp = DataValidation(type='list', formula1='"Must,Should,Nice"', allow_blank=True); ws.add_data_validation(dp); dp.add(f'{ws.cell(2, len(cols)+2).coordinate}:{ws.cell(n, len(cols)+2).coordinate}')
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
    grp.append([f"G-{g['id']}", g['name'], g['pitch'], len(g['modules']), ', '.join(m['name'] for m in g['modules'])])
    for e in g['team']: team.append([g['name'], e['who'], e.get('on', ''), ' '.join(e['says']), ' '.join(e.get('changed', []))])
    for r in g.get('rules', []): rules.append([g['name'], r['when'], '; '.join(r['then']), ', '.join(r['to'])])
    for m in g['modules']:
        mid = f"{g['id']}.{m['id']}"
        for d in m.get('data', []): used.setdefault(d, []).append(f"{g['name']} > {m['name']}")
        mods.append([f"M-{mid}", g['name'], m['name'], m['pitch'], ', '.join(t['name'] for t in m['tabs']), len(m.get('tools', [])), ', '.join(m.get('data', [])), '; '.join(m.get('premium', [])), '; '.join(m.get('income', []))])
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
    data.append([k, d['name'], d.get('by', ''), d.get('access', ''), d.get('how', ''), d.get('cost', ''), d.get('license', ''), d.get('secret', '') or ('Your own token' if d.get('userKey') else ''), 'Yes' if d.get('optional') else '', 'Yes' if d.get('premium') else '', d.get('refresh', ''), d.get('url', ''), '; '.join(used.get(k, [])), d.get('note', '')])
progs = [[k, p['name'], p.get('kind', ''), p.get('who', ''), p.get('why', ''), p.get('url', '')] for k, p in sorted(S['P'].items(), key=lambda x: x[1]['name'])]
# start sheet
ws = first; ws.title = 'Start here'
lines = ['Seymour in depth: design workbook (December 18, 2026)', '',
 'Designed one group at a time (A to Z), module by module, table by table, column by column, by the experts you named for each group plus expert developers, then a developer pass to connect everything.',
 'Clickable prototype: https://claude.ai/artifact/Dr3qsoU1oQ8WNt2vLrKzJB (sample person Jordan Ellis is made up).',
 'Source of truth: seymour repo, branch claude/project-thread-adovz7, folder design/everything (specs drive both the prototype and this workbook).', '',
 'How to review: yellow cells are yours. Decision = Approve, Change, Remove or Not sure. Priority = Must, Should, Nice. Blank = fine as is.', '',
 f"Totals: {len(G)} groups, {len(mods)} modules, {len(tabs)} tabs, {len(cols)} columns, {len(tools)} tools, {len(rules)} rules, {len(data)} data sources, {len(progs)} free programs, {len(team) + len(S['team'])} expert findings.", '',
 'Sheets: Groups, Modules, Tabs, Columns, Tools, Rules (what Seymour does on its own), Connections (module to module), Experts, Data sources, API keys, Free help, App-wide.']
for l in lines: ws.append([l])
ws['A1'].font = Font(bold=True, size=14); ws.column_dimensions['A'].width = 140
for row in ws.iter_rows():
    for c in row: c.alignment = Alignment(wrap_text=True)
sheet('Groups', ['ID', 'Group', 'What it is', 'Modules', 'Module list'], grp, [16, 14, 60, 8, 60])
sheet('Modules', ['ID', 'Group', 'Module', 'What it is', 'Tabs', 'Tools', 'Data sources', 'Premium ideas', 'Income ideas'], mods, [26, 12, 16, 50, 40, 6, 30, 30, 30])
sheet('Tabs', ['ID', 'Group', 'Module', 'Tab', 'Table', 'Table source', 'Filter', 'Layout', 'About', 'Columns'], tabs, [34, 12, 14, 16, 20, 14, 26, 12, 50, 8])
sheet('Columns', ['ID', 'Group', 'Module', 'Tab', 'Table', 'Column', 'Label', 'Type', 'Help', 'Needed', 'In list', 'Form section', 'Private (app lock)', 'Commons gap', 'Fills from'], cols, [40, 12, 14, 16, 18, 20, 20, 16, 36, 7, 7, 12, 9, 14, 24])
sheet('Tools', ['ID', 'Group', 'Module', 'Tool', 'Status', 'What it does', 'Uses'], tools, [36, 12, 14, 22, 8, 60, 30])
sheet('Rules', ['Group', 'When', 'Seymour does', 'Shows in'], rules, [12, 50, 60, 30])
sheet('Connections', ['Group', 'Module', 'Connects to', 'How'], links, [12, 16, 26, 60])
sheet('Experts', ['Group', 'Expert', 'On', 'What they insisted on', 'What changed'], team + [['All groups', e['who'], e.get('on', ''), ' '.join(e['says']), ' '.join(e.get('changed', []))] for e in S['team']], [12, 34, 12, 70, 60])
sheet('Data sources', ['ID', 'Source', 'By', 'Access', 'How Seymour gets it', 'Cost', 'License', 'Secret', 'Optional', 'Premium', 'Refresh', 'URL', 'Used in', 'Note'], data, [18, 40, 24, 8, 10, 20, 24, 24, 8, 8, 16, 30, 30, 40])
keys = {}
for r in data:
    for k in [x for x in str(r[7]).replace(',', ' ').split() if x.isupper()]:
        keys.setdefault(k, []).append(r)
sheet('API keys', ['Secret name', 'For', 'Cost', 'Optional', 'Sign up', 'Used in'], [[k, '; '.join(r[1] for r in v), v[0][5], 'Yes' if all(r[8] for r in v) else '', v[0][11], '; '.join(sorted(set(x for r in v for x in r[12].split('; ') if x)))] for k, v in sorted(keys.items())], [30, 50, 24, 8, 40, 40])
sheet('Free help', ['ID', 'Program', 'Kind', 'For', 'Why', 'URL'], progs, [20, 36, 10, 26, 60, 36])
A = S['app']; app = [['Spine', x['name'], x['about']] for x in A['spine']] + [['Today', c['name'], c['example'] + ' (from ' + c['from'] + ')'] for c in A['today']['cards']] + [['See more', x['name'], x['about']] for x in A['seeMore']['sections']] + [['Autofill', x['from'], x['fills']] for x in A['autofill']['sources']] + [['Security', '', x] for x in A['security']] + [['Costs', '', x] for x in A['costs']] + [['Accessibility', '', x] for x in A['accessibility']]
sheet('App-wide', ['Area', 'Item', 'Detail'], app, [14, 40, 90])
wb.save(out); print('wrote', out, len(cols), 'columns')
