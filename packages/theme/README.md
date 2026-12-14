# @hanyang06/theme

NLFramework 的主题控制器与主题 token。

```bash
npm i @hanyang06/theme
```

```ts
import { createThemeController, defineTheme } from "@hanyang06/theme";
import "@hanyang06/theme/themes/dark.css";

const theme = createThemeController({
  themes: [defineTheme({ name: "dark", label: "深色", href: "/themes/dark.css" })],
  defaultTheme: "dark",
});
```

主题 token 在 `@hanyang06/theme/tokens.json`，主题样式在 `@hanyang06/theme/themes/dark.css` 与 `@hanyang06/theme/themes/light.css`。
