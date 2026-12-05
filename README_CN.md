# Apache SeaTunnel

<img src="https://seatunnel.apache.org/image/logo.png" alt="seatunnel logo" height="200px" align="right" />

[![Backend Workflow](https://github.com/apache/seatunnel/actions/workflows/backend.yml/badge.svg?branch=dev)](https://github.com/apache/seatunnel/actions/workflows/backend.yml)
[![Slack](https://img.shields.io/badge/slack-%23seatunnel-4f8eba?logo=slack)](https://join.slack.com/t/apacheseatunnel/shared_invite/zt-123jmewxe-RjB_DW3M3gV~xL91pZ0oVQ)
[![Twitter Follow](https://img.shields.io/twitter/follow/ASFSeaTunnel.svg?label=Follow&logo=twitter)](https://twitter.com/ASFSeaTunnel)

---
[![EN doc](https://img.shields.io/badge/document-English-blue.svg)](README.md)

SeaTunnel的前身是Waterdrop，并于2021年10月12日更名为SeaTunnel。

---

那么，SeaTunnel是什么?
SeaTunnel是下一代超高性能、分布式、海量数据集成工具。它每天可以稳定高效地同步数百亿个数据，并已在许多公司的生产中使用。SeaTunnel-web为SeaTunnel提供可视化界面，方便用户使用Apache SeaTunnel。

如果你想知道更多关于SeaTunnel的设计。 👉🏻[设计](https://github.com/apache/seatunnel/issues/1947)


## 说明：本仓库是 Fork

本仓库 fork 自 [apache/seatunnel-web](https://github.com/apache/seatunnel-web)。
相对基线提交 `b85d52b`（2026-12-03 从上游 `main` 导入的快照），本 Fork 已完成以下改造：

- **JDK 17 + Spring Boot 3.5.16**（Spring Framework 6.2、Jakarta EE 注解）。
- **新增 PostgreSQL 元数据库**（`pg` profile），H2 与 MySQL profile 仍然可用。
- **引擎对接改为 SeaTunnel Engine 3.1.0 REST API v2**，不再使用 2.x 的 Java Client / Hazelcast 协议。
- **连接器元数据改从引擎拉取**（`GET /option-rules`），不再扫描本地插件 jar。
- **依赖瘦身**：应用 fat jar 从 170.4 MB 降到约 86.9 MB。

完整的变更清单、逐提交记录和已知限制见 [FORK-CHANGES.md](FORK-CHANGES.md)；
SQL 层迁移见 [docs/PG-SQL-CHANGES.md](docs/PG-SQL-CHANGES.md)，框架迁移见
[docs/MIGRATION.md](docs/MIGRATION.md)，连接器元数据见
[docs/CONNECTOR-METADATA.md](docs/CONNECTOR-METADATA.md)。

## 兼容性

| SeaTunnel Web 版本 | SeaTunnel 版本 | 文档 |
|---|---|---|
| 3.1.0-SNAPSHOT（本 Fork，`branch-3.1`，tag `3.1.0-rc01`） | 3.1.0（REST API v2） | [发布说明](docs/RELEASE-NOTES-3.1.0.md) / [FORK-CHANGES.md](FORK-CHANGES.md) |
| 1.0.3-SNAPSHOT（上游） | 2.3.11 | [上游 README](https://github.com/apache/seatunnel-web/blob/main/README.md) |
| 1.0.2 | 2.3.8 | [上游 1.0.2 文档](https://github.com/apache/seatunnel-web/blob/1.0.2-release/README.md) |

> 说明：编译期 `seatunnel-api` / `seatunnel-engine-core` 依赖仍是 2.3.11（用于 `JobStatus`、`OptionRule` 等类型），
> 但运行期的作业提交与元数据查询通过 HTTP 调用 SeaTunnel 3.1.0 引擎，因此 Web 与 Engine 不再要求同机、同安装路径。

## 如何开始

### 1 环境要求

| 组件 | 要求 |
|---|---|
| JDK | **17+**（编译与运行） |
| Maven | 3.6+（或使用仓库自带的 `./mvnw`） |
| SeaTunnel Engine | **3.1.0 Zeta**，HTTP API 可达；默认 `http://localhost:8090`，可用 `SEATUNNEL_ENGINE_BASE_URL` 覆盖 |
| 元数据库 | H2（内存，免安装）、PostgreSQL 16（`pg` profile）或 MySQL 8（默认 profile） |
| Node.js | 20+（仅前端，Vite 6） |

本 Fork 通过 `POST /submit-job/upload` 提交作业、通过 `GET /job-info/{id}` 读取状态，
因此 SeaTunnel Web 与引擎**不需要**相同的操作系统、主机或安装路径，也**不需要** `hazelcast-client.yaml`
或 Zeta Client 节点。

数据源插件是例外：它们仍在 Web 进程内运行，从本地 `${ST_WEB_BASEDIR_PATH}/datasource/*.jar` 加载。

### 2 本地运行（IDEA 或命令行）

#### 2.1 准备元数据库

三种 profile 任选其一。

**H2（最快，无需外部数据库）：**

```bash
java -Xmx512m -jar seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar \
  --spring.profiles.active=h2 --server.port=8801
```

H2 表结构由 `script/seatunnel_server_h2.sql` 自动创建；H2 控制台在 `/h2`（`sa` / `sa`）。

**PostgreSQL 16：**

```bash
psql -U postgres -c "create database seatunnel"

export SEATUNNEL_DB_URL=jdbc:postgresql://localhost:5432/seatunnel
export SEATUNNEL_DB_USER=postgres
export SEATUNNEL_DB_PASSWORD=postgres

java -Xmx512m -jar seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar \
  --spring.profiles.active=pg --server.port=8801
```

`pg` profile 每次启动都会执行 `script/seatunnel_server_pg.sql`（`spring.sql.init.mode=always`）。
脚本是幂等的，会创建 14 张表并写入 `admin/admin` 种子用户。

**MySQL 8（上游默认）：** 先创建数据库，编辑 `seatunnel_server_env.sh` 后运行
`sh seatunnel-server/seatunnel-app/src/main/resources/script/init_sql.sh`。
JDBC URL 中的 `sql_mode=ANSI_QUOTES` 必须保留（已默认配置），这样同一份 Mapper SQL
才能在 MySQL 与 PostgreSQL 上通用。

#### 2.2 构建

```bash
export JAVA_HOME=/path/to/jdk-17
sh build.sh code
```

只构建后端模块：

```bash
./mvnw -Dmaven.test.skip=true -Dspotless.check.skip=true -Dspotless.apply.skip=true \
  -pl seatunnel-server/seatunnel-app -am package
```

可执行 fat jar 输出到 `seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar`
（依赖瘦身后约 86.9 MB）；普通 jar `seatunnel-app-1.0.3-SNAPSHOT.jar` 保留给
`seatunnel-web-dist` 放进 `libs/`。

> `build.sh` 会跳过测试编译与执行，因为测试依赖外部服务（MySQL、Kafka、Zeta 等）。
> Jakarta / Boot 3 的导入修复后，`mvn test-compile` 已能通过；spotless skip 用于避免 CRLF 换行触发格式检查。

#### 2.3 启动后端

```bash
# SeaTunnel 3.1.0 HTTP API，默认 http://localhost:8090
export SEATUNNEL_ENGINE_BASE_URL=http://localhost:8090

# 生产环境务必覆盖仓库内置的开发用 JWT 密钥
export JWT_SECRET=change-me-to-a-long-random-string

# 可选：只有使用数据源插件时才需要
export ST_WEB_BASEDIR_PATH=/path/to/run

java -Xmx512m -jar seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar \
  --spring.profiles.active=pg --server.port=8801
```

说明：

- `plugin-mapping.properties` 已在 `seatunnel-server/seatunnel-app/src/main/resources` 中，
  **不需要**再从引擎安装目录复制。
- 连接器元数据在启动时后台预热，缓存 30 分钟；可用
  `GET /seatunnel/api/v1/connector/sync` 手动刷新。
  追加候选连接器：`-Dseatunnel.web.engine.extra-plugins=source:Doris,sink:Doris`。
- 不再需要 `hazelcast-client.yaml`，作业提交也不需要设置 `SEATUNNEL_HOME`。
- 要让枚举/单选项渲染成下拉框，把连接器插件 jar 放到 `${ST_WEB_BASEDIR_PATH}/connectors`
  （分发包自带空的 `connectors/` 目录）。Web 端只反射枚举常量，作业仍由引擎执行。
  不要把 37 个连接器 jar 全部打进 fat jar，它们合计约 1.1 GB。
- 默认控制台账号：`admin` / `admin`。

#### 2.4 可选：构建数据源插件

数据源插件需要在 Web 进程内连接数据库，因此仍从本地磁盘加载：

```bash
./mvnw -Dmaven.test.skip=true -pl seatunnel-datasource/seatunnel-datasource-plugins -amd package
mkdir -p run/datasource
cp seatunnel-datasource/seatunnel-datasource-plugins/*/target/*-shaded.jar run/datasource/
export ST_WEB_BASEDIR_PATH=$PWD/run
```

#### 2.5 运行前端

前端已全部跑在 Vue 3.5 + Vite 6 + Ant Design Vue 上：所有页面、共享组件与表格/表单 hooks 均已迁移，
`naive-ui` 与 `@vicons/antd` 已从依赖里去掉。@antv/x6 画布、echarts 等保持原样。

```bash
cd seatunnel-ui
npm install
npm run dev
```

在浏览器中访问 http://127.0.0.1:5173/login ，使用 `admin/admin` 登录。

### 3 在服务器上运行 SeaTunnel Web

#### 3.1 准备 SeaTunnel Engine 3.1.0

部署一个 SeaTunnel **3.1.0** Zeta 引擎（源码构建或下载 3.1.0 安装包），启动并确认其 HTTP API
可从 Web 节点访问。Web 端默认连接 `http://<engine-host>:8090`，可用 `SEATUNNEL_ENGINE_BASE_URL` 覆盖。
Web 节点不需要再部署 Zeta Client：作业提交和元数据查询都走 HTTP。

#### 3.2 构建 Web 安装包

```bash
cd seatunnel-web
export JAVA_HOME=/path/to/jdk-17
sh build.sh code
```

安装包输出到 `seatunnel-web/seatunnel-web-dist/target/apache-seatunnel-web-${project.version}.tar.gz`。

> Dockerfile 使用 `eclipse-temurin:17-jre-alpine`，暴露 8801，并以 `run` 前台模式启动；
> 已用 Kiri 完成 `kiri build`、容器启动、登录和 46 个 source 验证。
> 需要枚举下拉时，把连接器 jar 挂载到 `/opt/app/seatunnel-web/connectors`。
> `build.sh code` 跳过测试执行和 spotless；`mvn test-compile` 已通过。

#### 3.3 安装

```bash
tar -zxvf apache-seatunnel-web-${project.version}.tar.gz
```

#### 3.4 初始化元数据库

- PostgreSQL：先创建数据库（例如 `create database seatunnel;`），`pg` profile 会在启动时自动建表。
- MySQL：编辑 `apache-seatunnel-web-${project.version}/script/seatunnel_server_env.sh`，
  然后运行 `sh apache-seatunnel-web-${project.version}/script/init_sql.sh`。

#### 3.5 配置并启动后端

启动前设置数据库与引擎相关环境变量：

```bash
export SEATUNNEL_ENGINE_BASE_URL=http://<engine-host>:8090
export JWT_SECRET=<long-random-secret>
# pg profile 使用：
export SEATUNNEL_DB_URL=jdbc:postgresql://<db-host>:5432/seatunnel
export SEATUNNEL_DB_USER=<user>
export SEATUNNEL_DB_PASSWORD=<password>
# 可选，数据源插件使用：
export ST_WEB_BASEDIR_PATH=/path/to/apache-seatunnel-web-<version>
```

使用 `pg`（或 `h2` / 默认 MySQL）profile 启动：

```bash
cd apache-seatunnel-web-${project.version}
sh bin/seatunnel-backend-daemon.sh start
```

在浏览器中访问 http://127.0.0.1:8801/ui/ ，默认用户名和密码是 `admin/admin`。

### 如何使用

完成所有前置工作后,我们可以打开以下网址: http://127.0.0.1:7890(请根据您的配置替换)来使用它。

现在,让我向您展示如何使用它。

#### 用户管理

![img.png](docs/images/UserImage.png)

#### 任务管理
![img.png](docs/images/TaskImage.png)

#### 数据源管理
![img.png](docs/images/DatasourceImage.png)

#### 虚拟表
![img.png](docs/images/VirtualImage.png)

### 功能

#### 1 配置占位符
占位符用于配置中，表示将在运行时或处理过程中动态替换的值。
它们允许根据需要注入特定值，从而增强配置灵活性和可重用性。

#### 1.1 占位符格式
\${p1:v1}：p1 是配置值的占位符。如果在执行时未提供 p1 值，则使用默认值 v1。
\${p1}：如果在执行时未提供 p1 值，则执行将失败并出现错误。

#### 1.2 转义占位符
要转义占位符，请在占位符前添加反斜杠。例如，\\\${p1:v1} 或 \\\${p1}。
当您想将占位符按原样传递给引擎而不替换 Seatunnel-web 中的值时，这是必需的。

##### 1.3 Seatunnel-web 如何处理占位符
在作业执行期间，在将作业发送到引擎之前，Seatunnel-web 会替换占位符中的实际值。这可确保实际执行的作业记录在 Seatunnel-web 历史记录中。

注意：此功能目前在通过 API 执行时很有用。UI 不提供传递占位符值的选项。

### 升级
#### 1. 从 1.0.1 或之前版本升级到 1.0.2 或之后版本。
执行以下 SQL 升级数据库：

```ALTER TABLE `t_st_job_instance` ADD COLUMN `error_message` varchar(4096) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL DEFAULT NULL;```

#### 2. 从1.0.2或更早版本升级到1.0.3或更高版本。
- 执行以下SQL语句以升级数据库：
  ```
    ALTER TABLE `user` ADD COLUMN `auth_provider` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'DB';
  ```
- 启用LDAP支持，
  - 要启用LDAP支持，您需要在`application.yml`文件中添加LDAP服务器配置，并将LDAP包含在认证提供者列表中。
  - 如果未定义任何认证提供者，将使用默认的DB策略，不需要做任何更改。
  - 以下是认证提供者和LDAP服务器设置的示例配置。
    ```
     # sample application.yaml
     spring:
       ldap:
         url: ldap://localhost:389
         search:
         base: ou=people,dc=example,dc=com
         filter: (uid={0})
         domain: example.com
    seatunnel:
      authentication:
        providers:
          - DB
          - LDAP
    ``` 
