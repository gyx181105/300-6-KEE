# opsAdmin 界面版本记录

方便回退。标签和提交都在本机仓库，未推远程。

## 回退点

| 版本 | 标记 | 说明 |
|---|---|---|
| UI 1.0 | `opsadmin-ui-v1` (`de3265dd`) | 改造前基线。布局、单图标主题、双轴趋势、全站日期筛选。 |
| UI 2.0 A | `d1e31df7` | 共用规则、图表、总览、登录 |
| UI 2.0 B | `44c95baf` | 租户、详情、知识库汇总、资产与增强检索入口 |
| UI 2.0 C | `7aaba33f` | 使用分析、套餐配额、系统状态 |
| UI 2.0 | `57259574` | 说明、忽略规则与本记录 |

## 回退办法

回到改造前整站：

```bash
git restore --source=opsadmin-ui-v1 -- KEE/opsAdmin KEE/docs KEE/.gitignore
```

只撤回某一批，按提交从新到旧 `git revert`：先撤 UI 2.0 说明提交，再撤 `7aaba33f`、`44c95baf`、`d1e31df7`。

查看基线：

```bash
git show opsadmin-ui-v1 --stat
git log --oneline opsadmin-ui-v1..HEAD
```

回退后如 8317 在跑，需重新 `pnpm build` 再启动。

## 本轮未完成

- 登录后十页实机走查、V01 四十张对照截图：当前 KEE 不接受隔离验收账号，且未提供本机管理员凭据。
- `pnpm test:integration`、`pnpm test:e2e`：未提供隔离库与 `KEE_OPS_E2E_EMAIL` / `KEE_OPS_E2E_PASSWORD`，不能标为已通过。
- P2：租户增长线、环比、列表进度条上限、分通道历史趋势、服务端风险分页、加工成功率、系统可用率，均缺连续快照或新接口，界面未放无效入口。
