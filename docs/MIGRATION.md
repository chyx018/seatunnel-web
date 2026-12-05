# 迁移日志：seatunnel-web(fork) → Spring Boot 3.5 + JDK 17 + PostgreSQL + Engine 3.1.0

> 这份文件记录**在本仓库原地改造**的过程。目标不是"再写一个控制台"，而是让 fork 下来的这套
> 完整管理平台（多租户、数据源、可视化编排、作业实例与指标）活在当前技术栈上。
>
> 对比参考：`G:\code\seatunnel-console` 是独立写的薄控制台（REST 代理），**不是本仓库的分支**，
> 两边代码无继承关系。本仓库改造完成后才算"真的把 seatunnel-web 搬过来了"。

## 目标技术栈

| 项 | 原始（fork 基线） | 目标 |
|---|---|---|
| JDK | 1.8 | **17** |
| Spring Boot | 2.7.18 | **3.5.16** |
| Spring Framework | 5.3.20 | 6.2.x（随 Boot） |
| 持久层 | MyBatis-Plus 3.5.12 | **MyBatis-Plus 3.5.9（Boot3 starter）** |
| 连接池 | Druid 1.2.9 | Druid 1.2.24（`druid-spring-boot-3-starter`） |
| 数据库 | MySQL 8 / H2 | **PostgreSQL 16** |
| 引擎对接 | `seatunnel-engine-client` 2.3.11（Hazelcast 协议） | **REST API v2（3.1.0）** |
| 文档 | springfox 2.6.1（Swagger 2） | 移除（Boot 3 不兼容），保留 swagger-annotations |
| 前端 | Vue 3.2 + naive-ui + @antv/x6 | Vue 3.5 + 自建设计系统（保留 x6 画布） |

## 阶段与进度

### P0 构建底座 ✅（本次会话完成）

| 改动 | 文件 | 说明 |
|---|---|---|
| `java.version` 1.8 → 17 | `pom.xml` | Boot 3 硬性要求 |
| `spring-boot.version` 2.7.18 → 3.5.16 | `pom.xml` | |
| `mybatis-plus-boot-starter` → `mybatis-plus-spring-boot3-starter` 3.5.9 | `pom.xml`、`seatunnel-server/seatunnel-app/pom.xml` | Boot 3 必须用专用 starter |
| `druid-spring-boot-starter` → `druid-spring-boot-3-starter` 1.2.24 | `pom.xml` | |
| `hibernate-validator` 6.2.2 → 8.0.2 | `pom.xml` | Javax → Jakarta |
| 移除 springfox（swagger2 / swagger-ui） | `pom.xml`、`seatunnel-app/pom.xml` | Boot 3 下 springfox 会启动即崩 |
| 删除 `config/Swagger2.java` | app 模块 | 依赖 springfox 的 `Docket` |
| `javax.*` → `jakarta.*` | **68 个 .java** | 只替换 `annotation.Resource/PreDestroy/PostConstruct`、`validation`、`servlet`；`javax.net.ssl`/`javax.security.auth` 属于 JDK 不动 |

### P1 编译通过 ✅ + 启动跑通 ✅（本次会话完成）

编译命令：

```bash
mvn -s /g/code/seatunnel-console/build/settings.xml -Dmaven.test.skip=true \
    -Dspotless.check.skip=true -Dspotless.apply.skip=true \
    -pl seatunnel-server/seatunnel-app -am package
```

> 两个 skip 参数都必须加：① fork 是 zip 解压的，CRLF 会触发 spotless 格式检查；
> ② 测试代码已修复 Boot 3 编译问题（`@LocalServerPort` 包名、`javax.annotation.Nullable`），
> `mvn test-compile` 可通过；但测试执行依赖外部服务，打包仍用 `-Dmaven.test.skip=true`。

启动（H2 内存库，无需 MySQL）：

```bash
java -Xmx512m -jar seatunnel-server/seatunnel-app/target/seatunnel-app-3.1.0-SNAPSHOT-exec.jar \
     --spring.profiles.active=h2 --server.port=8801
# → Started SeatunnelApplication in 13.175 seconds
# → GET / 返回 302 到 /ui/，API 返回 401（鉴权生效）
```

#### 启动链路上踩到的 10 个坑（按出现顺序）

