# 安全策略

## 支持的版本

现在是早期 alpha（`0.1.x`）。安全问题会优先处理，并且只保证对最新发布的 alpha 给出修复。

## 报告漏洞

**请不要在公开的 issue、PR 或讨论里放利用细节。**

请使用 GitHub 仓库的 **Security → Report a vulnerability** 私密漏洞报告，说明：

- 受影响的包与版本（例如 `@hanyang06/engine@0.1.0-alpha.2`）；
- 复现步骤或最小概念验证；
- 影响评估（能让引擎做什么不该做的事？）；
- 如果你有修复建议，也欢迎一起写上。

如果私密报告入口不可用，请在本仓库的 Security 页签找维护者联系方式，或先发一个不含细节的 issue 请维护者开私密渠道。

## 自动安全扫描

仓库启用 GitHub 原生 **CodeQL code scanning**（default setup，`security-extended` 查询套件），覆盖 `actions` / `javascript-typescript` / `python`；告警在 [Security → Code scanning](https://github.com/HanYang06/NLFramework/security/code-scanning) 查看。依赖方面启用了 Dependabot alerts / security updates、PR dependency review 与每周 OpenSSF Scorecard。它们只覆盖静态或依赖层面的可识别问题，不替代人工审计和攻击性测试。

## 范围

- 引擎核心、协议、SDK、主题与脚手架包。
- 依赖供应链（发布流程使用 npm Trusted Publishing / GitHub OIDC，仓库里不存 npm token）。
