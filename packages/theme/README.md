# @nlframework/theme

NLFramework 的主题控制器与主题 token。

```bash
npm i @nlframework/theme
```

```ts
import { createThemeController, defineTheme } from "@nlframework/theme";
import "@nlframework/theme/themes/dark.css";

const theme = createThemeController({
  themes: [defineTheme({ name: "dark", label: "深色", href: "/themes/dark.css" })],
  defaultTheme: "dark",
});
```

主题 token 在 `@nlframework/theme/tokens.json`，主题样式在 `@nlframework/theme/themes/dark.css` 与 `@nlframework/theme/themes/light.css`。
