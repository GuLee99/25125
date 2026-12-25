# 古李档案馆

古力与李世石的独立资料档案，不代表棋手或棋院。

**读者投稿**　请先看 [纠错、补充史料及提交译稿](CONTRIBUTING.md)。有建议可在 Issues 选择表单，已有修改稿可直接编辑对应 entries 文件并提出 Pull Request。公开留言请勿附个人资料。

## 第一次打开

在 Obsidian 已有的 25125 库里展开「古李档案馆」，或单独打开这个子文件夹。两种方式任选一种，避免同时编辑。无需社区插件。直接复制「模板」里的文件即可。若用核心插件「模板」，在父库中路径为 古李档案馆/模板，在子库中为 模板。

双击「本地预览.command」，浏览器访问 http://127.0.0.1:8731/site/index.html 。保存修改后再次运行并刷新。Vault 附带的编辑器在库外缓存预览，不会在 Obsidian 中生成 dist。若从 GitHub 单独克隆，在装有 Git、Node 22.16+ 和 npm 10.9+ 的电脑上进入仓库，执行以下命令。首次需联网下载固定版本的 Quartz 及依赖。

```sh
bash site/build.sh
python3 -m http.server 8726 --bind 127.0.0.1 --directory dist
```

## 从草稿到公开条目

1. 整个 25125 会同步到云盘。私人草稿、原始素材、联系方式只放本机私人目录，入口在库内「私人资料入口」。复制模板到本机写草稿。不要在公开目录写私人信息，连注释、文件名、链接参数、提交说明也检查。不要将整个 Vault 推送到 GitHub。
2. 在「公开」文件夹打开终端。首次上线前只用本地分支。上线后先按下方同步。运行 `git switch -c entry/GL-0009`。挑未用过的编号，文件名与 id 一致，后续不改号。核实及脱敏后，仅将允许公开的版本放到 entries/GL-0009.md。修改旧文时直接改 entries 中原文件。
3. 在 Obsidian 源码模式编辑 YAML。section 为新闻与报道、画廊或时间线。date 分别表示发表、拍摄、发生日期，用双引号包住 YYYY-MM-DD、YYYY-MM、YYYY 或不详。precision 对应日、月、年、不详。事件和报道分开建卡。event 填一张赛事卡的双链，round 为同一赛事的局次双链列表（见下方示例）。type 可写报道、访谈、影像等。language 填原文语言。正文依次用原文、翻译（简中）、编者注小标题。未证实的引语只作为线索，status 填待核实。
4. sources 可有多项，在源码模式按下面的结构逐条填写，替换所有占位值。日期有分歧时，主日期只保留共同精度，无法确定就填不详，status 填日期存疑。每个说法分别写出日期和出处。画廊正文写图注，来源指向原站。只做文字索引时，image 可以留空。

```yaml
sources:
  - https://example.org/replace-me
related: [GL-0001]
```

5. 正文用 `[[GL-0001|报道索引]]` 或 `[[GL-0001]]`，网页自动添加反向链接。馆内资料只链接清单内的 GL 编号；还可链接已登记的赛事和局次卡。主要出处放 sources。正文支持 http(s) 链接、双链和编辑器生成的受限文字样式。credit 填获准公开的署名或匿名。真实条目设 example 为 false。确认可以公开后才设 approved 为 true，并在 approved.json 的 entries 数组追加编号，注意逗号。预览只读取清单，未登记条目不会生成页面。没有全文索引。
6. 运行本地预览，逐项核对正文、来源和署名。只暂存指定文件，严禁将私稿放入 Git 暂存区。演练提交使用本地化名，正式提交前用 git config user.name 和 git config user.email 设置公开署名及 GitHub 隐私邮箱。

```sh
git add entries/GL-0009.md approved.json
git diff --cached
git commit -m "补充 GL-0009 的来源"
# 仅在获准上传且已连接仓库后执行，上传仓库和发布网站分别控制
git push -u origin HEAD
```

此机器已启用提交前检查。新克隆可执行 `cp site/check.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit`。检查清单无法替代人工隐私审核。不要在两台电脑同时经云盘操作 .git。

## 赛事与局次

在 events/ 目录登记一张笔记（id 为 EV-两位以上数字，type 为赛事，title 为赛事名）。rounds/ 目录里每局一张笔记（id 为全馆唯一的 RD-两位以上数字（如 RD-01～RD-51），type 为局次，title 为局次名称，event 双链指向所属赛事）。卡片文件名采用唯一编号，例如 EV-01.md、RD-01.md。两类卡片都需要 approved 为 true，不加入 GL 条目清单。只在审核通过后移入对应目录。它们会随仓库公开。

报道、画廊及时间线可以共用同一组关系。例如一份资料同时关联第 1、2 局：

```yaml
event: "[[EV-0027|2014 古李十番棋]]"
round:
  - "[[RD-37|2014 古李十番棋 第 1 局]]"
  - "[[RD-38|2014 古李十番棋 第 2 局]]"
```

没有具体局次时填空列表。网站按赛事限定局次菜单。切换赛事会重置局次。重复链接只计一次，混用不同赛事的局次、引用缺失卡片或编号重复会阻止构建。筛选链接使用 EV 和 RD 编号，改显示名无需改编号。

## 投稿与审核

