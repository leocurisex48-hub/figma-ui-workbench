# Cocos UI Workbench 2.2.0-dev.3

[下载预发布安装包及校验文件](https://github.com/leocurisex48-hub/figma-ui-workbench/releases/tag/v2.2.0-dev.3) · [安装、迁移与回退](union/MIGRATION.md) · [合集源码](union/)

适用于 macOS Apple Silicon、Creator 2.4.10 和指定的 Node 24.24.0。解压校验后的安装包，将 cocos-ui-workbench 放到空工程的 packages 下。Figma 开发插件入口为 figma/manifest.json。打开扩展菜单后可导入 PSD 或本机配对 Figma。新版加入自动生成、双页签、增量保护和原生导出层级预览。首次使用先阅读迁移说明。

从源码构建请在仓库根目录执行以下命令。验证环境使用 npm 11.21.3。构建只安装锁定依赖并生成面板。分发时取 union 内的 cocos-ui-workbench 与 figma 两个目录，保留包内隐藏的锁文件。

```sh
cd union
sh build.sh
node test.js
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node ../combined/tests/panel.js ../combined/tests/layout.psd
```

以下是保留的历史版本与使用说明。

# Cocos UI Workbench 1.3 · Figma + PSD

[下载 Creator 2.4.10 安装包](https://github.com/leocurisex48-hub/figma-ui-workbench/raw/refs/heads/main/combined/Cocos-UI-Workbench-1.3.zip) · [使用说明](combined/cocos-ui-workbench/README.md) · [合并版源码](combined/)

解压后将 `cocos-ui-workbench` 文件夹复制到项目的 `packages/` 下，重启 Creator，从「扩展 → Cocos UI Workbench」打开。PSD 可直接拖入，Figma 沿用原配对流程。

开发时在 `combined/` 下执行 `node build.js` 更新面板。macOS 安装 Chrome 后可执行 `bash test.sh` 验证导入和导出。`node tests/borders.js` 检查透明边缘，`node tests/project-image.js 图片路径.png` 需要同目录的 Creator 图片 .meta 文件。

---

# Figma UI Workbench 0.8

双击 Workbench.html，在新版 Chrome 或 Edge 中离线使用。源码检出后可用 Node.js 24 运行 node build.js 生成此文件。本地设计包无需联网或令牌。

## Creator 2.4.10 编辑器插件

1. 保存工程后，将完整包内 creator/figma-ui-workbench 目录复制到游戏项目 packages 下。也可将单独插件 ZIP 解压到 packages。确认 packages/figma-ui-workbench/package.json 存在，不要放入 assets。重启该工程，从扩展菜单打开 Figma UI Workbench。
2. 源码检出后先在仓库根目录运行 node build.js，生成 runtime 目录。发行包已经包含该目录。打开插件时自动启动本机桥接或复用已运行的桥接，不需要浏览器。独立启动器仍可用于网页和 MCP。
3. 在 Figma 开发插件中导入 figma/manifest.json。打开插件后，在 Creator 工作台核对短码并允许。发送单个画框后，点击「新选区」再点「导入选区」。切换设计前先保存设计包，接收新消息不会自动覆盖编辑内容。
4. 导出层级右键菜单支持复制、删除、锁定、显隐、排序和新建空节点。锁定用于保护编辑。隐藏保留节点并导出为 inactive，排除则不导出整棵子树。删除可撤销。支持 Cmd/Ctrl+D 复制、Delete 删除、Enter 重命名、Cmd/Ctrl+Shift+H 隐藏、Cmd/Ctrl+Shift+L 锁定。
5. 点击「生成 Prefab」，选择本项目 assets 内的 Prefab 和图片父目录。两者相同或图片目录留空时使用 名称/textures，否则分别在两个目录内建立同名子目录。新建不会覆盖已有资源。项目目录偏好保存在 local/figma-workbench.json。增量替换必须使用首次导入的目录和名称。
6. 生成后可定位资源、打开 Prefab 或预览到场景 Canvas 和选中父节点。临时实例使用 DontSave，重复预览会替换上一个实例。请先清除预览再关闭插件或切换场景。需要正式节点时从资源管理器拖入。工作台不自动保存场景。
7. 工具栏仍支持 ZIP 和可编辑设计包。网页版优化稿可从「本地桥接」导入。Creator 版与现有 0.7 桥接协议兼容。

## 本地桥接快速开始

1. Windows 安装 Node.js 24，完整解压 ZIP，双击 Start-Bridge.cmd。macOS 双击 Start-Bridge.command。如果解压未保留执行权限，在终端运行 bash Start-Bridge.command。两个启动器均检测 Node.js 24+，启动后打开默认浏览器。源码检出后先运行 node build.js。运行时不需要 npm 安装依赖。
2. 打开 http://127.0.0.1:41739/ 后自动连接。直接打开 Workbench.html 时，点击「本地桥接」，使用启动窗口的插件与工作台配对码，点击连接。
3. 在 Figma 桌面开发插件中重新导入本版 figma/manifest.json，启动「Figma UI Workbench · 本地桥接」。工作台顶部会收到连接请求，核对插件显示的短码后点击允许，也可手工配对。若系统提示本地网络权限，请核对地址为本机 127.0.0.1 后允许。不要输入 Figma 个人访问令牌。
4. 选中一个可见画框，点击「发送当前选区」。可勾选切换选区自动发送，仅作用于单选变化，同一选区改图后需再次发送。插件窗口需保持打开。单次最多 10000 节点、100 MiB 请求体。大页面请选择具体画框。
5. 工作台提示新选区后，先保存未完成的编辑，再点击「本地桥接」→「导入选区」。可以继续优化并导出 ZIP。只有在 Creator 插件内确认导入才会写入工程。
6. 只保留最后一个发送成功的快照，多个插件共用同一份。关闭插件不会删除快照。工作台可清空选区，已载入画布不受影响。Ctrl+C 停止服务，重启后重新配对。端口占用时检查是否已启动。

## 只读 MCP

使用 Streamable HTTP，地址 http://127.0.0.1:41739/mcp 。只支持 JSON 响应，无 SSE 推送。MCP 和界面配对码相互独立。客户端以 Authorization 请求头发送 Bearer 加一个空格及启动窗口生成的 MCP 密钥。只给受信任的客户端接入，调用工具可能把选区文本与图片提供给该客户端使用的模型。请勿把密钥发到聊天、提交到仓库或写在 URL 中。

也可通过系统凭据管理工具向服务和客户端进程注入同一个随机环境变量 FUI_MCP_TOKEN（建议至少 32 个随机字节）。未提供时每次启动生成临时密钥。使用支持此格式的 Codex 客户端时，以下是手动配置示例，需让客户端进程获得同名环境变量。工作台不会改写配置。

```toml
[mcp_servers.figma_ui_workbench]
url = "http://127.0.0.1:41739/mcp"
bearer_token_env_var = "FUI_MCP_TOKEN"
```

- figma_get_selection 读取上次发送的名称、版本、时间与节点数。
- figma_get_layers 使用 offset 和 limit 分页查看层级和坐标，每次最多 100 个。单条文字截取前 1024 字符。多次调用请检查 revision 是否一致。
- figma_get_preview 获取插件提供的缩略图。如预览不可用，仍可读层级。
- ui_analyze 统计节点深度、相同 PNG 复用、文字和按钮。不会测量实际帧率。
- 以上都读取最近发送的 Figma 快照，不读取工作台后续编辑、不控制 Creator、不写文件。

源码测试可运行 node --test tests/bridge.test.js 和 node tests/live-bridge.js。后者模拟 Figma 宿主并实际运行 Chrome、插件 UI 和本机 HTTP 服务；可选设置 FUI_TEST_SDK 指向本地 @modelcontextprotocol/sdk 1.x 包目录以增加真实客户端测试。

## 0.7 增量更新图片

- 首次用 0.7 插件新建导入，保留项目根目录 .fui-sync 内的映射。只使用你信任的工程和设计稿。早期版本没有映射，请另建目录首次导入。原始选区与优化稿建议分别维护。
- 美术改图后，用同一来源发送同一画框。在 Creator 选择原来的目标目录与名称，切换到「仅更新原图片」，点「预览图片变化」。核对清单后再确认。只替换同尺寸 PNG，保留已有 Prefab、节点、事件、UUID 和 .meta。手改冲突、图层丢失、图片增减、尺寸变化、共享图片分化、UUID 改变或映射不符时停止，重新建目录导入。
- 插件以文档名和选区 ID 区分来源，API 链接使用文件 key 与节点 ID。文档改名可能需要重建映射，不要混用同名复制稿。增量更新不会同步布局、文字、材质参数和九宫格。批量写入异常会尝试恢复已替换文件，操作前仍应保留 Git 备份。
- 会话配对不写入磁盘。打开插件后会定时发现服务，服务重启需要重新允许短码。请勿批准不认识的请求。相同服务的所有已配对插件共享最近的快照，MCP 仍使用单独凭证。
- 大图层使用最多四路并发切图、六路解码和列表复用。10000 个节点是数量上限，非任意大小图片都能导入。真实设备性能视图片分辨率和内存而定。

## 编辑导出层级

升级前先在旧页面保存设计包。旧版 .fui.json 可导入，新版保存包（共用图片表、原稿和导出树）请用 0.3 以上版本打开。导入、示例或练习会替换当前设计，切换前请保存。

- 左侧显示导入时的只读快照。插件或 API 已经栅格化的图层不会展开成原始矢量结构。点击原始层可定位仍存在的导出节点或对应合图。
- 右侧选择导出节点，点箭头折叠。拖动单行到目标中部改变父节点，到上缘或下缘排序。保留绝对坐标，遮挡关系可能改变。多选时属性面板只作用于最后激活的一项。
- 按住 Ctrl / Cmd 点选或 Shift 连选同级连续节点，可新建分组。选普通分组可解除。选连续静态图片可合并为 PNG，文字、按钮、排除项受保护。合图根据导入位图生成，可能增加透明区域。使用“层级练习”选择 Star 1 至 Star 3 尝试合并。
- 智能优化列出空组和单子层通用分组，经确认后才应用。业务挂点请保留。不会自动合图或估算真实 DrawCall。撤销、重做保留最近 30 次编辑，随页面关闭清空。还原原稿可恢复导入时的节点和资源。
- 保存设计包保留双树，导出 Prefab 只使用右侧可见层级。再次从链接读取属于重新导入，当前版本不会自动重放编辑规则。

## 从链接导入

打开「导入 Figma 链接」，粘贴 Figma 网页版的 design、file 或 proto 链接。使用有文件访问权限的个人访问令牌，仅需 file_content:read。令牌仅用于 Figma API 请求，关闭弹窗清空。文件链接按页列出，0:1 页面只请求直接子层。大型画框或其他页面链接可勾选「大型画框链接先列子层」。用「展开子层」进入分区或画框，选定具体画框后导入。「返回上层」复用本次打开的目录。连续 120 秒没有进度提示会超时，单次导入仍限 10000 节点、74 MiB 图片。成功会替换当前画布，先保存编辑。支持保存为离线设计包。

链接读取依赖网络、Figma API 配额和切图下载权限。复杂效果可能合并整层，超时或遇到限流可改用小画框或插件方式。测试链接流程使用模拟响应，运行 node --test tests/links.test.js。

## 从离线设计包导入

1. 在 Figma 桌面端通过 Plugins → Development → Import plugin from manifest 选择 figma/manifest.json。选中一个画框运行插件，读取选区并保存 .fui.json。图层名加 [merge] 可强制合并图片，加 [button] 可挂载空按钮。
2. 打开或拖入设计包。点击图层或画面选择节点，可修改名称、文字、字号、按钮和排除项。排除父层会同时排除子层。使用“保存设计包”下载可继续编辑的文件。
3. 导出 ZIP。解压后将整个输出目录连同 .meta 一起放进 Creator 2.4.10 测试工程的 assets。等待导入完成，再将 Prefab 拖入 Canvas。初次建议用随附 IslandReward.zip 验证图片、按钮层级、文字与坐标。
4. 每次生成新 UUID。避免覆盖已有目录，避免重复导入同一份 ZIP。不要在已绑定业务的 Prefab 上直接替换。确认无误后再迁入正式项目。

仅生成静态布局，文字使用系统字体，字体样式和换行可能不同。透明度、遮罩、圆角、旋转、裁剪和复杂特效等可能导致整组转为 PNG，内部文字和按钮不再可编辑。画布以根节点为边界，预览可能裁掉外溢内容。暂不支持自动布局自适应、事件回调、多语言绑定和 Prefab 布局增量更新。单包限 100 MB，最多 10000 个节点。仅使用自己信任的设计文件。

开发验证依次运行 node build.js、node tests/plugin.js、node tests/browser.js、python tests/verify.py。浏览器测试默认使用 Windows Chrome，可用 CHROME 指定路径。浏览器测试会重新生成本地示例 ZIP。插件测试使用模拟选区，真实 Figma 和 Creator 编辑器还需要手工验收。
## 本地发布包

在仓库根目录运行 python release.py。版本取自 creator/figma-ui-workbench/package.json，需保留 IslandReward.zip 示例。两个 ZIP 都通过完整性检查后，自动清理根目录中同系列、版本更低且内容符合清单的未跟踪发布包。仅清理时运行 python release.py --prune-only。