| # | 现象 | 根因 | 修法 |
|---|---|---|---|
| 1 | `找不到符号 org.mapstruct` | `JobInstanceMapper` 误用了 MapStruct 的 `@Mapper`，但它是 MyBatis-Plus 的 Mapper | 换成 `org.apache.ibatis.annotations.Mapper` |
| 2 | `AbstractMethodError: RootLogLevelConfigurator.configure` | slf4j 1.7.36 + logback 1.2.3 与 Boot 3.5（slf4j 2.0 / logback 1.5）混用 | 升 slf4j 2.0.16、logback 1.5.18、log4j2 2.24.3 |
| 3 | `NoSuchMethodError: SpringFactoriesLoader.forDefaultResourceLocation` | `spring.version` 还钉在 5.3.20 | 升 6.2.19 |
| 4 | `ClassNotFoundException: TaskExecutorBuilder` | MyBatis-Plus 3.5.9 内部 import 了 `spring-boot-dependencies:3.3.4`，把 `spring-boot-autoconfigure` 拖成 3.3.4 | 在 dependencyManagement 最前面显式钉 `spring-boot` / `spring-boot-autoconfigure` = ${spring-boot.version} |
| 5 | `spring-core 6.2.12` 与 `spring-web 6.2.19` 混用 | Spring Security 传递引入 | import `spring-framework-bom` 统一 |
| 6 | `ClassNotFoundException: DatatypeFeature` | jackson-databind 2.12.6 / core 2.13.3 与 Boot 3.5 的 2.19 混用 | jackson 三个包统一 2.19.0（jackson-bom） |
| 7 | `ClassNotFoundException: classmate.TypeResolver` | Jackson 2.19 的泛型解析需要 classmate，原由旧依赖树隐式带入 | 显式加 `com.fasterxml:classmate:1.7.0` |
| 8 | `ConnectorCache` 构造 NPE | 依赖引擎本地 `config/plugin` 目录做插件发现，目录不存在返回 null | 构造器容错 + 缓存置空（后续改走 REST `/option-rules`） |
| 9 | `TableSchemaServiceImpl` 构造 NPE | 同上，扫 Sink 插件 jar | 同上，降级为默认 `DataTypeConvertorFactory` |
| 10 | `Unable to connect to any cluster`（Hazelcast） | 引擎 2.3.11 的 jar 里带 hazelcast-client 配置，Boot 3 的 `HazelcastAutoConfiguration` 据此自动建客户端 | `spring.autoconfigure.exclude` 掉 `HazelcastAutoConfiguration` |
| 11 | `ClassNotFoundException: ConverterUtils` | `spring-security-ldap` 6.x 需要 `spring-ldap-core` | 加 `org.springframework.ldap:spring-ldap-core:3.3.3` |

#### 当前仍有问题（P2/P3 继续）

- ~~登录接口未验证通过（内置 admin 的密码是哈希，需要走一次正常注册/改密流程）~~（待验证）
- 前端 `seatunnel-ui` 未构建，`/ui/` 会是 404
- ~~作业提交仍走 `SeaTunnelClient`~~ → 已改为 REST（见 P2）；提交、状态轮询、DAG/指标读取、Savepoint 恢复均已用探针验证（浏览器端完整流程仍待回归）
- ~~数据库仍是 H2/MySQL 方言，未切 PG~~ → PG profile 已可用（见 P3）

### P2 引擎对接 2.3.11 → REST v2 ✅（提交链路 + 连接器元数据都已切 REST）

> 连接器元数据（列表/动态表单）为什么要脱离本地插件目录、怎么从 `/option-rules` 还原，
> 以及精度损失与验证记录，见 [`docs/CONNECTOR-METADATA.md`](./CONNECTOR-METADATA.md)。

现状：**98 个文件**引用引擎内部 API，其中 **40 处**是 `org.apache.seatunnel.engine.client`。
调用点很集中——只有 3 个类用 `SeaTunnelEngineProxy`：`SeaTunnelEngineMetricsExtractor`、
`JobExecutorServiceImpl`、`JobMetricsServiceImpl`。

**已完成**：`thirdparty/engine/SeaTunnelEngineProxy.java` 整体重写为 `RestClient` 实现，
地址取环境变量 `SEATUNNEL_ENGINE_BASE_URL`（默认 `http://localhost:8090`）。

