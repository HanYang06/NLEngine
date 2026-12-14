# create-nlframework

NLFramework 的 npm 脚手架：在空目录生成一个能跑的 Vite 工程。

```bash
npm create nlframework@latest my-app
cd my-app
npm install
npm run dev
```

不写目录名时默认用 `nlframework-app`；目标目录必须不存在或为空，脚手架不会覆盖已有文件。

## 选项

```text
--template <名称>   模板，默认 js
--help, -h          显示帮助
--version, -v       显示版本
```

向脚手架传选项要经过 `--`：

```bash
npm create nlframework@latest my-app -- --template js
```

## 模板

| 名称 | 内容                                                     |
| ---- | -------------------------------------------------------- |
| `js` | Vite + 原生 JavaScript                                   |
| `ts` | Vite + TypeScript（`npm run build` 先跑 `tsc --noEmit`） |

## 生成什么

`package.json`（依赖已指向当前 NLFramework 版本）、`index.html`、`src/main.js`、`src/style.css`、`.gitignore` 与一份 README。

生成后的工程里：

- `src/main.js` 用 `@nlframework/sdk` 搭树，交给 `@nlframework/engine` 渲染到 DOM；
- 一个待办列表演示集合绑定与 `sdk.data()` 更新；
- `npm run build` 产出 `dist/`。
