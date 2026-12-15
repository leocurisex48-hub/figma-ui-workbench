"""Build both distribution archives before removing superseded local releases."""
import argparse
import json
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PLUGIN = ROOT / "creator/figma-ui-workbench"
FULL = "Figma-UI-Workbench-"
EXT = "Creator-2.4.10-Figma-Plugin-"
VERSION = re.compile(r"(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?")


def number(value):
    match = VERSION.fullmatch(value)
    if not match:
        raise ValueError(value)
    return tuple(map(int, match.groups("0")))


def check(path, required):
    if path.is_symlink() or not path.is_file():
        raise ValueError(path)
    with zipfile.ZipFile(path) as z:
        if set(z.namelist()) != set(required) or z.testzip() is not None:
            raise ValueError(path)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--prune-only", action="store_true")
    args = parser.parse_args()
    version = json.loads((PLUGIN / "package.json").read_text("utf8"))["version"]
    current = number(version)
    tag = version[:-2] if version.count(".") == 2 and version.endswith(".0") else version
    names = "package.json core.js main.js importer.js panel.js sync.js host.js scene.js runtime/Workbench.html runtime/bridge/server.js runtime/bridge/tools.js runtime/bridge/pairing.js".split()
    extension = {"figma-ui-workbench/" + n: PLUGIN / n for n in names}
    files = ("Workbench.html README.md IslandReward.zip figma/manifest.json figma/ui.html "
             "figma/code.js Start-Bridge.cmd Start-Bridge.command bridge/server.js "
             "bridge/tools.js bridge/pairing.js src/core.js").split()
    full = {name: ROOT / name for name in files}
    full.update({"creator/" + k: v for k, v in extension.items()})
    packages = {FULL: full, EXT: extension}
    tracked = set(subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0"))
    if not args.prune_only:
        subprocess.run(["node", "build.js"], cwd=ROOT, check=True)
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp:
            for prefix, sources in packages.items():
                archive = Path(tmp) / (prefix + tag + ".zip")
                with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
                    for name, source in sources.items():
                        info = zipfile.ZipInfo.from_file(source, name)
                        if name.endswith(".command"):
                            info.create_system = 3
                            info.external_attr = 0o100755 << 16
                        z.writestr(info, source.read_bytes(), zipfile.ZIP_DEFLATED)
                check(archive, sources)
            for archive in Path(tmp).glob("*.zip"):
                archive.replace(ROOT / archive.name)
    for prefix, sources in packages.items():
        check(ROOT / (prefix + tag + ".zip"), sources)
    for path in ROOT.iterdir():
        if path.name in tracked or path.is_symlink() or not path.is_file() or path.suffix != ".zip":
            continue
        for prefix, sources in packages.items():
            if not path.name.startswith(prefix):
                continue
            old = path.stem[len(prefix):]
            if not VERSION.fullmatch(old) or number(old) >= current:
                continue
            with zipfile.ZipFile(path) as z:
                marker = "Workbench.html" if prefix == FULL else "figma-ui-workbench/package.json"
                if marker not in z.namelist() or not set(z.namelist()) <= set(sources):
                    continue
            path.unlink()
            print("Removed", path.name)


if __name__ == "__main__":
    main()
