# Workbench 2.4.0-dev.16 公开整理版

仅限 macOS Apple Silicon、Creator 2.4.10。普通导入与生成在编辑器内完成。模板用本机 Node 24.24.0 darwin-arm64，可执行文件 SHA256 必须为 83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37，可通过启动环境 CUI_NODE 指定绝对路径。无需 AI、模型额度、账号密钥或外网。依赖和许可随包。在线链接导入另需网络，离线请用设计包或 PSD。

## Creator 手动更新

本版 Creator 为 2.4.0-dev.16，完整包里的 Figma 为 2.4.0-dev.15。两端可分别安装。新版加入图层检查、定位与重复图片传输优化，修复原生生成后的预览提示。

1. 保存工作台草稿。在「更多 → 帮助 → 检查更新」手动查官方 GitHub Releases。普通生成不会触发更新查询。包含预发布，按版本号比较，忽略草稿。在无网络、限流或未发现可核实安装包时不会显示已是最新。
2. 查看纯文本说明，点击「下载并升级」，再核对系统对话框中的工程和版本。确认后自动复核列表、下载同一版本的 SHA256SUMS 与 Creator 单包，核对 SHA256 及 GitHub 提供的 digest。校验依据来自同一官方仓库，不提供独立签名保证。仅支持当前打包脚本的普通文件 ZIP。请勿在升级时切换项目、退出或操作插件目录。
3. 只替换当前工程 packages/cocos-ui-workbench，配置与资产保留，Figma 不随此操作变化。显示「已安装」时仍运行原版。保存草稿后，待空闲再用 Creator 扩展管理器重新载入本项目插件，或在下次正常打开工程时生效。重新检查运行版本。旧版本首次安装仍按下文手动执行。
4. 原包在用户主目录 Library/Application Support/CocosUIWorkbenchUpdates 下按项目分区保存，具体位置见成功提示。不同卷或路径含不安全链接时会中止。安装失败会尝试恢复；如果出现手动恢复提示，先保留备份并停用该扩展，核对 previous 旁边的 previous.sha256（由 update.js 的 tree 函数计算，包含路径、权限与内容），将现包移出 packages 后把 previous 以 cocos-ui-workbench 名称放回。不要合并新旧文件。突然断电时检查该目录和 install.lock，确认无更新进程再处理。

开发复验在 union 下执行 `sh build.sh`、`node update.test.js`、`node --test scopes.test.js system.test.js`、`node test.js`。升级测试仅操作临时模拟工程，需 Python 3。

## 安装和回退

1. 下载发布页全部附件，在空目录运行 `shasum -a 256 -c SHA256SUMS`。完整包与单目录包二选一解压。Creator 运行版本 2.4.0-dev.16，Figma 2.4.0-dev.15。
2. 保存并关闭目标工程，备份 packages 中的旧插件、local、.fui-sync、assets 和全部 meta。把旧工作台移出 packages，整目录复制 cocos-ui-workbench 到工程 packages，避免叠加安装。仅安装 Creator 时可用仓库首页校验命令。
3. 完整包内的 figma/manifest.json 供 Figma 桌面端从 Plugins → Development → Import plugin from manifest 导入。已登记时关闭桥接插件，备份并整体替换原 figma 目录再运行。只有路径改变才需重新导入。打开 Creator 工作台后核对两端短码再允许配对，默认端口 41739。
4. 在空工程发送一个父画框，核对收稿后点「一键新建」。入口为 `assets/输出名/prefab/dialog/输出名.prefab`，复用组件在包内 prefab/render，图片和脚本分别在 images 与 scripts（按需生成）。搬运时带齐整个目录及同级 .meta，先查同名和 UUID 冲突。旧资产不自动迁移。同名停止，勿删旧输出强行重跑。手调与增量走「更多」里的原生生成流程，先检查变更。
5. 回退时关闭目标工程和桥接插件，把新版移出，恢复旧插件目录及对应配置。新版生成物不会随扩展回退，涉及资产恢复请单独核对备份和后续编辑。

## 可选 AI

普通生成由本地规则和固定代码模板完成。仅完整且未手改的适用系统可用 AI 新建并另取待审草稿，Shift 点击只取草稿。需另备可信的本机依赖，在 ~/.workbench/local-ai-v1/ 放 Qwen3-0.6B Q8_0 的 qwen.gguf 和 llama-b13718/llama-completion 及同版动态库。包内不带模型。无模型请使用普通生成。业务数据、支付和奖励确认由项目接入。
