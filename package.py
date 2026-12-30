"""Build unsigned extension archives with Python 3, using only the standard library."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
out = root / 'build'
out.mkdir(exist_ok=True)
for name in ('Zen-Firefox', 'Zen-Direct', 'Chrome'):
    source = root / name
    manifest = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))
    target = out / ('AffurosLock-' + name + '-' + manifest['version'] + '.zip')
    with ZipFile(target, 'w', ZIP_DEFLATED) as archive:
        for path in sorted(source.rglob('*')):
            local = path.relative_to(source)
            if path.is_file() and not path.is_symlink() and not any(part.startswith('.') for part in local.parts):
                archive.write(path, local.as_posix())
    print(target.name)
