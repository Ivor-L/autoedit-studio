#!/usr/bin/env bash
# 发布 NexCut 新版本：把 electron-builder 产出的安装包和自动更新文件（latest*.yml、*.blockmap）传到我们自己的更新源
# https://oss.atomx.top/nexcut/updates/，生成下载页 https://oss.atomx.top/nexcut/download.html，并在服务器登记最新版本。
# OSS 凭证只在服务器容器里：本脚本把文件 scp 到服务器，再在 nexskill_api 容器里跑 scripts/publish_nexcut_release.py。
#
#   scripts/publish-nexcut-release.sh apps/desktop/release 0.24.0 [--min-version 0.24.0] [--notes "修复…"] [--dry-run]
#
# --min-version：同时把最低版本提到这个版本（低于它的客户端整屏提示更新）。先发新版、确认能下载，再提最低版本。
# 环境变量：NEXCUT_DEPLOY_HOST（默认 root@47.107.155.228）、NEXCUT_DEPLOY_KEY（默认 ~/.ssh/xiaoyi_prod_ed25519）。
set -euo pipefail
dir=${1:?"用法：$0 <release 目录> <版本号> [--min-version X] [--notes 文字] [--dry-run]"}
version=${2:?"缺版本号"}
shift 2
host=${NEXCUT_DEPLOY_HOST:-root@47.107.155.228}
key=${NEXCUT_DEPLOY_KEY:-$HOME/.ssh/xiaoyi_prod_ed25519}
ssh_opts=(-i "$key" -o BatchMode=yes)

files=()
while IFS= read -r -d '' f; do files+=("$f"); done < <(find "$dir" -maxdepth 1 -type f \( -name "latest*.yml" -o -name "*${version}*" \) \
  \( -name "*.yml" -o -name "*.dmg" -o -name "*.zip" -o -name "*.exe" -o -name "*.AppImage" -o -name "*.deb" -o -name "*.rpm" -o -name "*.blockmap" \) -print0)
[ ${#files[@]} -gt 0 ] || { echo "在 $dir 里没找到 $version 的安装包和 latest*.yml"; exit 1; }
printf '  %s\n' "${files[@]##*/}"

remote=/root/nexcut-releases/$version
ssh "${ssh_opts[@]}" "$host" "mkdir -p $remote"
scp "${ssh_opts[@]}" "${files[@]}" "$host:$remote/"
ssh "${ssh_opts[@]}" "$host" bash -s -- "$version" "$@" <<'REMOTE'
set -euo pipefail
version=$1; shift
docker exec nexskill_api rm -rf "/tmp/nexcut-release-$version"
docker cp "/root/nexcut-releases/$version" "nexskill_api:/tmp/nexcut-release-$version"
docker exec nexskill_api python scripts/publish_nexcut_release.py "/tmp/nexcut-release-$version" --version "$version" "$@"
docker exec nexskill_api rm -rf "/tmp/nexcut-release-$version"
REMOTE
