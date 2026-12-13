import { isAbsolute, relative, resolve } from "node:path";

/**
 * 把 URL 路径解析成静态文件绝对路径；越界返回 null。
 * startsWith(ROOT) 挡不住 repo-evil 这种同级前缀目录，这里用 relative 判断。
 */
export function resolveStaticPath(root, requestPath) {
  if (typeof requestPath !== "string" || requestPath.includes("\0")) return null;
  const base = resolve(root);
  const full = resolve(base, "." + (requestPath.startsWith("/") ? requestPath : "/" + requestPath));
  const rel = relative(base, full);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return null;
  return full;
}