| 原方法（Hazelcast） | 新实现（REST v2） | 状态 |
|---|---|---|
| `getMetricsContent(id)` | `GET /job-info/{id}` 整包 JSON | ✅ |
| `getJobPipelineStatusStr(id)` | `GET /job-info/{id}` → `jobStatus` | ✅ |
| `getJobStatus(id)` | 同上 → `JobStatus.valueOf(...)` | ✅ |
| `getClusterHealthMetrics()` | `GET /overview`（扁平化 Map） | ✅ |
| `getAllRunningJobMetricsContent()` | `GET /running-jobs` | ✅ |
| `pauseJob(id)` | `POST /stop-job` + `isStopWithSavePoint=true` | ✅ |
| `getJobInfo(id)` | 3.1 的 `jobDag`（`vertexInfoMap` 是数组、无 `connectorType`） | ✅ `getJobDagJson()` 转成 Web 端 Map 结构 |
| `restoreJob(...)` | `POST /submit-job/upload?jobId=...&isStartWithSavePoint=true`，重新上传原配置 | ✅ 配置从 `JobInstance.jobConfig` 读取 |

剩余待做：

| 文件 | 现状 | 目标 |
|---|---|---|
| `service/impl/JobExecutorServiceImpl` | `SeaTunnelClient` 直接提交作业 | ✅ **已改为 REST**：`submitJob()` → `POST /submit-job/upload`（multipart 字段名 `config_file`），返回 jobId 落库；状态由线程池轮询 `/job-info/{id}` 直到终态。恢复走同一上传接口 + `isStartWithSavePoint=true` |
| `thirdparty/engine/SeaTunnelEngineMetricsExtractor` | 解析 2.x 的 `pipelineStateMapperMap` 和数组指标 | ✅ 改为解析 3.1 `diagnostics.pipelines` 与 `metrics` 聚合值；2.x 的按 pipeline 数组指标已不存在，聚合值归到首个 pipeline |
| `controller/TableSchemaController`、`SchemaDerivationController` | 用 `TableSchema`/Calcite | 降级为 JDBC `DatabaseMetaData` 或移除 |
| `ConnectorController`、动态表单 | `OptionRule`（引擎 api） | ✅ 改调 `GET /option-rules?type=&plugin=`；`optionValues` 存在时直接还原为下拉框，缺失时从 `${ST_WEB_BASEDIR_PATH}/connectors/*.jar` 反射枚举常量 |

策略：**先保编译**（暂时留着 2.3.11 的 jar 当"编译脚手架"），逐个把调用点换成 REST，
全部换完后从 `pom.xml` 里删掉 59 处 `${seatunnel-framework.version}` 依赖。

### P3 数据库 PostgreSQL 选项 ✅（本次会话完成）

**用法**：

```bash
# 建库（Spring 只建表不建库）
psql -U dolphinscheduler -h localhost -d postgres -c "create database seatunnel"

# 启动（走 pg profile，DDL 自动执行）
java -jar target/seatunnel-app-3.1.0-SNAPSHOT-exec.jar --spring.profiles.active=pg \
  --SEATUNNEL_DB_URL=jdbc:postgresql://localhost:5432/seatunnel \
  --SEATUNNEL_DB_USER=dolphinscheduler \
  --SEATUNNEL_DB_PASSWORD=dolphinscheduler
```

**实测结果**：`Started SeatunnelApplication in 11.146 seconds`，Hikari 连上
`jdbc:postgresql://localhost:5432/seatunnel`，14 张表自动创建，无 ERROR；`GET /` → 302（跳登录）。
H2 profile 回归也通过（11.5 秒启动）。

**改动清单**：

| 文件 | 改动 |
|---|---|
| `application.yml` | 新增 `on-profile: pg` 配置段；`mode: always`（非内嵌库默认不跑 DDL）；MySQL URL 加 `sql_mode=ANSI_QUOTES` |
| `seatunnel-app/pom.xml` | postgresql 驱动从 `test` 改为 `compile` |
| `script/seatunnel_server_pg.sql` | **新增**：从本仓库 `seatunnel_server_mysql.sql` 自动转换的 14 张表 PG DDL |
| 7 个 `*Mapper.xml` | MySQL 反引号 → ANSI 双引号（PG 原生支持；H2 支持；MySQL 靠 `ANSI_QUOTES` 兼容） |

**转换规则**：`bigint(20)→bigint`、`int(n)→integer`、`tinyint→smallint`、`tinyint(1)→boolean`、
`timestamp(3)/datetime(3)→timestamptz(3)`、`AUTO_INCREMENT→generated by default as identity`、
去掉 `CHARACTER SET/COLLATE/ENGINE/ROW_FORMAT/ON UPDATE CURRENT_TIMESTAMP`，
保留字表名 `"user"` 加双引号。

