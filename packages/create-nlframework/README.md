# create-nlframework

NLFramework 的 npm 脚手架：新建一个能跑的 Vite 工程（JS / TS）。

## 交互式

在终端里直接运行会依次询问项目目录和模板：

```bash
npm create nlframework@latest
```

可以先给目录：`npm create nlframework@latest my-app`，终端里仍会问没给的模板。目录默认 `nlframework-app`；目标目录必须不存在或为空，脚手架不会覆盖已有文件。

如果目录名不能当 npm 包名（例如带大写字母），会再问一次包名并给一个可用的建议。

## 非交互式（CI / 脚本）

不在交互终端里、传了 `--yes`，或者用参数给全时都不提问：

```bash
npm create nlframework@latest my-app -- --template ts --name my-package
```

向脚手架传选项要经过 `--`（npm 的约定）。非交互模式下没给模板时默认 `js`。

## 选项

```text
--template <js|ts>  模板；交互终端里不给会询问；非交互默认 js
--name <包名>       指定 package.json 的 name；目录名不能当 npm 包名时用
--yes, -y           不提问，直接用传入参数与默认值
--help, -h          显示帮助
--version, -v       显示版本
```

## 模板

| 名称 | 内容                                                     |
| ---- | -------------------------------------------------------- |
| `js` | Vite + 原生 JavaScript                                   |
| `ts` | Vite + TypeScript（`npm run build` 先跑 `tsc --noEmit`） |

## 生成什么

`package.json`（依赖已指向当前 NLFramework 版本）、`index.html`、`src/main.js`、`src/style.css`、`.gitignore` 与一份 README。

生成后的工程里：

- `src/main.js` 用 `@hanyang06/sdk` 搭树，交给 `@hanyang06/engine` 渲染到 DOM；
- 一个待办列表演示集合绑定与 `sdk.data()` 更新；
- `npm run build` 产出 `dist/`。
