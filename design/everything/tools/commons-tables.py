import sys,glob,os,json,re
root=sys.argv[1]; out={}
for f in sorted(glob.glob(root+'/schemas/*/*.schema')):
    grp=None; t=None
    for line in open(f):
        line=line.rstrip('\n')
        if line.startswith('group '): grp=line[6:].strip()
        elif line.startswith('table '):
            name=line[6:].split('|')[0].split()[0]; t={'group':grp,'file':os.path.basename(f),'desc':(line.split('|',1)[1].strip() if '|' in line else ''),'cols':[]}; out[name]=t
        elif t and line and not line.startswith((' ','#','unique','atmostone','index','check','depends','name ','category','description')) and re.match(r'^[A-Z]\w*\s',line):
            t['cols'].append(line.split('|')[0].strip())
        elif not line.strip(): pass
json.dump(out,open('/home/user/work/commons-tables.json','w'),indent=0)
print(len(out))
