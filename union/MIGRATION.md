# Workbench 2.4.0-dev.13-r1 公开整理版

仅限 macOS Apple Silicon、Creator 2.4.10。普通导入与生成在编辑器内完成。模板用本机 Node 24.24.0 darwin-arm64，可执行文件 SHA256 必须为 83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37，可通过启动环境 CUI_NODE 指定绝对路径。无需 AI、模型额度、账号密钥或外网。依赖和许可随包。在线链接导入另需网络，离线请用设计包或 PSD。

## 安装和回退

1. 下载发布页全部附件，在空目录运行 `shasum -a 256 -c SHA256SUMS`。完整包与单目录包二选一解压。r1 包含 Figma 发送端语法兼容修正，双端运行版本显示 2.4.0-dev.13。
2. 保存并关闭目标工程，备份 packages 中的旧插件、local、.fui-sync、assets 和全部 meta。把旧工作台移出 packages，整目录复制 cocos-ui-workbench 到工程 packages，避免叠加安装。仅安装 Creator 时可用仓库首页校验命令。
3. 完整包内的 figma/manifest.json 供 Figma 桌面端从 Plugins → Development → Import plugin from manifest 导入。已登记时关闭桥接插件，备份并整体替换原 figma 目录再运行。只有路径改变才需重新导入。打开 Creator 工作台后核对两端短码再允许配对，默认端口 41739。
4. 在空工程发送一个父画框，核对收稿后点「一键新建」。入口为 `assets/输出名/prefab/dialog/输出名.prefab`，复用组件在包内 prefab/render，图片和脚本分别在 images 与 scripts（按需生成）。搬运时带齐整个目录及同级 .meta，先查同名和 UUID 冲突。旧资产不自动迁移。同名停止，勿删旧输出强行重跑。手调与增量走「更多」里的原生生成流程，先检查变更。
5. 回退时关闭目标工程和桥接插件，把新版移出，恢复旧插件目录及对应配置。新版生成物不会随扩展回退，涉及资产恢复请单独核对备份和后续编辑。

## 可选 AI

普通生成由本地规则和固定代码模板完成。仅完整且未手改的适用系统可用 AI 新建并另取待审草稿，Shift 点击只取草稿。需另备可信的本机依赖，在 ~/.workbench/local-ai-v1/ 放 Qwen3-0.6B Q8_0 的 qwen.gguf 和 llama-b13718/llama-completion 及同版动态库。包内不带模型。无模型请使用普通生成。业务数据、支付和奖励确认由项目接入。