条目底部的「纠错与补充」预填编号，「提交修改稿」直达该 Markdown 文件的 GitHub 编辑页面，「修订历史」只看这个文件的主分支记录。尚未绑定仓库时，前者指向本地草稿，其余两个展开操作说明。页脚留言板提供新增资料、条目纠错和网站建议三个入口。

1. 先核对编号、原始出处和日期。存在争议时并列注明不同来源。Issue 由维护者开分支处理，提交说明引用 #编号，并按贡献者意愿保留公开署名。
2. 对 PR 先看 Files changed，核对是否保留原文、原译、署名、核实状态和审核标记。检查有无隐私、无关附件、清单、脚本或工作流更改。不要直接在本机运行陌生 PR 的代码。
3. 「投稿检查」使用只读权限检查已有条目的文件结构、审核标记及冲突标记，不发布、不审批。它不核实史料或替代人工审查。新增资料优先从 Issue 接收，由维护者统一编号。
4. 在 Review changes 提出补充要求或批准。批准后还需 Merge pull request 才写入 main。推荐保留原作者的提交或在整合时保留署名。关闭未采纳的请求时简述理由。接着按下方步骤同步到 Obsidian。

## 回同步与冲突

在「公开」目录执行。先保存并关闭正在编辑的笔记，git status 应干净。未完成的公开修改先在自己的分支提交。私稿只存在本机私人目录。

```sh
git status
git switch main
git pull --ff-only origin main
bash site/build.sh
```

Obsidian 会重新读取文件。若快进失败，停下检查 `git log --oneline --graph --all`，用 `git switch -c reconcile` 保存本地版本，再 `git fetch origin` 和 `git merge origin/main`。逐文件处理冲突标记，保留双方可核实的来源，编号碰撞时给新文换号并同步修改双链和清单。预览后逐个 git add，git commit 并推送该分支发 PR。无法判断时 git merge --abort，勿强推或硬重置。

## 上传仓库和上线分别确认

**当前只在本机使用。** 本地勾选 approved 表明该版本可收录，不会自动上传。若将来决定开通投稿，先审核准备公开的文件和 Git 历史。只上传「公开」目录的合格内容，不上传 Vault、私人资料或本地编辑器。私人仓库只有获准访问的用户可参与。公开仓库的文件、历史和讨论即使网站未发布也能被公众阅读。

### 仓库确认开放后

- 把 main 设为默认分支，启用 Issues。三个表单和 PR 模板需要先进入默认分支。不要给普通读者写入权限。
- 在 GitHub 的分支规则中要求 main 必须通过 PR 合并，禁止直接推送、绕过、删除和强推。要求至少一个批准并在修改后重新审核。如果只有一名维护者，自己发起的 PR 需要另一位合资格的审核者。项目文件无法代替远端保护设置。
- 首次成功运行后可将「投稿检查」中的 review 设为必要检查。默认不设置 ARCHIVE_PUBLISH。此时仅开放仓库投稿，不发布网站。

### 馆主另行确认上线后

在 Settings → Pages 选择 GitHub Actions，限制 github-pages 环境只接收 main。复核实际保护规则，再于 Settings → Secrets and variables → Actions → Variables 创建仓库变量 ARCHIVE_PUBLISH，值设为 true。此后受保护 main 的下一次合并推送才会启动构建。工作流只上传 dist，PR 和 Issue 不会触发 Pages 部署。去掉变量可停止后续发布，已发布的站点需另行下线。

正式构建自动读取 GITHUB_REPOSITORY；本机试填请保留 approved.json 中的 repository 为空。站内相对链接支持项目路径。可在 Pages 添加自定义域名，按提供商配置 DNS，证书签发后开启 Enforce HTTPS。首次上线后核对站址、表单预填、编辑链接及部署日志。

## 可视化外观与留言板

本地 Vault 附带「外观编辑.command」和「外观编辑器/使用指南.md」。编辑器只在本机运行，应用后的主题位于 site/theme.json。构建会把主题转换为 dist/theme.css。公开仓库无需包含编辑器。首页使用三个可排序的文字入口。条目和页脚可通往纠错留言板。未绑定仓库时可以复制试填草稿，不收集、不发送。绑定后使用 GitHub Issue 表单和讨论列表。

时间线也支持 Obsidian 原生的平面属性。文件名为 GL-编号，section 为时间线，date 是事件发生日期，精度按日期自动计算。sources 使用裸网址列表；日期说法与核对记录写在正文。完整 Vault 的「时间线使用入口」包含总表和批量收录说明。

## 可视化内容编辑

本机启动后根路径是内容编辑器，/design 是全站样式和网格。文案在 site/copy.md，新增模块在 site/modules.md，设备位置和素材登记在 site/canvas.json。完整操作见 Vault 中的「网站编辑入口」。已收录报道支持 ## 原文、## 译文一、## 译文二、## 编者注。translation_layout 可选并排或上下。每份译文各自署名。用 Markdown 调整版本顺序，移动整段即可。


## GitHub repository layout

- entries/ — GL archive entries
- events/ — EV event records
- rounds/ — RD game records
- media/ — listed images and hash-verified redacted MP4s
- site/ — site code and configuration
- .github/ — contribution and guarded build workflows

All repository path names are ASCII. Chinese and Korean content and display titles are preserved.
