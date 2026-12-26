# Cocos UI Workbench 2.2.0-dev.3 迁移与回退

这是 macOS Apple Silicon 上的 Creator 2.4.10 预发布版。使用 Node 24.24.0 darwin-arm64，校验的是可执行文件，SHA256 为 `83f766c7d54f39f0f8f99bf6ae4364c1db505399c2fb270155d3d975d2789c37`。可在启动编辑器前设置 CUI_NODE 为该文件绝对路径。不要跳过校验。其他平台沿用相应旧版本。

1. 下载同一发布页的 ZIP、本说明及 SHA256SUMS，放到空目录，执行 `shasum -a 256 -c SHA256SUMS`。不要在现有插件目录上直接解压。
2. 先在空工程验证。保存场景，关闭对应工程，备份旧插件、local 下对应配置、.fui-sync 和资产及其 meta，记录校验值。映射和快照可能含原图，留在本机。确认 41739 空闲，避免另一个项目的桥接收到数据。
3. 将解压出的 cocos-ui-workbench 整个目录放入工程 packages。仅保留一个生效版本。从扩展菜单打开 Cocos UI Workbench。Figma 开发插件导入 figma/manifest.json，已有兼容的 1.2 端可继续使用。只在本机配对，不分享配对信息。PSD 直接在面板导入 RGB 8 位分层文件。
4. 先预览，再导出到新目录。原生预览含根节点，默认跳过隐藏组及后代，勾选导出隐藏层可保留未激活层。双页签预设依赖特定节点 ID，其他设计请自行配置。缺少完整旧快照、ID 不可靠、透明或无法验证的图像请新建，勿强制增量。超时先核查目录和映射。
5. 回退时保存并关闭工程，移出新版，按清单恢复旧插件及匹配配置。保留新增产物副本，核对 UUID、映射和资产是否配套，勿覆盖迁移后的用户修改。重载后验证资源引用。

## 验证边界

隔离 Creator 2.4.10 命令行构建和网页引擎覆盖隐藏组默认 8→6、保留 8→8 及可见多层裁边开关。面板测试运行真实 HTML 和 Worker，Creator IPC 宿主为模拟。桥接回放不能替代实时 Figma 与桌面编辑器联验，本版本未完成该项。字体、渐变和复杂 PSD 效果可能有差异。

## 依赖

随包保留 ag-psd、base64-js、pako 的 MIT 声明，见 vendor。pngjs 7.0.0、@napi-rs/canvas 0.1.80 及同版 macOS ARM64 绑定采用 MIT，见 npm 包及随附许可。JS 加载器限定使用包内绑定。原生二进制沿用 npm 发行件，未自行编译。相关上游见 [canvas](https://github.com/Brooooooklyn/canvas) 与 [Skia](https://skia.googlesource.com/skia/+/main/LICENSE)。
