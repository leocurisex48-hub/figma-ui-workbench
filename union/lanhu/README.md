# 蓝湖布局导入 · Creator 2.4.10

在 union 目录运行 `node build.js`。构建后的面板在 cocos-ui-workbench/runtime/Workbench.html。已安装的其他插件副本不会自动更新。请先保存当前设计，优先在空工程验证。

## 只需要画面或局部切图

1. 在 Chrome 打开 chrome://extensions，开启开发者模式，选择「加载已解压的扩展程序」，指定本目录 union/lanhu。
2. 在 https://lanhuapp.com 打开有使用权限的具体画板，调整缩放让目标区域完整显示。点击扩展按钮，再点「截取可见画面」。仅使用 activeTab，截图只在当前弹窗内存中处理，不读登录凭据，不发送到外部。
3. 第一个框定义画板。直接导出会生成单图。继续在画板内框选时，只保留后续框选的切图，按框选顺序从底向上放置。关闭弹窗会清空选区。
4. 将下载的 .lanhu.json 拖入工作台，或点「导入蓝湖布局」选择它。核对尺寸与层级，按需调整名字，再使用原有生成 Prefab 或 ZIP 流程。

截图使用屏幕像素，包含画面中可见的背景和标注，不保留遮挡部分、原始透明通道或文字语义。首次使用请对照设计尺寸。需要高质量分层时使用下述数据方式。

## 有原始切图和标注

本工作台自定义格式，不能直接粘贴团队链接，也不假定第三方 MCP 返回相同字段。把以下内容存为 Card.lanhu.json，同时选中它和本地 badge.png。拖放仅用于已内嵌 PNG 的单文件。

```json
{
  "name": "Card", "width": 360, "height": 240,
  "coordinates": "relative",
  "layers": [
    {"name":"Info","x":10,"y":20,"w":300,"h":80,"children":[
      {"name":"Badge","x":5,"y":7,"w":32,"h":32,"file":"badge.png"},
      {"name":"Title","x":42,"y":7,"w":180,"h":32,"text":"标题","fontSize":22,"lineHeight":30,"color":"#203253","align":"center"}
    ]}
  ]
}
```

默认 absolute 使用画板左上角坐标，relative 使用父组左上角。尺寸可写 width、height，坐标可写 left、top。opacity 为 0 到 1。图片可用 png 字段内嵌无前缀 Base64。文件总量上限 100 MB。没有后台自动下载、账户配置或项目写入。

## Windows x64 本地构建

在 union 目录使用 Node.js 24 运行 `node build-win.js D:\Build\cocos-ui-workbench`（父目录须存在，输出目录须为新目录）。看到 Windows plugin verified 后，把生成目录复制到测试工程 packages 下，已有同名插件须先核对。仅验证蓝湖普通预制体导入；原 macOS 自动化运行器未移植。请勿提交本地依赖和真实设计稿。
