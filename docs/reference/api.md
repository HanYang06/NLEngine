# API 参考

这里的 API 按使用者分。具体签名以 `packages/*/src` 的导出和 `api/*.api.md` 的 API Extractor 报告为准；能力状态与缺口见 [status.md](../status.md)，待办见 [backlog.md](../backlog.md)。

| 文档                                             | 面向                       | 内容                                                               |
| ------------------------------------------------ | -------------------------- | ------------------------------------------------------------------ |
| [engine-api.md](engine-api.md)                   | 应用、宿主实现者、组件作者 | `Engine` 方法、`Host` 端口、`Kind` 接口                            |
| [sdk-api.md](sdk-api.md)                         | 应用、服务端               | `Sdk`、高层应用层（实验）、主题控制器、Python SDK                  |
| [protocol.md](protocol.md)                       | 引擎、SDK、传输层          | 消息、错误码、传输接线                                             |
| [slot.md](slot.md)                               | 写节点样式的人             | `slot` 布局字段                                                    |
| [kinds.md](kinds.md)                             | 加组件的人                 | kind 分层、契约来源、扩展步骤                                      |
| [events.md](events.md)                           | 接事件的人                 | 事件名、载荷、传播                                                 |
| [accessibility.md](accessibility.md)             | 做无障碍的人               | a11y 字段、id 关联、焦点与模态                                     |
| [responsive.md](responsive.md)                   | 做响应式的人               | 断点、视口协议、容器查询                                           |
| [../design/ssr.md](../design/ssr.md)             | 服务端预渲染               | SSR 的边界、`renderToHtml` 与限制                                  |
| [../design/hydration.md](../design/hydration.md) | 服务端预渲染 + 接管 DOM    | `Engine.hydrate`、状态保留、fault/回退与限制                       |
| [static-tree.md](static-tree.md)                 | 构建期静态 tree            | `buildStaticTree`、`serializeTreeDocument`、`validateTreeDocument` |

`npm run check:api` 用 API Extractor 比对 `api/*.api.md` 报告：公共 API 的类型、可选性和函数签名变化都会让它失败；有意修改后运行 `npm run update:api` 并审阅报告差异。
