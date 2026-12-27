# 计算机组成原理 · 练习中心

本目录是计算机组成原理练习项目的根目录，根目录下的 `index.html` 为统一导航页，整理三个练习器的入口。

## 运行

直接用浏览器打开根目录的 `index.html` 即可，无需构建、无需安装依赖，也无需联网。

- 导航页：`index.html`
- 导航页样式：`styles.css`

## 三个练习器

| 模块 | 入口 | 说明 |
| --- | --- | --- |
| 位算 BitLab | `Calculate/index.html` | 乘法与非恢复除法练习：随机 / 自定义算式、C-A-Q 寄存器、操作记录、列复制、HIT / MISS 草稿、Check 与 Show Answer。 |
| 缓存练习 CacheLab | `Cache/index.html` | 直接映射、相连映射、组相连映射：k 轮 × m 行缓存表、拖拽地址块、点击 Pass 表头复制到右列、行头访问顺序草稿、每列 HIT / MISS 草稿、Show Answer 逐轮正确过程。 |
| 浮点表示 FloatLab | `Float/index.html` | IEEE 风格 S-E-M 编码练习：可调 `m` 与指数位数 `x`、随机取数 / 自设十进制有符号浮点数、E 无符号值、Check、Show Answer 正确二进制串、×2 / ÷2 草稿区。 |

每个子目录内都有各自的 `index.html`、`styles.css`、`app.js` 与 `README.md`，可独立打开使用；设置与进度保存在各练习器自己的浏览器本地存储中。

## 项目结构

```text
main/
├── index.html          导航页（当前页）
├── styles.css          导航页样式
├── README.md           项目总说明
├── Calculate/          位算：乘法 / 非恢复除法练习器
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── README.md
├── Cache/              缓存映射练习器
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── README.md
└── Float/              浮点数表示练习器
    ├── index.html
    ├── styles.css
    ├── app.js
    └── README.md
```

## 导航页功能

- 三个练习器以独立卡片展示：编号、模块名称、覆盖内容、功能标签与迷你示意图；点击整张卡片即可进入对应练习器。
- 顶部导航支持跳转到“练习器”与“使用说明”。
- 三个练习器顶部均提供“返回首页”按钮，通过相对路径 `../index.html` 返回本导航页。
- 页面完全静态，适配桌面与移动端，支持键盘焦点与减少动态效果偏好。
