import { describe, expect, it } from "vitest";
import { createThemeController, defineTheme } from "../src/index.ts";

const themes = [
  defineTheme({ name: "dark", label: "深色", href: "/themes/dark.css" }),
  defineTheme({ name: "light", label: "浅色", href: "/themes/light.css" }),
];

describe("theme", () => {
  it("无 document 时只更新内存状态", async () => {
    const controller = createThemeController({ themes, defaultTheme: "dark" });
    await controller.start();
    expect(controller.current).toBe("dark");
    await controller.set("light");
    expect(controller.current).toBe("light");
  });

  it("onChange 收到主题名", async () => {
    const controller = createThemeController({ themes, defaultTheme: "dark" });
    const seen: string[] = [];
    controller.onChange((name) => seen.push(name));
    await controller.set("light");
    expect(seen).toEqual(["light"]);
  });

  it("不存在的主题报错", async () => {
    const controller = createThemeController({ themes, defaultTheme: "dark" });
    await expect(controller.set("sepia")).rejects.toThrow(/没有这个主题/);
  });

  it("重复主题名 / 默认主题不存在会报错", () => {
    expect(() => createThemeController({ themes: [themes[0]!, themes[0]!], defaultTheme: "dark" })).toThrow(
      /重复/,
    );
    expect(() => createThemeController({ themes, defaultTheme: "sepia" })).toThrow(/默认主题/);
  });

  it("defineTheme 校验 name / href", () => {
    expect(() => defineTheme({ name: "", label: "x", href: "/x.css" })).toThrow(/name/);
    expect(() => defineTheme({ name: "x", label: "x", href: "" })).toThrow(/href/);
  });
});
