"""Run after sh build.sh. Write distribution files outside the source tree."""
import hashlib
from pathlib import Path
import sys
import zipfile

root = Path(__file__).resolve().parent
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
if root == out or root in out.parents:
    raise ValueError('Choose a directory outside union')
version = '2.4.0-dev.13-r1'
creator = 'cocos-ui-workbench'
assets = []

def archive(name, entries):
    files = []
    for entry in entries:
        path = root / entry
        if not path.exists() or path.is_symlink():
            raise ValueError(entry)
        files.extend(path.rglob('*') if path.is_dir() else [path])
    with zipfile.ZipFile(out / name, 'x') as z:
        for file in sorted(files):
            if file.is_symlink():
                raise ValueError(file)
            if file.is_dir() or file.name == '.DS_Store':
                continue
            info = zipfile.ZipInfo(file.relative_to(root).as_posix())
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, file.read_bytes(), zipfile.ZIP_DEFLATED, compresslevel=9)
    assets.append(name)

archive(f'Creator-{version}.zip', [creator])
archive(f'Workbench-{version}-public.zip', [creator, 'figma', 'MIGRATION.md',
        'roles.example.json', 'rules.json', '快速使用.md', '系统编排.md'])
(out / 'MIGRATION.md').write_bytes((root / 'MIGRATION.md').read_bytes())
assets.append('MIGRATION.md')
guide = "figma-art-guide.zh-CN.md"
(out / guide).write_bytes((root.parent / "docs" / guide).read_bytes())
assets.append(guide)
with (out / 'SHA256SUMS').open('w', encoding='utf-8') as f:
    for name in assets:
        print(hashlib.sha256((out / name).read_bytes()).hexdigest(), name, sep='  ', file=f)
