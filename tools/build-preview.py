"""Create a portable HTML preview from P1 ES modules. No network or dependencies."""
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parent.parent / 'dist'
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / 'P1-preview.html'
modules = {}
import_re = re.compile(r"^import\s+\{([^}]+)\}\s+from\s+['\"]([^'\"]+)['\"];\s*$", re.M)
export_re = re.compile(r"^export\s+(?:const|function|class|let)\s+(\w+)", re.M)
def visit(path):
    path = path.resolve()
    if path in modules:
        return modules[path][0]
    source = path.read_text(encoding='utf-8')
    imports = []
    for match in import_re.finditer(source):
        name = visit(path.parent / match[2])
        binding = re.sub(r'\s+as\s+', ': ', match[1].strip())
        imports.append(f'const {{ {binding} }} = {name};')
    source = import_re.sub('', source)
    exports = export_re.findall(source)
    source = re.sub(r'^export\s+(?=(?:const|function|class|let)\s)', '', source, flags=re.M)
    if re.search(r'^\s*(?:import|export)\s', source, re.M):
        raise ValueError(f'Unsupported module syntax in {path}')
    name = f'module_{len(modules)}'
    wrapper = '\n'.join([f'const {name}=(()=>{{',*imports,source,'return Object.freeze({'+','.join(exports)+'});','})();'])
    modules[path] = name, wrapper
    return name
visit(root / 'main.mjs')
script = '"use strict";\n' + '\n'.join(v[1] for v in modules.values())
html = (root / 'index.html').read_text(encoding='utf-8')
assert '<link rel="stylesheet" href="./style.css">' in html
assert '<script type="module" src="./main.mjs"></script>' in html
html = html.replace('<link rel="stylesheet" href="./style.css">','<style>\n'+(root/'style.css').read_text(encoding='utf-8')+'\n</style>')
html = html.replace('<script type="module" src="./main.mjs"></script>','<script>\n'+script.replace('</script','<\\/script')+'\n</script>')
out.write_text(html,encoding='utf-8')
print(f'{out}: {len(modules)} modules, {out.stat().st_size} bytes')
