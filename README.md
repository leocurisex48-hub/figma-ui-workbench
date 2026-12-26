# Cocos UI Workbench 2.4.0-dev.13-r1

## 用 Git 下载工作台

```bash
git clone https://github.com/leocurisex48-hub/figma-ui-workbench.git
```

在终端进入想存放源码的目录执行，下载后会得到 `figma-ui-workbench/`。仓库根目录不能直接当作 Creator 插件放进 `packages`。

- **Figma** 在桌面端选择 Plugins → Development → Import plugin from manifest，打开 `figma-ui-workbench/union/figma/manifest.json`。
- **Creator 2.4.10** 在 Apple Silicon Mac 上按[迁移说明](union/MIGRATION.md)核对 Node.js 24.24.0，然后在刚才的终端执行：

```bash
cd figma-ui-workbench/union && sh build.sh
```

构建成功后，保存并关闭目标工程，将当前目录中的整个 `cocos-ui-workbench` 文件夹复制到目标工程的 `packages/` 下。已有旧版请先备份移出。重开工程后选择 **扩展 → Cocos UI Workbench**。

想直接在工程的 `packages` 目录安装？可用[预构建 ZIP 和校验命令](#下载安装)，无需自行构建。

**[美术画框与交互命名规范](docs/figma-art-guide.zh-CN.md)** · [迁移与回退](union/MIGRATION.md) · 公开整理版，双端运行显示 2.4.0-dev.13。

把 Figma 的一个画框或分层 PSD 变成 Cocos Creator 可复用的界面预制体（Prefab）。可以先整理层级、合并静态图片、检查文字和按钮，再写入工程。第一次建议用空工程试做一个弹窗。

**预发布版** · Creator 2.4.10 · macOS Apple Silicon（arm64）· 指定的 Node.js 24.24.0。其他系统、Intel Mac 和 Creator 3.x 未验证。只用 PSD 可跳过 Figma 端。

[下载安装](#下载安装) · [连接与发送](#连接与发送) · [弹窗示例](#弹窗示例) · [PSD 导入](#psd-导入) · [编辑与模板](#编辑与模板) · [更新与回退](#更新与回退) · [常见问题](#常见问题) · [开发与验证](#开发与验证)

## 整套系统一次生成

把主界面、列表卡片和详情放入一个系统父 Frame，选中最外层发送。详见[美术编排](union/系统编排.md)和[快速使用](union/快速使用.md)。普通一键按局部层级、同名键和明确双态识别交互。无明确目标时请检查提示，业务操作由项目接入。

- **一键新建** 生成入口、卡片、详情、共享资源及交互控制器，不加载模型。示例入口为 `assets/FestivalGiftSystem/prefab/dialog/FestivalGiftSystem.prefab`。已有同名目录会停止。
- **AI 新建并生成脚本草稿** 仅适用于未手改的完整系统。详情动作名与文字一致，限领取或购买。本地模型分类，固定生成器组装 TS，结果框可下载到工程外审查。按 Shift 点击仅取草稿。支付和发奖由项目接入。
- 模型不随包分发。已验证的独立本地目录 `~/.workbench/local-ai-v1/` 下放 Qwen3-0.6B Q8_0 的 `qwen.gguf`、`llama-b13718/llama-completion` 与同版动态库。仅使用自行核验的可信来源。无依赖或语义冲突时 AI 新建停止。普通生成无需配置。

## 下载安装

**备选一：在 packages 中安装 Creator 预构建包**　先保存并关闭目标工程，进入其 `packages` 目录（没有则新建），确认上一级有 project.json，使用 macOS 终端执行下面一行。校验失败或发现旧包会停止。安装前请核对下文 Node 要求，首次使用 Figma 请另取完整包。

```sh
( set -eu; test "${PWD##*/}" = packages && test -f ../project.json || { echo "请进入目标 Creator 项目的 packages 目录"; exit 1; }; for p in cocos-ui-workbench figma-ui-workbench; do if [ -e "$p" ] || [ -L "$p" ]; then echo "已存在 ${p}，请先备份移出"; exit 1; fi; done; if find . -mindepth 2 -maxdepth 2 -name package.json -exec grep -El '"name"[[:space:]]*:[[:space:]]*"(cocos|figma)-ui-workbench"' {} + | grep -q .; then echo "发现同名扩展，请先移出"; exit 1; fi; d=$(mktemp -d); trap 'rm -rf "$d"' EXIT; curl -fLsS https://github.com/leocurisex48-hub/figma-ui-workbench/releases/download/v2.4.0-dev.13-r1/Creator-2.4.0-dev.13-r1.zip -o "$d/c.zip"; echo "5e04cd5e3fd54705e6bfbd4378eb2440a01a1d93c0974f7cd6024772681356a5  $d/c.zip" | shasum -a 256 -c -; unzip -q "$d/c.zip" -d "$d"; mkdir cocos-ui-workbench; ditto "$d/cocos-ui-workbench" cocos-ui-workbench; echo "已安装 2.4.0-dev.13-r1（运行显示 dev.13）" )
```

**备选二：下载双端完整 ZIP**

1. 到 [发布页](https://github.com/leocurisex48-hub/figma-ui-workbench/releases/tag/v2.4.0-dev.13-r1) 的 Assets 下载 **Workbench-2.4.0-dev.13-r1-public.zip**、**MIGRATION.md** 和 **SHA256SUMS**，放在同一个空目录。GitHub 自动提供的 Source code 需要自行构建。
2. 在该目录打开终端，执行 `shasum -a 256 -c SHA256SUMS`。请同时下载发布页其余附件，所有校验项都应显示 OK。解压后确认能找到 `cocos-ui-workbench/package.json` 和 `figma/manifest.json`。把解压目录放在长期保留的位置。
3. 按[迁移说明](union/MIGRATION.md)核对 Node 可执行文件。可用 `node -v` 和 `shasum -a 256 "$(command -v node)"` 检查版本和摘要。版本相同也要匹配摘要。若 Creator 找不到它，在启动 Creator 的环境中将 `CUI_NODE` 指向该可执行文件的绝对路径。
4. **Creator 端**。保存并关闭目标工程，把整个 `cocos-ui-workbench` 复制到该工程的 `packages` 下，缺目录可新建。确认路径为 `工程/packages/cocos-ui-workbench/package.json`。打开工程，从 **扩展 → Cocos UI Workbench** 进入。确认「一键新建」可见，低频操作在「更多」。
5. **Figma 桌面端**。打开设计文件，在主菜单选 **Plugins → Development → Import plugin from manifest…**（插件 → 开发 → 从清单导入插件），选择解压的 `figma/manifest.json`。再到 Plugins → Development 找到 **Figma UI Workbench · 本地桥接** 并运行。确认「发送当前选区」可见。

## 连接与发送

| 步骤 | 操作 | 成功标志 |
| --- | --- | --- |
| 选画框 | 在 Figma 左侧图层树单击一个 Frame，确认子层都在它下面。保持插件打开 | 只有目标画框被选中，没有多选同级图层 |
| 配对 | 保持目标 Creator 工作台打开，它会启动本机桥接。若插件先显示等待，稍候核对两端短码，只在工作台点与插件一致的「允许」 | 插件显示「已连接 · 仅本机」，发送按钮可用 |
| 手动发送 | 点「发送当前选区」，等待导出结束，期间不要换选区 | 插件显示「已发送」、名称和层数 |
| 自动发送 | 可选，勾选「切换选区自动发送」，再单选另一个画框，停留等待。只改内容时请手动重发 | 成功消息变为新画框名称。结束后取消勾选 |
| 接收 | 核对自动接收的名称和层级，有未保存编辑时优先备份再确认导入 | 此时尚未写入工程 |

正常配对无需 Figma 个人令牌，也无需另开 Start-Bridge。只有需要接受本机请求时才勾选「允许本机配对端请求当前选区」。桥接只保留最近一次发送，连续处理多个画框要逐个导入保存。

**离线传递**。在 Figma 插件展开「选项与离线导出」，点「读取选区」，出现「可保存设计包」后点「保存设计包」，确认取得 `selection.fui.json`。在 Creator 工作台点「打开设计包」选择它，检查根名称与画面。此路径无需桥接配对。设计包可能含图片和文字，请仅交给获授权的人。

## 弹窗示例

1. 在自己的 Figma 练习文件建一个名为 `Welcome` 的 Frame，放一张背景、一行标题和一个名为 `[button] Continue` 的按钮组。把永不单独变化的装饰放进 `[merge] Stars` 组。不要把标题或按钮放进合图组。
2. 单选 Welcome，按上表发送并导入。确认装饰合成一张图，标题和按钮仍可独立选择。检查按钮组件，按需在右侧调整文字。业务点击逻辑需在 Creator 自行绑定。
3. 如需自定路径，从「更多」进入原生生成，选「新建资源，不覆盖」，预制体名称填 `Welcome`，Prefab 目录选 `assets/FigmaImport`，图片目录留空，点「生成」。首次使用空目录，已有同名资源就换名。
4. 选择「定位资源」，检查 `assets/FigmaImport/Welcome/Welcome.prefab` 和同目录下的 `textures`。用「打开 Prefab」核对层级和图片引用。要看摆放效果，用「预览」选「当前 Canvas」或「选中节点下」。
5. 临时实例检查完点「清除预览」。正式使用时从资源管理器把 Prefab 拖入场景并自行保存。工作台不会自动保存场景。

## PSD 导入

点「导入 PSD」，选择 RGB 8 位分层文件，核对文件名后点「导入工作台」。看到「PSD 已载入」后检查提示和画布。首次建议保留图层范围，按需开启「裁去透明边缘」并检查边缘位置。

- 默认排除隐藏组及其子层。要在运行时显示它们，勾选「导出隐藏层并保持未激活」。原生比较计数包含根节点，导入提示不含根，排除父组会连同后代一起扣除。
- 文字默认生成可编辑 Label。缺字体或复杂样式可选「文字使用图片」。按钮前缀识别可关。复杂混合与特效建议先在副本中栅格化。
- 单文件上限 512 MB，解码像素预算约 4800 万。超限时拆分设计。透明源图先检查源文件，不要靠切换裁边强行更新。

## 编辑与模板

- **普通编辑**。在树中选节点，右键整理层级、锁定或隐藏。拖动画布控制点调整大小，Shift 等比，Option 临时取消吸附，Esc 取消拖动。「撤销」「重做」用于草稿。隐藏导出为未激活，排除会跳过整棵子树。
- **合并切图**。多选同一父级下连续的静态装饰，点「合并切图」，核对遮挡顺序。文字、动态图片、动画入口和交互热区应独立保留。误合并可撤销。先保存设计包再尝试「智能优化」。
- **Label**。右侧检查文本、字号、行高、颜色和对齐。需要近似转换栅格文字时，发送前勾选「附带栅格文字内容和样式」，仅向可信端发送。该选项只附带信息，不保证转换。缺元数据可继续保图，字体、阴影和渐变需人工核对。
- **模板与 Tabs**。在「生成 Prefab」里打开「可选模板与合图」，比较层级并检查保护和初选。系统页签按美术编排命名，普通双色按钮不会仅因颜色转为页签。

## 更新与回退


**更新插件**。保存场景并关闭对应工程，备份旧插件、local 配置、`.fui-sync`、资产和配套 meta。移出旧包，再整目录安装新版，避免混装。请同步更新 Figma 端。关闭插件，备份旧目录，替换原导入位置的完整 figma 目录并重新运行。路径改变时重新导入清单。核对菜单、配对和练习稿后再使用正式工程。

**适用范围**　「一键新建」按每组一个新目录输出，不能对新包直接套用旧路径增量。旧版原生输出继续使用原路径及原映射做增量。不要移动原件、删除保护文件或用新建覆盖。

**仅换图**。原生输出使用同一份设计、稳定图层 ID、原目录和原名称。在「生成 Prefab」选「仅更新同尺寸图片，保留 UUID」→「检查变更」，逐张核对后才点「确认替换」。这不会同步布局、文字和组件。缺旧快照、ID 缺失或重复、临时 ID、透明或无法解码的图片、共享图分化及手绑冲突都可能阻止更新。保留原资源，修复来源或改用新目录。模板产物请新建。

**回退**。关闭工程，单独保留新产物，移出新版并恢复匹配的旧插件及配置。如需恢复资源，先核对后续编辑，再成套恢复备份资产、meta 和映射。重开检查 UUID 与引用。工作台撤销不能回滚磁盘替换。

## 常见问题

| 现象 | 排查 |
| --- | --- |
| 找不到菜单 | 核对目标工程、目录嵌套和 package.json，检查 Creator 控制台。安装包无需另跑 npm |
| 等待桥接或配对失效 | 确认两端在同一台电脑，允许本机网络访问。41739 被占用时新版拒绝复用，请先辨认所属工程，勿接管陌生服务。重启后重新核对短码 |
| 发错选区或超时 | 关掉自动发送，单选小画框重试。超过 100 MB 或 10000 层请拆分，也可先用离线包定位连接问题 |
| 资源库刷新超时 | 先查磁盘和资源管理器，已有文件不要重复生成。确认缺失后再处理 |
| Node 或依赖校验失败 | 对照迁移说明核验可执行文件及完整解压目录，保留隐藏文件，不跳过校验 |

## 开发与验证

公开测试覆盖发送端模拟宿主、中文键配页、热区冲突、控制器生成与重复写入保护，并单独测试原生增量。测试不会启动真实 Figma 或 Creator。

面板可独立运行。原生导出、规则优化和模板无需 AI。需要可选 AI 辅助时，由自己信任的外部客户端调用工具，先审查数据范围。下文旧版只读 MCP 与新版 Bot 写入接口权限不同。

Bot 在 Node 中使用 `require('./cocos-ui-workbench/automation').create({project,snapshot})` 获取同步调用函数（从 union 目录运行）。先用 `{op:'preview',config:{mode:'native'}}` 预览，再用相同配置及 `op:'generate'`、新名称 name、请求键 key 和预览返回的 token 生成。增量先 changes 再 apply，传完整旧快照 before。超时先核对结果目录，不要直接重复提交。

已验证隔离 Creator 2.4.10 命令行构建、网页引擎、隐藏层两态及可见多层样例。面板测试使用真实 HTML 和 Worker，模拟 Creator IPC 宿主。实时 Figma 与桌面 Creator 全流程仍待联验。上面的 Welcome 是练习步骤。

从源码构建请在仓库根目录执行以下命令。验证环境使用 npm 11.21.3。构建只安装锁定依赖并生成面板。分发时取 union 内的 cocos-ui-workbench 与 figma 两个目录，保留包内隐藏的锁文件。

```sh
cd union
sh build.sh
node test.js
node --test system.test.js scopes.test.js
python3 package.py ../../workbench-dist
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node ../combined/tests/panel.js ../combined/tests/layout.psd
```

<details>
<summary>历史版本 1.3 与 0.8 开发说明（独立启动器、旧目录和端口策略仅适用于旧版）</summary>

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

</details>
