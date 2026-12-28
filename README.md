# WorkSpace · 手机端

一个纯网页 PWA（应用名 **WorkSpace**），用来在手机上直接读写私有仓库 `comperw/WorkSpace` 里的 `workspace.json`。

- 页面地址：`https://comperw.github.io/studio-workbench-mobile/`
- 手机打开后点「添加到主屏幕」即可像 App 一样使用。
- 首次打开需要粘贴一个 GitHub Fine-grained Token（只授权 `comperw/WorkSpace` 的 **Contents: Read and write**）。
- Token 只保存在这台手机的浏览器本地；真实工作台数据在私有仓库 `comperw/WorkSpace`，**不在这个公开仓库里**。
- 这个仓库只存放手机端页面代码（HTML / CSS / JS / 图标）。

## 文件

- `index.html`、`styles.css`、`standalone.css`：手机界面
- `gh-adapter.js`：把页面请求转成 GitHub Contents API 读写，并在手机端做三方合并、离线缓存
- `app.js`：沿用了电脑端工作台的前端逻辑，针对独立版做了少量文案和入口调整
- `manifest.webmanifest`、`sw.js`：PWA 安装和离线外壳缓存
- `icons/`：PWA 图标
- `.github/workflows/deploy.yml`：推送后自动发布到 GitHub Pages

## 说明

- v1.3.2：今日疑难在手机窄屏上把「卡在哪」和「下一步」分成两行显示，不再把词拆开；补齐公开仓库里的 v1.10 样式与详情结构。
- v1.3.1：手机端应用名改为 **WorkSpace**（主屏幕图标名、页面标题、顶部品牌名、GitHub 连接页品牌名）；只改手机端显示，不改 `workspace.json` 里的工作台名称，电脑端不受影响。
- v1.3.0（应用逻辑 v1.10.0）：待办支持一层子任务分支（父子联动完成、子任务继承父项项目与日期、可一键展开/收起）；今日主页右栏新增「今日疑难」卡点清单，可快速记录、补充卡在哪/下一步、勾选解决、一键转今日待办；这些数据随 `workspace.json` 一起同步与合并。
- 目标板块：年度 / 季度 / 月度 / 周目标四层管理，支持关键结果自动算进度或手动拖进度；今日主页顶部显示「我的目标」并可切换四层，目标数据随 workspace.json 一起同步与合并。
- 草稿箱和文案灵感按项目归档：可按项目筛选、在编辑器里修改所属项目，并支持两个板块双向互转（项目和照片一起带过去）。
- 草稿 / 文案 / 发布记录里的照片会压缩后存进 `workspace.json`，跟随数据一起同步。
- 素材库的本地大文件、打开电脑本地文件、知夏和 AI 美化仍只在电脑端工作台使用。
- 支持离线打开上次缓存的数据；恢复网络后自动补传。
