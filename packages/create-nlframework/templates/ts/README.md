# **PROJECT_NAME**

用 [NLFramework](https://github.com/HanYang06/NLFramework) + Vite + TypeScript 搭的最小工程。

## 开始

```bash
npm install
npm run dev
```

## 脚本

- `npm run dev`：本地开发服务器
- `npm run build`：构建到 `dist/`
- `npm run preview`：预览构建产物

## 入口

- `index.html`：页面壳，挂载点是 `#app`
- `src/main.ts`：搭树、连接 SDK 与引擎、处理事件
- `src/style.css`：页面自己的样式
- `tsconfig.json`：`npm run build` 会先跑 `tsc --noEmit` 做类型检查

这页只装了一个聚合包 `@hanyang06/nlframework`（`package.json`）：它带上 engine（运行时）、sdk（造树与消息）、components-basic（基础组件）、theme（主题 token）和 protocol。入口从 `@hanyang06/nlframework` 导入，样式走聚合包的 `styles.css` 与主题子路径。
