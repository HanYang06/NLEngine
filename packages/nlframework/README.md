# @hanyang06/nlframework

NLFramework 的聚合安装入口。安装这一个包，就带上五个运行时包：`@hanyang06/protocol`、`@hanyang06/engine`、`@hanyang06/components-basic`、`@hanyang06/theme`、`@hanyang06/sdk`。

## 装

```bash
npm i @hanyang06/nlframework
```

## 用

```ts
import "@hanyang06/nlframework/styles.css";
import "@hanyang06/nlframework/themes/light.css";
import { bindEvents, DomHost, Engine, Sdk, basicKinds } from "@hanyang06/nlframework";
```

根入口重导出 `engine`、`components-basic`、`theme` 的完整 API 和最常用的 `Sdk`；`sdk` 与 `protocol` 命名空间提供完整导出。每个包装包也可以单独导入：

```ts
import * as engine from "@hanyang06/nlframework/engine";
import * as sdk from "@hanyang06/nlframework/sdk";
import * as protocol from "@hanyang06/nlframework/protocol";
import * as theme from "@hanyang06/nlframework/theme";
import * as basic from "@hanyang06/nlframework/components-basic";
```

`@hanyang06/nlframework/engine`、`/sdk`、`/protocol`、`/theme`、`/components-basic` 分别镜像原包的完整导出（解决 `Handle` 这类同名冲突）；另有独立的可选子路径 `@hanyang06/nlframework/ssr` 做服务端预渲染，不进入浏览器根入口。原五个包仍可单独安装，依赖方向不变；聚合包只是多声明了一层指向它们的依赖。

样式入口：`@hanyang06/nlframework/styles.css` 合并 engine / components-basic / SDK 的基础样式；`@hanyang06/nlframework/themes/light.css` 与 `@hanyang06/nlframework/themes/dark.css` 是两套主题的入口。

版本与其余 NLFramework 包 lockstep；许可见 `LICENSE`。

## SSR（可选）

服务端预渲染用独立的可选子路径，不进入浏览器根入口：

```ts
import { renderToHtml } from "@hanyang06/nlframework/ssr";
import { basicKinds } from "@hanyang06/nlframework/components-basic";
const fragment = renderToHtml(doc, { kinds: basicKinds });
```

`renderToHtml(doc, { kinds?, newId? })` 用同一个 Engine 和 `ServerHost` 渲染 `TreeDocument`，再把输出结构序列化成 HTML 片段；发生校验 / 运行时 fault 会抛 `SsrRenderError`。它不管理 `<head>`、样式表或路由，也不做 hydration：脚本到达后按普通 `install` 清掉服务端 DOM、重建同一棵树。`value` / `checked` 等活属性不序列化；`disabled` / `required` / `readonly` 会保留。设计边界与可执行示例见 `docs/design/ssr.md`、`apps/ssr/`。
