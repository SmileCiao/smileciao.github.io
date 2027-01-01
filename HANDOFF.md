# HANDOFF · 交接给 ChatGPT

> 用途：把项目现状 + 边界约定一次性交给 ChatGPT（或其他 AI），让它无缝接手后续开发。
> 直接复制下面「交接包」整段发给对方即可。

---

## 交接包（直接复制这段发给 ChatGPT）

```markdown
我在维护一个个人学习手记网站，需要你接手后续开发。先了解现状：

【项目】
- 名字：reticentia 学习手记，无框架无构建
- 托管：两套并行
  - GitHub Pages（纯静态版）：仓库 SmileCiao/smileciao.github.io，地址 https://smileciao.github.io/
  - WorkBuddy 域名（云同步版）：地址 https://study-journal-33396.app.workbuddy.host/（含登录 + 多设备同步）
- 技术：原生 HTML/CSS/JS；数据默认存浏览器 localStorage，云同步版下可选登录后上云

【页面结构】
- index.html 欢迎页（welcome.css/welcome.js）：浅粉甜美风，二次元人物立绘，人物持杖手臂会随鼠标绕肘部 360° 旋转
- gaokao.html 高考主页（styles.css，冷银黑红手稿风）+ 5 个子页：focus/scores/journal/mistakes/dashboard
- coding.html / psychoanalysis.html / finance.html（minimal.css，白底黑字极简风）：各自有「学习计划 / 笔记 / 目标复盘」三栏
- app.js：所有业务逻辑 + localStorage 读写 + 云同步触发点
- cloud.js：云同步模块（邮箱登录 UI + 数据 push/pull/bootstrap），只在 *.app.workbuddy.host 域名下启用，其他域名自动降级为 no-op

【我刚做完的】
- 四个专题已相互独立（顶部交叉导航已删除，进一个专题看不到其他三个）
- 非高考三个专题已换成极简风格
- 已接入云同步：WorkBuddy 云服务 + 一张 journal_states 表（按「用户 × 专题」存整份 JSON 状态，RLS 按用户隔离），邮箱验证码登录，右下角云朵悬浮按钮为入口

【约定】
- 涉及股票/涨跌配色：涨=红，跌=绿（中国习惯）
- 我更喜欢先看「方案对照表 + 明确推荐」，不要只列一堆选项让我自己选
- 三个极简专题现在长得一样，我想给它们各配一个强调色（编程=蓝、精神分析=紫、金融学=绿，具体你建议）

【待办/遗留】
- assets/ref-flower.png 是无用参考图，可删
- 高考错题本还没做「间隔重复」复习算法（当前只存题）
- 成绩页还没做统计图表

【注意】
- 你没法直接读我的本地文件，需要我贴代码/上传文件给你；你给的代码我会自己落地到文件并验证
```

---

## 分工建议（怎么用 ChatGPT 的优势）

| 活儿 | 为什么甩给它 | 具体怎么用 |
|---|---|---|
| 调试 bug / 跑代码验证 | 有 Code Interpreter，能真在沙箱里跑 JS/Python | 把 app.js 贴给它，说「这个函数 XX 场景下结果不对，帮我跑一下找原因」 |
| 联网搜最新资料 | 能实时搜最新的库、API、最佳实践 | 「帮我查现在做 X 的主流做法」 |
| 复杂算法 / 逻辑重构 | 长链推理更强 | 重构、状态管理、边界 case 梳理 |
| 图像 / UI 参考图 | DALL·E 能出图 | 出几版 UI 配色稿、人物立绘风格参考 |
| 代码 review / 讲解 | 能把某段代码讲透、指出隐患 | 让我写的代码给它挑毛病、讲原理 |

**别指望 ChatGPT 的事（留给 Buddy / 自己）：**
- 真的改本地文件、git commit/push、起本地服务器——它只能给代码
- 打开浏览器截图验证「页面到底渲染成啥样了」——它看不到实际页面
- 记住你这个人的偏好、这个项目一路走来的决定——它的记忆是片段

---

## 一句话总结

> 让 ChatGPT 当「军师 + 代码实验室」（深度思考、跑验证、搜资料、出方案），让 Buddy 当「手脚」（落地文件、部署、截图验证）。
