/**
 * 视口断点：和 CSS 里的 `@media (width < 640px)` 是同一组数字。
 * CSS 自定义属性不能用在媒体查询条件里，所以这里必须是常量；
 * 改这里就要同步改 layout.css / 应用样式，测试会核对。
 */
export const BREAKPOINTS = { md: 640, lg: 1024 } as const;

export type Breakpoint = "sm" | "md" | "lg";

export function breakpointOf(width: number): Breakpoint {
  if (!Number.isFinite(width)) return "sm";
  if (width >= BREAKPOINTS.lg) return "lg";
  if (width >= BREAKPOINTS.md) return "md";
  return "sm";
}