**注意**：原 MySQL 与 H2 profile 仍可用。若 PG 表结构改了，用 `drop table ... cascade` 重建（DDL 是 `if not exists`，不会改已有表）。

### P4 安全与认证 ✅（无需重写）

- 本工程没有使用 Spring Security 的 Web 过滤器链：鉴权由 `AuthenticationInterceptor` 完成，
  Spring Security 只用于 LDAP（`spring-security-core` / `spring-security-ldap`）。
  因此不存在 `WebSecurityConfigurerAdapter` → `SecurityFilterChain` 的迁移项。
- `jjwt` 保持 0.10.7；JDK 17 下登录、签发和校验 token 均已验证通过。
  升级到 0.12.x 属于可选依赖升级，不是本次迁移的阻塞项。

### P5 前端 naive-ui → Ant Design Vue ✅（全部页面已迁移，naive-ui 已移除）

- ✅ 构建栈升级：Vue 3.2 → 3.5，Vite 4 → 6，TypeScript 4.9 → 5.7
- ✅ 引入 Ant Design Vue 4，`main.ts` 注册组件并接管 `window.$message`
- ✅ 登录页 `views/login/index.tsx` 已改为 AntD Form/Input/Select/Checkbox/Button
- ✅ 布局层已迁移：`App.tsx` 外层加 AntD `StyleProvider`（`hashPriority='high'`）+ `ConfigProvider`
  （主题 token 跟随 `themes/modules/*` 与圆角设置、深色走 `darkAlgorithm`、locale 跟随设置），
  `layouts/dashboard` 的骨架、侧边栏、页头菜单、用户下拉改为 AntD `Layout`/`Menu`/`Dropdown`；
  图标换成 `@ant-design/icons-vue`
- ✅ 数据源列表页已迁移：`views/datasource/list` 改为 AntD `Card`/`Table`/`Input`/`Button`，列定义改用
  `dataIndex` + `customRender`，分页交给 `Table` 的 `pagination`（`onChange` 里区分翻页与改每页条数）；
  选源类型弹窗 `components/source-modal` 改为 AntD `Modal`/`Tabs`/`TabPane`/`Empty`，
  参数 JSON 高亮改用 AntD `Typography.Text`
- ✅ 共享动态表单已迁移：`components/dynamic-form/dynamic-form-item` 改为 AntD `Row`/`Col`/`FormItem` +
  `Input`/`Input.Password`/`Input.TextArea`/`Select`，`use-form-validate` 输出的规则改成 AntD 形式
  （触发时机 `input` → `change`，validator 返回 Promise）
- ✅ 动态表单的调用方已一并迁移：数据源新建/编辑页（`views/datasource/create`）、
  DAG 节点配置表单（`dag/configuration-form`：Select/AutoComplete/Transfer/Radio/Checkbox）、
  DAG 任务设置弹窗（`dag/toolbar/task-setting-modal`）、虚拟表第二步（`views/virtual-tables/step-two-form`）
- ✅ 共享组件与 hooks 已迁移：`components/modal`（AntD `Modal`）、`components/button-link`、
  `components/log-modal`（AntD `Modal` + `<pre>` 日志面板）、`components/column-selector`
  （`Popover` + `Checkbox.Group`）、`hooks/use-table-operation` / `use-table-link`
  （改为返回 AntD 列定义 `customRender`）、`hooks/use-text-copy`、`common/column-width-config`
  （AntD 列片段，`ellipsis` 只支持 `true`）；`useSource` 收敛到
  `views/datasource/components/use-source.ts` 一份实现
- ✅ 其余页面已迁移：任务定义列表与 DAG（工具栏、侧栏、节点设置抽屉、模型表格、拆分弹窗）、
  任务实例（筛选、列选择、日志弹窗、详情与指标）、用户管理、虚拟表（列表、创建向导三步、明细）、
  设置页
- ✅ 无用的 naive 组件已删除（`components/card`、`checkbox-tree`、`monaco-editor`、`resource-auth`、
  `hooks/use-source-type`）；`package.json` 去掉 `naive-ui` 与 `@vicons/antd`（`pnpm-lock.yaml` 需重新生成）
- **@antv/x6 画布原样保留**（这是 fork 最有价值的资产）

