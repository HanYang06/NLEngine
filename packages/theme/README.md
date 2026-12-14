# @nl/theme

NLFramework 的主题控制器与主题 token。

```bash
npm i @nl/theme
```

```ts
import { createThemeController, defineTheme } from "@nl/theme";
import "@nl/theme/themes/dark.css";

const theme = createThemeController({
  themes: [defineTheme({ name: "dark", label: "深色", href: "/themes/dark.css" })],
  defaultTheme: "dark",
});
```

主题 token 在 `@nl/theme/tokens.json`，主题样式在 `@nl/theme/themes/dark.css` 与 `@nl/theme/themes/light.css`。
