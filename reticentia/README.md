# RETICENTIA

个人项目与手记。使用原生 HTML、CSS 和本地 SVG。在仓库根目录直接打开 `reticentia/index.html` 即可阅读，手机端自动切换到单栏。

## 本地预览

在项目根目录执行以下命令，然后打开 <http://127.0.0.1:8000/>。按 Control + C 停止预览。

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory reticentia
```

## 编辑网站

- 首页与导航位于 `reticentia/index.html`。例如 `href="#projects"` 会定位到同页的 `id="projects"`。
- 配色、字号和手机布局在 `reticentia/assets/site.css`。修改 `--accent` 可以同步改变两页的强调色。
- 新增手记时，复制 `reticentia/journal/first-note.html`，给副本起一个新的短英文文件名。改写标题、摘要、编号、日期和正文，保留首尾的返回链接。
- 将新文链接和摘要放在首页手记区的最前面，同时把首屏链接改成「读最新手记」并指向新文件。原文章路径保持不变。

## 发布与复测

个人站独立放在 `reticentia/` 子目录，保留仓库根目录的学习手记。预览分支不改变现有部署。

本地 Chromium 预览检查了首页 320、390、768 和 1440 像素宽度，以及 390 像素文章视图。已检查三个导航锚点、首屏阅读入口、正文刷新和首尾返回链接。发布后用实际网址复测资源路径，并在 iPhone Safari 上检查阅读和返回。
