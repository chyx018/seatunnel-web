# SeaTunnel Web 3.1.0-SNAPSHOT (rc01) 发布说明

| 项 | 值 |
|---|---|
| 版本 | `3.1.0-SNAPSHOT` |
| Tag | `3.1.0-rc01` |
| 发布分支 | `branch-3.1` |
| 基线 | `b85d52b`（apache/seatunnel-web `main` 导入快照） |
| 引擎 | SeaTunnel Engine 3.1.0（REST API v2） |
| 元数据库 | H2（默认免安装）、PostgreSQL 16（`pg` profile）、MySQL 8 |

本仓库 fork 自 `apache/seatunnel-web`，在其退役前最后一版 `1.0.3-SNAPSHOT` 的基础上完成运行时升级。
分支与标签规则参考 Apache Doris：发布分支 `branch-<major>.<minor>`，候选版本以 `<version>-rc<n>` 打 tag。

## 发布内容

### 后端

- 运行时升级到 **JDK 17 + Spring Boot 3.5.16 / Spring Framework 6.2 / Jakarta EE**。
- 新增 **PostgreSQL 元数据库** profile，原有 H2 / MySQL 保留。
- 引擎对接从 Hazelcast 客户端改为 **REST API v2**：作业提交、状态轮询、DAG、指标、Savepoint 恢复。
- 连接器元数据改为从引擎 `GET /option-rules` 拉取，不再扫描本地插件目录。
- 数据源插件目录支持兜底查找：`ST_WEB_BASEDIR_PATH` → `SEATUNNEL_HOME` → `user.dir/datasource` → `user.dir/run/datasource`；
  找不到时明确 WARN，不再静默只剩 S3。
- 数据源插件加载日志从 INFO 降为 DEBUG，避免每次请求刷屏。
- 依赖瘦身：fat jar 约 170.4 MB → 86.9 MB。

### 前端

- **naive-ui 全量替换为 Ant Design Vue 4**：所有页面、共享组件与表格/表单 hooks 均已迁移，
  `naive-ui` 与 `@vicons/antd` 已从依赖移除。
- 保留 `@antv/x6` 画布、echarts、monaco 等资产。
- 修复主按钮“白字透明底、仅 hover 显形”的样式冲突（AntD `:where()` 与 Tailwind preflight 同特异性冲突，
  改用 `StyleProvider hashPriority='high'`）。
- `pnpm-lock.yaml` 重新生成，与当前依赖版本一致（此前仍是 Vue 3.2 / naive-ui 时代的旧锁）。

### 构建与交付

- 分发包包含完整 `ui/` 静态资源，`/ui/` 可直接访问；`datasource/` 随包提供 20 个插件 jar。
- `build.sh code` 与 Maven 前端构建（`npm install` + `vite build`）可产出 zip / tar.gz。
- Docker 镜像基于 `eclipse-temurin:17-jre-alpine`。

## 验证记录

| 场景 | 结果 |
|---|---|
| H2 / PostgreSQL 启动 | 通过（PG 自动建 14 张表，Hikari 连接 `PgConnection`） |
| 登录、任务定义、数据源、虚拟表、用户管理、设置页 | 通过 |
| 数据源插件 | 本地 `run/datasource` 14 个；分发包 `datasource/` 18 个 |
| JDBC-Postgres 数据源连通与库列表 | 通过 |
| 引擎 REST：提交 / 状态 / 指标 | `FakeSource → Console` 作业 FINISHED，读 10 行 / 写 10 行，失败计数 0 |
| 分发包 UI | `/ui/` 200，`index-*.js` 正常加载，生产包主按钮样式正确 |
| 深浅色主题切换 | 通过（AntD `darkAlgorithm`） |

## 升级说明

- 元数据库：使用 `--spring.profiles.active=pg` 时设置 `SEATUNNEL_DB_URL` / `SEATUNNEL_DB_USER` / `SEATUNNEL_DB_PASSWORD`；
  DDL 为 `if not exists`，不会修改已有表。
- 数据源插件：设置 `ST_WEB_BASEDIR_PATH` 指向包含 `datasource/` 的目录，或在仓库根目录 / 分发包根目录启动（自动命中兜底）。
- 前端：依赖已移除 naive-ui，使用 pnpm 的开发者需重新执行 `pnpm install` 更新锁文件。
- 生产环境务必通过 `JWT_SECRET` 覆盖默认密钥。

## 已知限制

- 部分连接器的 `option-rules` 存在重复项（如 Elasticsearch 的 username/password、Kafka 的 `tables_configs`），
  动态表单会降级并输出 WARN，不影响已支持的连接器。
- `valueConstraints` 不在前端做校验（沿用上游约定）。
- 引擎 `GET /logs/{jobId}` 在 3.1 需要 `logRef`，且 `job-info.diagnostics` 不再返回日志引用；
  Web 端日志弹窗走独立日志服务 `/api/logs/{jobId}`，与引擎无关。
- 元数据库没有迁移工具（Flyway/Liquibase），表结构变更需手工处理。

## 致谢

基于 [apache/seatunnel-web](https://github.com/apache/seatunnel-web) 基线代码，发版流程参考
[Apache Doris 发版规范](https://doris.apache.org/community/release-and-verify/release-prepare/)。
