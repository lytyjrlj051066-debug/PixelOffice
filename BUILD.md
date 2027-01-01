# 构建与测试

在源码根目录执行。下载的 Windows 发行 ZIP 仅含运行文件和说明，重新构建请使用 [v0.10.0 源码](https://github.com/lytyjrlj051066-debug/PixelOffice/tree/v0.10.0)。

## 单文件网页和本机服务

使用 Node.js 22.13 或更新版本，建议 24。构建器和本机服务只使用 Node 标准库。网页中的背景、图标、样式、解析器、说明和声明均来自仓库本身。下面的命令不会下载依赖。

```sh
node build.cjs
node tests/floors.test.cjs
node tests/reader.test.cjs
node tests/live.test.cjs
node tests/desktop.test.cjs
node tests/orb.test.cjs
node tests/portable.test.cjs
```

`build.cjs` 将生成或更新 `dist/像素办公室.html`。离线使用时可改名为 `PixelOffice.html`，实时服务则依赖原目录层次和中文文件名。双击离线网页，把 `examples/office-demo.json` 拖入页面，即可在没有个人会话的情况下查看四个工位。

主程序及数据范围见[实时连接说明](docs/实时连接.md)。配置程序会生成含私人密钥的文件，请在单独的非公开应用目录内配置。

## 浏览器回归

需要已有的 Playwright、Chrome 或 Edge。脚本不会自动下载浏览器。Playwright 可由现有 `node_modules` 或 `NODE_PATH` 提供。将 `BROWSER_EXE` 设为要用的浏览器可执行文件路径。未指定时使用 Playwright 已有的 Chromium。

```sh
node tests/browser.test.cjs
node tests/appearance.test.cjs
node tests/edge-picker.test.cjs
node tests/live-browser.test.cjs
node tests/follow-browser.test.cjs
node tests/supervisor.test.cjs
```

- 测试运行在独立无界面实例中。`OFFICE_HTML` 可指定待验证的单文件成品。未设置时读取构建目录中的 HTML。
- 可选的 `OFFICE_PREVIEW` 指向已创建的截图目录。`tests/browser.test.cjs` 会生成 `demo-1440.png`，截图展示虚构花店项目。`tests/supervisor.test.cjs` 会生成模拟主子会话截图 `supervisor-demo-1440.png`。其他实时测试截图可能显示短期配对编号，不能直接发布。
- `tests/appearance.test.cjs` 检查布局、混搭、预览与偏好读写。`tests/edge-picker.test.cjs` 检查左右预览、八款造型、取消与应用、写入失败提示和浏览器预览。以上两个测试分别生成 `look-editor.png` 与 `edge-default.png` 供文档选用。
- 测试使用临时目录、模拟会话和随机本机端口。不会尝试自动批准正在运行的个人面板。文件夹测试使用模拟目录句柄，不会弹出系统文件选择器。

## Windows x64 桌面窗口

需要 .NET Framework 4.8、Microsoft Edge WebView2 Runtime，以及有权使用的 `Microsoft.Web.WebView2.Core.dll`、`Microsoft.Web.WebView2.WinForms.dll` 和 x64 `WebView2Loader.dll`。不分发微软运行库或 DLL。验证版本见[验收记录](docs/验收记录.md)。

```powershell
& .\dock\build.ps1
& .\tests\window.test.ps1
& .\tests\host.test.ps1
node tests/dock.test.cjs
node tests/floating.test.cjs
node tests/edge-bridge.test.cjs
```

构建脚本默认从 Program Files 下的 Microsoft Office Power Query 组件目录读取引用。使用另一个可信本地目录时，请在当前 PowerShell 进程中执行以下命令。构建和控件测试使用 `-ComponentRoot`，窗口运行时读取 `PIXEL_OFFICE_WEBVIEW2`。

```powershell
$componentRoot = (Read-Host '请输入本机 WebView2 组件目录').Trim('"')
$env:PIXEL_OFFICE_WEBVIEW2 = $componentRoot
& .\dock\build.ps1 -ComponentRoot $componentRoot
& .\tests\window.test.ps1 -ComponentRoot $componentRoot
& .\tests\host.test.ps1
node tests/dock.test.cjs
node tests/floating.test.cjs
node tests/edge-bridge.test.cjs
```

构建输出为 `dock/OfficeDock.exe`，不会自动部署。请在独立的源码副本中运行测试，避免读写日常使用的程序目录。WebView2 测试会在工程目录下创建独立的 `dock-data` 缓存。没有匹配组件时可只构建离线网页和浏览器版服务。

- `window.test.ps1` 在临时目录中编译隐藏窗体测试，检查窗口按钮、偏好读写、缩放、停靠位置、绘制和点击范围。支持读取系统圆角设置时，还会检查收起、展开和重建窗口句柄前后的属性。导出的控件位图不包含 Windows 绘制的边框，最终外观需在桌面上复核。
- 设置 `OFFICE_PREVIEW` 后可导出顶栏、圆球与八款贴边造型的左右预览。`follow-tab-144.png` 和 `edge-bay-right.png` 分别对应 README 中的跟随圆球与右侧机甲停靠舱。关闭自动贴边后，同一组模拟数据下，两种模式的圆球图像和透明区域应当一致。
- `host.test.ps1` 需要 64 位 PowerShell。测试线程在独立的临时 Windows 桌面上创建模拟主窗口、托盘面板和菜单，检查跟随窗口是否会让位并恢复。测试不切换用户桌面。系统禁止创建独立桌面时，此项测试会停止并报错。
- `orb.test.cjs` 用模拟记录验证计数与对话切换。`dock.test.cjs` 和 `floating.test.cjs` 用隐藏窗口、匿名管道和本机随机端口验证模式切换、拖动、收起、计数与重连。`edge-bridge.test.cjs` 在真实 WebView2 中操作合成测试页，确认读取默认值、取消、应用、保存回执和实际停靠尺寸。
- 将 `OFFICE_TEST_COLD` 设为 `1`，可额外检查隐藏约 65 秒后网页释放和恢复配对。悬浮测试会依次检查两种模式下网页释放后的人数更新，每种模式约需等待 65 秒。

## 打包

在干净的 Windows 源码副本中完成以上构建和测试，然后在 PowerShell 中执行。

```powershell
& .\package.ps1
```

脚本在 `artifacts` 下生成 `PixelOffice.html`、带版本号的 Windows x64 ZIP 和 `SHA256SUMS.txt`。可以用 `-OutputDirectory` 指定新的输出目录。已有同名文件时脚本会退出，避免覆盖历史版本。

打包使用逐项列出的文件。包含本机服务、网页、说明、虚构示例、第三方声明和可选的自编桌面窗口。个人配置、授权页、浏览器缓存、Git 目录、测试输出、微软 DLL、日志与数据库不在清单内。每次发布前仍应复核源码和 ZIP 内容，并在全新解压目录内重测成品。

## 工程目录

- `src` 保存页面、样式、交互和日志解析逻辑。`assets/room.png` 是 1536 × 1024 背景，工位坐标位于 `src/seats.js`。`src/floors.js` 管理分层和键盘定位，`src/supervisor.js` 绘制主管桌。
- `src/appearance.js` 管理八款布局和每款保存的搭配。修改顶栏配色时，同步检查 `dock/WindowBar.cs` 的原生绘制效果。`src/edge-art.js` 提供造型预览，`src/edge-picker.js` 与 `src/edge-picker.css` 管理贴边设置页面。
- `bridge` 负责账号筛选、本机接口、桌面状态读取、首次配置和 Windows 可选入口。
- `dock/FloatingWindow.cs` 管理窗口模式与拖动，`dock/AgentOrb.cs` 绘制圆球，`dock/EdgeArt.cs` 绘制贴边造型和点击轮廓。调整造型时请核对网页预览和窗口实际尺寸。`dock/WindowSettings.cs` 中的造型编号用于读取旧偏好，请保留已有顺序。
- `tests` 保存合成记录和回归测试。
- `docs` 保存本版测试范围、真实界面截图、实时连接说明和场景提示词。`examples` 保存可直接导入的演示 JSON。
