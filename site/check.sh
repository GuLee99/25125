#!/bin/bash
set -eu
export PATH="$HOME/.cache/guli-node/bin:$PATH"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git checkout-index --all --prefix="$tmp/"
cd "$tmp"
if find . -type l | grep -q .; then echo 禁止符号链接; exit 1; fi
node --input-type=module <<'JS'
import fs from 'node:fs'
const a=JSON.parse(fs.readFileSync('approved.json'))
const allow=new Set([...a.entries.map(id=>'entries/'+id+'.md'),...a.media.map(p=>'media/'+p),...Object.keys(a.approvedVideos||{}).map(p=>'media/'+p)])
for(const p of fs.readdirSync('.',{recursive:true})){
 if(fs.statSync(p).isFile()&&!allow.has(p)&&!/^(\.github\/(ISSUE_TEMPLATE\/(config|correction|material|message)|workflows\/(pages|review))\.yml|\.github\/pull_request_template\.md|(events\/EV|rounds\/RD)-[0-9]+\.md|CONTRIBUTING\.md|site\/(push-(?:client\.mjs|sw\.js|build\.mjs|config\.json|manifest\.webmanifest|icon(?:-512)?\.png)|canvas\.json|canvas\.mjs|layers\.mjs|p5\.min\.js|p5-licence\.txt|player\.html|player\.js|copy\.md|modules\.md|korean-reference\.md|ko-entries\.json|ko\.mjs|attachments\.mjs|copy\.mjs|gallery-media\.mjs|widgets\.mjs|build\.sh|build\.mjs|check\.sh|render\.mjs|theme\.mjs|theme\.json|style\.css|relations\.mjs|event\.mjs|board\.mjs|filters\.mjs)|approved\.json|README\.md|\.gitignore)$/.test(p))throw Error('清单外文件 '+p)
}
JS
ARCHIVE_PUBLIC=1 bash site/build.sh
