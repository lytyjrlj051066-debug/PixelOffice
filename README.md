# 像素办公室 · PixelOffice

把 Codex 的主会话和子智能体放在同一间像素办公室里。点一下工位就能看任务、公开进展和本轮结果。看板只读，不代发指令，不调用模型。

**[下载 Windows x64 实时版](https://github.com/lytyjrlj051066-debug/PixelOffice/releases/download/v0.8.1/PixelOffice-v0.8.1-win-x64.zip)** · [下载单文件离线版](https://github.com/lytyjrlj051066-debug/PixelOffice/releases/download/v0.8.1/PixelOffice.html) · [SHA-256 校验值](https://github.com/lytyjrlj051066-debug/PixelOffice/releases/download/v0.8.1/SHA256SUMS.txt) · [更新记录](CHANGELOG.md)

![实时页面中，主管在中间汇总项目进度，四个子会话分别在核对数据、整理图片、校对文稿和检查排版](docs/界面预览.png)

上图来自本版实时页面，使用模拟会话。靠窗的 **M01 主管工位** 留给主会话，A01 到 A04 四个工位留给子会话。第五个子会话进入下一层，同组主管继续显示，统计只算一次。

## 在 Windows 上切换窗口模式

下载实时版 ZIP，按[首次连接和桌面窗口说明](docs/实时连接.md)配置服务并启用 `optional/OfficeDock.exe`。**模式按钮在 Windows 桌面窗口的顶栏**。浏览器和 Codex 内置标签页由各自的宿主管理，没有这条顶栏。

**跟随 Codex** 是默认模式。办公室贴在 Codex 右侧，切到其他应用时隐藏。点「加宽」调整宽度，点「收起」变成像素终端悬浮球。球体固定在 Codex 右边缘，右侧有空位时优先放在窗口外。单击球体或切换聊天可重新展开。

![选中跟随 Codex，右边显示加宽和收起](docs/跟随%20Codex.png)

**自由悬浮** 让办公室独立显示。拖动顶栏中间的手柄移动，拖动边缘或四角缩放。首次悬浮默认置顶，点击「已置顶」可取消。被遮挡时可从 Windows 任务栏找回。下次悬浮会恢复之前的位置、大小和置顶选择。

![选中自由悬浮，中间是拖动手柄，右边可切换置顶和收起](docs/自由悬浮.png)

### 看悬浮球上的人数

两种模式下点「收起」都会显示同一个像素终端。v0.8.1 去掉了 Windows 11 在球体外侧绘制的灰色圆角方框，保留青色圆环、金色人数标牌和状态图标。单击球体即可展开。跟随球随 Codex 移动。自由悬浮球可以独立拖动，切换聊天时保持收起。下图来自 Windows 跟随模式的实际控件，使用模拟数据展示 3 个活跃子智能体，主任务正在进行。

![像素终端左下角是金色双人标牌，右下角是主任务的状态图标](docs/收起悬浮窗.png)

- **左下角看人数**。统计当前 Codex 本地对话里进行中或待确认的子智能体，跨楼层去重，包含嵌套任务。主管、已完成和已中断的子智能体不计入。无人活跃时显示 `0`，数据不可用时显示短横线。超过 99 时显示 `99+`，鼠标悬停可看完整人数。
- **右下角看主任务**。波形表示进行中，感叹号表示待确认，对勾表示完成，叉号表示中断，月亮表示空闲，问号表示状态不明。
- 悬浮球始终跟随当前对话。展开面板里的会话选择和筛选只影响面板。收起后仍可看到人数和状态，不希望在共享屏幕时展示这些信息，可以停止服务，或用「跟随 Codex」模式并切换到其他应用。

从 v0.8.0、v0.7.0、v0.6.0 或 v0.3.2 更新时，请按[升级步骤](docs/实时连接.md)同时更新本机服务、网页和已启用的桌面窗口。

## 先试试离线版

1. 用桌面版 Chrome 或 Edge 打开下载的 `PixelOffice.html`。页面已内嵌图片和程序，无需环境配置。
2. 试用时，把 [office-demo.json](https://raw.githubusercontent.com/lytyjrlj051066-debug/PixelOffice/v0.8.1/examples/office-demo.json) 另存为 JSON 文件，拖到办公室里。也可以在解压的 Windows 包内找到 `examples/office-demo.json`。
3. 点第三个工位查看待确认事项，再打开「交付记录」查看第四个工位的结果。点「管理连接」中的「断开」清空本页数据。
4. 普通 JSON 快照按每层四个工位展示。要看主管工位，请接入包含主会话的 Codex 记录。
5. 查看自己的记录时，点「接入会话」，选择 `.jsonl` 文件或日期文件夹。Windows 常用目录是 `%USERPROFILE%\.codex\sessions`，自定义 `CODEX_HOME` 时改用其下的 `sessions` 目录。

文件夹跟踪需要浏览器支持目录选择，并由你主动授权。页面可见时约每 5 秒检查一次。选择单个文件、多个文件或文件夹快照时只读取一次。刷新页面后需重新选择。

## 按使用场景选版本

| 想做什么 | 需要什么 |
| --- | --- |
| 查看几份记录、筛选工位、回看交付 | 单文件离线版，在浏览器内读取 |
| 自动查看最近任务、全部活跃任务或指定的一组 | 实时版 ZIP，需已有 Node.js 22.13 或更新版本，建议 24。先看[首次配置](docs/实时连接.md) |
| 跟随 Codex 当前聊天 | 实时版和兼容的 Codex 桌面状态文件，多个窗口共用最近选中的本地对话 |
| 跟随 Codex 或自由悬浮 | 可选 Windows x64 桌面窗口，需 .NET Framework 4.8、WebView2 Runtime 和匹配的 WebView2 控件。浏览器模式无需这些组件 |

Windows 实时版也包含离线网页 `dist/像素办公室.html`。包内没有 Node.js、微软运行库或预设账号。首次配置前请确认下载来源，不要运行他人提供的私人验证页。程序不自动安装服务、添加登录启动项或修改系统设置。

## 使用与限制

- 每层四个普通工位，主管另计。选择工位可定位、缩放或查看详情。主子关系可识别时，用「只看本组」聚焦一组会话。在设置里可以只显示子会话。
- 「任务列表」可搜索、筛选和定位。每个会话最多保留最近 16 次交付和本轮 20 条公开消息。一次交付表示该轮回复结束，项目可能仍在继续。
- 工位状态依据日志推断，无法证明后台进程当前仍在运行。超过 15 分钟没有新活动的进行中记录可能标为「待核实」。静态快照不会持续计时。
- 离线目录跟踪会优先查看日期较新的目录，最多查找 35 个含日志的目录，累计 80 个候选日志后停止进入更早目录，再按修改时间取前 80 个文件。旧记录可以单独导入。
- JSON 快照可用数组或包含 `tasks`、`agents` 的对象。单个快照上限为 25 MB，页面最多展示 250 个会话。长消息会截短，超长行、系统审核及不支持的日志可能跳过。
- 实时版只识别已绑定账号的兼容本机记录，无法访问没有落盘的云端聊天。若 Codex 更新后跟随失效，可改选「最近任务」或手动导入。

## 隐私

- 离线版只读取你选中的文件。实时版在本机 `127.0.0.1:17641` 提供接口，读取绑定的日志目录和本地最近选中的聊天、分栏状态。两种模式均不向外部服务上传会话，不加载远程字体或统计程序。点击外部项目链接时，浏览器会正常访问对应网站。
- 界面可能显示任务描述、公开进展、会话名称、工作目录末级名称和结果正文。工具命令、原始工具结果和推理记录不作为展示字段。正文仍可能包含隐私，分享屏幕前请断开。
- 本地浏览器保存显示偏好。实时版另存连接凭据和查看范围。只有点击复制按钮才写入剪贴板。桌面窗口用应用包、窗口位置和前后台状态定位，不截屏，不监听按键。
- `office.local.json`、`open.html`、`dock/window.local.json` 和 `dock-data` 都是私有数据。生成配置后不要再分享或上传整个应用目录。安全恢复、停止和移除方式见[本机连接说明](docs/实时连接.md)。

## 工程和许可

[构建与测试](BUILD.md) · [测试范围](docs/验收记录.md) · [第三方声明](THIRD_PARTY_NOTICES.txt)

本项目独立实现，参考了 [Workroom](https://github.com/mooi218/workroom) 的任务总览和交付跟踪，以及 [Pixel Office](https://github.com/frankshane/pixel-office) 的工位交互。人物和图标由本地 SVG 绘制，办公室底图由图像生成工具制作。第三方声明中的许可适用于相应的上游内容。原创代码和素材尚未指定开源许可证。

PixelOffice is a local, read-only viewer for Codex sessions and subagents. The optional Windows panel follows Codex or floats independently. Collapse either panel to see a gold badge with the active subagent count and a separate icon for the main task. The UI is in Chinese. To try it offline, open the standalone HTML in a desktop Chromium browser and drop the sample JSON onto the room.
