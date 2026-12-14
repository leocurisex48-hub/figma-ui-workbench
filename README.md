# Figma UI Workbench 0.1

双击 Workbench.html，在新版 Chrome 或 Edge 中离线使用。源码检出后可用 Node.js 24 运行 node build.js 生成此文件。无需 npm、令牌或本地服务。

1. 在 Figma 桌面端通过 Plugins → Development → Import plugin from manifest 选择 figma/manifest.json。选中一个画框运行插件，读取选区并保存 .fui.json。图层名加 [merge] 可强制合并图片，加 [button] 可挂载空按钮。
2. 打开或拖入设计包。点击图层或画面选择节点，可修改名称、文字、字号、按钮和排除项。排除父层会同时排除子层。使用“保存设计包”下载可继续编辑的文件。
3. 导出 ZIP。解压后将整个输出目录连同 .meta 一起放进 Creator 2.4.10 测试工程的 assets。等待导入完成，再将 Prefab 拖入 Canvas。初次建议用随附 IslandReward.zip 验证图片、按钮层级、文字与坐标。
4. 每次生成新 UUID。避免覆盖已有目录，避免重复导入同一份 ZIP。不要在已绑定业务的 Prefab 上直接替换。确认无误后再迁入正式项目。

仅生成静态布局，文字使用系统字体，字体样式和换行可能不同。透明度、遮罩、圆角、旋转、裁剪和复杂特效等可能导致整组转为 PNG，内部文字和按钮不再可编辑。画布以根节点为边界，预览可能裁掉外溢内容。暂不支持自动布局自适应、事件回调、多语言绑定和增量更新。单包限 100 MB，最多 2000 个节点。仅使用自己信任的设计文件。

开发验证依次运行 node build.js、node tests/plugin.js、node tests/browser.js、python tests/verify.py。浏览器测试默认使用 Windows Chrome，可用 CHROME 指定路径。浏览器测试会重新生成本地示例 ZIP。插件测试使用模拟选区，真实 Figma 和 Creator 编辑器还需要手工验收。