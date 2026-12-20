"""Run from repository root to regenerate the static route inventory."""
from collections import Counter
from pathlib import Path
import re
rows = []
for path in sorted(Path('app').rglob('page.tsx')):
    source = path.read_text()
    route = '/' + '/'.join(p for p in path.parts[1:-1] if not p.startswith('('))
    parts = route.split('/')
    role = parts[2] if len(parts)>2 and parts[1]=='dashboard' and parts[2] in ('teacher','admin','student','parent','institution') else ('shared' if parts[1]=='dashboard' else 'other')
    signals = [len(re.findall(pattern,source)) for pattern in (r'<header\b',r'(?:text|bg|border)-\[#',r'\.catch\(\s*\(\)\s*=>\s*\{\s*\}',r'<button\b')]
    rows.append((role,route,str(path),*signals))
counts=Counter(row[0] for row in rows)
print(len(rows),counts,[sum(bool(row[i]) for row in rows) for i in range(3,7)])
out=['# Route inventory','',f'{len(rows)} Next.js page files. Counts refer to occurrences in page source only. Shared components and dynamic values require separate inspection. A signal is a review prompt, not a confirmed defect.','', 'Area | Route | Source | Headers | Literal colour classes | Empty promise catches | Native buttons','---|---|---|---:|---:|---:|---:']
for role,route,path,*signals in sorted(rows):
    out.append(f'{role} | `{route}` | [{path}](../../{path}) | '+' | '.join(map(str,signals)))
api=sorted(Path('app/api').rglob('route.ts'))
print(len(api))
out+=['',f'## {len(api)} API handler files','']+[f'- [{p}](../../{p})' for p in api]
Path('docs/launch/routes.md').write_text('\n'.join(out)+'\n')