> 迁移期踩到的坑（后续维护参考）：
> AntD 4.2.6 的 `Dropdown` 只实现了 `overlay`，`menu` 属性不会渲染菜单项；
> `Table` 列的自定义渲染要用 `customRender({ text, record, index })`（不是 React 的 `render`）；
> `Tabs` 没有 `items` 属性，仍要用 `TabPane` 子组件。
> **表单 validator 必须返回 Promise**：AntD 会包装 `rule.validator`，只认返回的 Promise
> （resolve 通过、reject 失败）；naive 那种"失败返回 `Error`、成功返回 `undefined`"的写法会让
> `form.validate()` 永远不结束，同时控制台报 `` `callback` is deprecated ``。
> `FormItem` 的 `required` 属性会额外注入一条必填规则，只想要星号时用
> `rules={[{ required: true, validator: () => Promise.resolve() }]}`。
> AntD 的 `Transfer` 要求 `targetKeys` 是数组，`null` 会在 setup 阶段抛错。
> 自由输入的表名用 `AutoComplete`（naive 的 `tag` + `allowInput`）。
> **必须用 `StyleProvider hashPriority='high'`**：AntD 默认用 `:where()` 把选择器压到最低优先级，
> `.ant-btn-primary` 实际只有 (0,1,0)，会被 Tailwind preflight 的
> `button, [type='button'] { background-color: transparent }`（属性选择器同为 (0,1,0)，且样式表更靠后）
> 盖掉，主按钮变成白字透明底，只有 hover 才显形。
> Popconfirm / Tooltip 的弹层依赖 `requestAnimationFrame`，页面不可见时不会渲染（排查问题时别误判成 bug）。
> `useTableOperation` 的删除按钮要 `Tooltip` 包 `Popconfirm`（与 naive 原结构一致）。

### P6 打包与镜像 ✅（安装包与镜像均已验证）

**目标**：去掉 2.3.11 时代为"本地插件扫描"服务的重依赖，让 fat jar 能实际部署。

清理动作：

| 动作 | 影响 |
|------|------|
| 删除 `seatunnel-app` 里 40+ 个 `connector-*` 依赖 | 代码对 `org.apache.seatunnel.connectors.*` 的引用数 = 0；元数据已走引擎 REST，作业由引擎执行 |
| 删除 `seatunnel-plugin-discovery` 依赖 + `PluginDiscoveryUtil` 类 | 该类是"扫本地 config/plugin 目录"的唯一入口，已无调用方 |
| `TableSchemaServiceImpl` 构造器改为直接用 `DataTypeConvertorFactory()` | 不再需要 URLClassLoader 加载 Sink 插件 jar |
| `seatunnel-engine-client` → `seatunnel-engine-core` | 只用到 `JobStatus`/`JobResult` 两个枚举，不再拉整套 Hazelcast 客户端 |
| `engine-core` 排除 `seatunnel-hazelcast-shade` / `seatunnel-hazelcast` | 省 ~15 MB |
| `seatunnel-common` 排除 `seatunnel-arrow` | Arrow 只在本地执行作业时用，省 ~17 MB |
| 清理 `JobExecutorServiceImpl` 里 `ClientConfig` / `SeaTunnelClient` / `YamlSeaTunnelConfigBuilder` 等死 import | 编译期就会暴露，删掉后才能去掉对应依赖 |
| `spring-boot-starter-test` 由 `provided` 改为 `test` | 测试库（assertj/mockito/byte-buddy/junit）13.6 MB 不再进 fat jar |
| `seatunnel-datasource-client` 保留 shade，但排除 Web 端不用的运行时 | 客户端 35.7 MB → 13.15 MB；应用 fat jar 109.5 MB → 86.9 MB |

**实测**：`seatunnel-app-3.1.0-SNAPSHOT-exec.jar` 从 **170.4 MB → 109.5 MB → 86.9 MB**，
删除 `target` 后全量重建约 4 分钟，增量构建约 16 秒。

其中 13.6 MB 来自测试库泄漏：`spring-boot-starter-test` 在 app 模块里是 `provided`，
被 repackage 一起打进了 fat jar（assertj + mockito + byte-buddy 8.8MB + junit + hamcrest）。
改成 `test` 作用域后，应用 jar 中 `org/assertj/`、`net/bytebuddy/`、`org/junit/`、
`org/mockito/`、`org/hamcrest/`、`org/objenesis/` 类数量均为 **0**。

