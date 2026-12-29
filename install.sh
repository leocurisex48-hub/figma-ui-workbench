#!/bin/sh
# macOS. Run from a closed Creator project's packages directory.
fail() { printf '%s\n' "$*" >&2; exit 1; }

check_packages() {
    for p in ./cocos-ui-workbench ./figma-ui-workbench; do
        if [ -e "$p" ] || [ -L "$p" ]; then
            fail "已存在 ${p}，请先备份并移出旧包"
        fi
    done
    # Include hidden directories and renamed extensions reached via symlinks.
    for p in ./* ./.[!.]* ./..?*; do
        [ -d "$p" ] || continue
        [ -r "$p" ] && [ -x "$p" ] || fail "无法检查 $p"
        manifest="$p/package.json"
        [ -e "$manifest" ] || [ -L "$manifest" ] || continue
        [ -f "$manifest" ] || fail "无法检查 $manifest"
        name=$(plutil -extract name raw "$manifest") || fail "无法确认扩展名称 $manifest"
        case "$name" in
            cocos-ui-workbench|figma-ui-workbench) fail "发现同名扩展 ${p}，请先备份并移出" ;;
        esac
    done
}

install_workbench() (
    set -eu
    [ "${PWD##*/}" = packages ] && [ ! -L "$PWD" ] && [ "$PWD" -ef . ] &&
        [ -f ../project.json ] && [ ! -L ../project.json ] ||
        fail "请进入目标 Creator 工程的实际 packages 目录"
    check_packages
    umask 077
    lock=./.cocos-ui-workbench-install
    mkdir "$lock" || fail "安装目录已占用，请检查是否正在安装"
    trap 'rm -rf "$lock"' EXIT
    trap 'exit 1' HUP INT TERM
    zip="$lock/creator.zip"
    curl -fsSL --proto '=https' --proto-redir '=https' https://github.com/leocurisex48-hub/figma-ui-workbench/releases/download/v2.4.0-dev.18/Creator-2.4.0-dev.18.zip -o "$zip"
    printf '%s  %s\n' 9d1898a4c57e7aca842aa361c8c4d5a882d2275437f0694eafc1f91072ce7aba "$zip" | shasum -a 256 -c -
    unzip -q "$zip" -d "$lock"
    src="$lock/cocos-ui-workbench"
    [ "$(plutil -extract name raw "$src/package.json")" = cocos-ui-workbench ] || fail "包名不匹配"
    for file in manifest.json code.js ui.html; do
        [ -s "$src/figma/$file" ] && [ ! -L "$src/figma/$file" ] || fail "内置 Figma 发送端不完整"
    done
    check_packages
    mv -hn "$src" ./
    [ ! -d "$src" ] && [ -f ./cocos-ui-workbench/package.json ] || fail "安装目标出现冲突"
    echo "已安装 2.4.0-dev.18。Figma 首次导入 $PWD/cocos-ui-workbench/figma/manifest.json"
)

# Only start once the full function has arrived over the pipe.
install_workbench
