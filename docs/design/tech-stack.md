# 技术栈与依赖取舍

引擎不重复实现浏览器已经做好的东西，也不引入会接管树的运行时库。相关：[one-representation.md](one-representation.md)、[windowing.md](windowing.md)、[update-and-fallback.md](update-and-fallback.md)。

## 浏览器已经提供的部分

引擎的输出是 DOM，所以下面这些直接使用浏览器能力，不在引擎里重写：

- 文字排版、断行、双向文字、字体回退、Emoji；
- 输入法、光标、选区；
- 无障碍树、朗读、键盘 Tab 顺序；
- 滚动、滚动条、滚动链；
- flex / grid 布局；
- GPU 合成、动画、过渡。

## 依赖判断标准

借来的东西必须能拔下来：如果一样东西必须长进引擎核心才能用，就说明它不是可替换的依赖，不如自己写。引擎运行时保持零依赖。

## 分层与取舍

| 层                                                  | 决定                         | 理由                                            |
| --------------------------------------------------- | ---------------------------- | ----------------------------------------------- |
| 浏览器（排版、输入、无障碍、合成、动画）            | 必用                         | 规模最大、最成熟的部分                          |
| 响应式（媒体查询、容器查询）                        | 浏览器求值，引擎只回传视口   | 自己算断点会变成第二套布局                      |
| 语言 / 构建（TypeScript，`tsc` 直接输出 ESM）       | 用现成的                     | 浏览器可直接加载，不需要额外打包器              |
| 测试（Vitest、playwright-core 驱动本机浏览器）      | 用现成的                     | 单测用假宿主，端到端用真浏览器                  |
| DOM 增删改、树 / 数据 / 更新语义、kind 到元素的映射 | 自己写                       | 这是产品本身；套 vdom 会多一层翻译              |
| CSS / 主题                                          | 自己维护一小套 CSS 变量      | class 词表需要自己定                            |
| 状态管理                                            | 不引入                       | 状态在数据里；再加一层是两套真相                |
| React / Vue / Svelte                                | 不引入                       | 它们会接管树的所有权                            |
| 虚拟滚动                                            | 用窗口化 `collection.window` | 只支持固定行高，见 [windowing.md](windowing.md) |

## 为什么不用现成的 vdom 库

把树翻译成 vnode 再交给 vdom 库改 DOM，翻译层会长期存在；而树里的 id、kind、绑定关系，vdom 库并不理解。真正难的部分（keyed 重排，用 LIS 只搬该搬的）只有几十行，自己实现比适配便宜。

## 最小依赖

- 运行时：零依赖。
- 开发期：TypeScript、Vitest、ESLint、Prettier、playwright-core 等，只出现在 devDependencies。浏览器端到端测试直接用本机 Edge / Chrome，或由 `NL_BROWSER` 指定浏览器。
- 改依赖前先读 [change-recipes](../../.agents/skills/nlframework-project/references/change-recipes.md)；新依赖必须说明它解决的具体缺口和移除方式。

## 宿主可以后定

引擎是纯 JS，运行在浏览器、WebView、Electron、Tauri 里都一样。如果 SDK 在服务端进程，树和数据要过进程间通道，就要避免频繁搬整棵树——这也是为什么要优先发数据而不是重发树（见 [update-and-fallback.md](update-and-fallback.md)）。