`datasource-client` 先验证了方案 A（完全移除 shade，客户端降到约 0.06 MB），再按方案 B
保留自包含 jar，并排除 `eclipse-collections`、`arrow`、`scala`、`netty`、`prometheus`、
`flatbuffers` 等运行时不用的依赖。`seatunnel-arrow` 自身是包含 Arrow 和 Eclipse Collections
的胖 jar，必须按 artifact 整体排除，不能只排除类所属包。

方案 B 产物检查：客户端 jar 中 `net/bytebuddy/`、`org/assertj/`、`org/eclipse/collections/`、
`org/apache/arrow/`、`scala/`、`io/netty/` 类数量均为 **0**；插件动态加载仍通过
`run/datasource/*-shaded.jar` 提供，不依赖客户端 shade 这些重型运行库。

**剩余大头**：

| 依赖 | 压缩后体积 | 说明 |
|------|-----------|------|
| `seatunnel-transforms-v2` | 11.6 MB | `SchemaDerivationServiceImpl` 用了 `SQLTransform`，暂时删不掉 |
| `scala-library` | 约 5.2 MB | 仍由 transforms 等模块带入 |

**验证**（方案 B 产物，PG profile 重启）：启动 ✅（13.0 秒）/ 登录 ✅ /
连接器 46 source + 44 sink + 8 transform ✅ / 连接器表单 ✅ /
数据源插件 14 个（11 JDBC/CDC + S3 + Kafka + ElasticSearch）✅ /
`JDBC-Postgres` 动态表单 ✅ / 数据源列表 ✅ / `local-pg` 实际连通与库列表 ✅ /
作业定义分页 ✅ / 用户分页 ✅。日志中没有因排除依赖导致的
`NoClassDefFoundError` / `NoSuchMethodError`；仅有未提供插件的 Console、MongoDB、FakeSource
可选类缺失警告。

> PG profile 的启动验证需要本机 `SEATUNNEL_DB_USER` / `SEATUNNEL_DB_PASSWORD`；
> 默认值不一定等于实际实例凭据。不要把实际密码写入仓库，使用环境变量或命令行参数覆盖即可。

> 构建注意：本机 `JAVA_HOME` 指向 JDK 8，跨模块打包要显式切 17；
> Windows 下增量编译偶尔卡在删除旧 class（文件被占用），加
> `-Dmaven.compiler.useIncrementalCompilation=false` 可绕过。

- ✅ `docker/backend.dockerfile` 已换 `eclipse-temurin:17-jre-alpine`，端口改为 8801，启动脚本增加前台 `run` 模式；已用 Kiri 构建并运行验证
- ✅ 安装包已解压启动验证（H2 profile、UI、登录、46 个 source）
- ✅ `build.sh code` 已加 `-Dmaven.test.skip=true` 与 spotless skip，避免测试执行依赖外部服务和 CRLF 导致打包失败
- ✅ `seatunnel-app` 的 repackage 改用 `exec` classifier，普通 jar 供 `libs/` 使用，修复 `ClassNotFoundException: SeatunnelApplication`

## 验证清单（每阶段跑一遍）

```bash
# 1. 编译
mvn -s /g/code/seatunnel-console/build/settings.xml -DskipTests -Dspotless.check.skip=true \
    -pl seatunnel-server/seatunnel-app -am compile

# 2. 启动（H2 内存库，不需要 MySQL；端口 8801）
java -jar seatunnel-server/seatunnel-app/target/seatunnel-app-*.jar \
     --spring.profiles.active=h2 --server.port=8801

# 3. 冒烟
curl -s localhost:8801/seatunnel/api/v1/engine/type
```

> SQL 层（Mapper 语句改写、分页参数顺序、DDL 类型转换、注解式 Mapper 核查）的逐条对照见
> [`docs/PG-SQL-CHANGES.md`](./PG-SQL-CHANGES.md)。

## 已知约束

1. **MySQL 不可用**：本机 3306 的 MySQL 在容器里，`root/123456` 被拒（`Access denied for user 'root'@'172.18.0.1'`）。
   所以验证阶段用 H2 内存库；要连 PG 得先确认 PG 的库与账号。
2. **引擎 2.3.11 jar 仍在依赖里**（P2 完成前），它们只是编译期脚手架，运行时不参与（因为不再调用 Hazelcast）。
3. **spotless 检查**：fork 的换行是 CRLF，`mvn` 默认会因格式检查失败，必须加 skip 参数。
