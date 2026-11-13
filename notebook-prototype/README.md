# VidLens 视频学习笔记本预览

这是新版桌面 Web 学习流程的独立交互原型，预览入口为 `/preview/`。视频、字幕、示意画面、处理进度、AI 回答和推荐均使用预置演示数据。粘贴新链接不会触发真实的视频下载、转写或模型调用。

笔记本和笔记仅保存在当前浏览器的 localStorage 中，不与正式版的匿名会话或处理记录互通。清除站点数据或使用另一浏览器后无法继续这些本地笔记，可以在原型内导出 Markdown。

## 本地运行

```sh
npm ci --prefix notebook-prototype
npm run dev --prefix notebook-prototype
```

打开终端给出的地址并进入 `/preview/`。正式版位于项目的 `frontend/`，两者分别开发。

## 验证与构建

```sh
npm test --prefix notebook-prototype
npm run build --prefix notebook-prototype
```

构建整个前端前，分别安装两个目录的依赖：

```sh
npm ci --prefix frontend
npm ci --prefix notebook-prototype
npm run build --prefix frontend
```

整个前端构建会保留正式版产物，并将原型放到 `frontend/dist/preview/`；原型自身的独立构建产物在 `notebook-prototype/dist/`。原型不连接业务数据库、队列或真实模型接口。
