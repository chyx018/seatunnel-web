# 连接器元数据：从"扫本地插件目录"改为"问引擎"

> 分支 `dev/engine-rest-v2`，对应 `docs/MIGRATION.md` P2 的最后一个尾巴。
> 关联文档：SQL 层改写见 `PG-SQL-CHANGES.md`。

---

## 1. 问题

迁移前 Web 端拿连接器列表和表单的方式是：在本机 `connectors/` 目录下设一个类加载器，扫所有插件 jar，
从 2.3.11 的 `OptionRule` 里反射出每个连接器的选项，再转成动态表单。

3.1.0 之后这条路有三个硬阻塞：

| 阻塞 | 现象 |
|------|------|
| Web 端不再持有插件 jar | 目录为空 → 连接器列表空 → 数据源创建抽屉没东西可选 |
| Web 编译依赖还是 `seatunnel-api:2.3.11` | 就算拿到 3.1.0 的 connector jar，类也加载不起来（`NoSuchMethodError`） |
| 引擎跑在别的机器/容器里 | 本机根本没有那份插件目录（本环境引擎在 VMware 虚机里，只转发 8090） |

所以只能改走 REST：引擎的 `GET /option-rules?type=&plugin=` 会返回连接器的 `OptionRule` JSON。

---

## 2. 数据流

```
plugin-mapping.properties (classpath，候选名单 + artifactId)
        │
        ▼
每个候选：GET /option-rules?type=source&plugin=Jdbc
        │  并发 6 线程，单个失败只跳过
        ▼
JSON ──解析──► 2.3.11 的 OptionRule ──SeaTunnelOptionRuleWrapper──► FormStructure
        │                                                              │
        └──────────────► ConnectorInfo(pluginIdentifier, artifactId) ──┘
                                    │
                                    ▼
                        EngineConnectorMetadataService（快照 + 30 分钟 TTL）
                                    │
                                    ▼
                            ConnectorCache（门面，签名不变）
                                    │
                    ConnectorService / DatasourceService / 前端
```

**为什么名单要"探测"**：引擎没有"列出所有插件"的接口，`/option-rules` 必须指定 `plugin`。
所以先用 classpath 里的 `plugin-mapping.properties` 拿到候选名字，逐个探：探测成功 = 该引擎装了；
引擎回 `status=FAIL` = 跳过。这样名单自动跟随引擎实际安装情况，不用维护两份清单。

`plugin-mapping.properties` 里没有 transform 段，所以 transform 名单在代码里兜底
（`DEFAULT_TRANSFORMS`：Sql / FieldMapper / FilterRowKind / Replace / Copy / MultiFieldSplit /
JsonPath / Split / TableRename），同样靠探测过滤。

名单还可以用系统属性追加：`-Dseatunnel.web.engine.extra-plugins=source:Doris,sink:Doris`。

---

## 3. 代码改动

| 文件 | 改动 |
|------|------|
| `thirdparty/engine/EngineConnectorMetadataService.java` | 新增。拉取、解析、缓存连接器元数据，后台线程预热 |
| `bean/connector/ConnectorCache.java` | 重写。去掉本地插件扫描，改为委托上面的服务；对外方法签名一字未改 |

上层 `ConnectorServiceImpl` / `DatasourceServiceImpl` / `TableSchemaServiceImpl` 全部零改动。

### 3.1 JSON → OptionRule 的还原规则

引擎 3.1 的载荷（`/option-rules` 返回体）：

```json
{"engineType":"seatunnel","pluginType":"source","pluginName":"Jdbc",
 "optionRule":{
   "optionalOptions":[{"key":"fetch_size","type":"java.lang.Integer","defaultValue":0,
                       "description":"...","fallbackKeys":[]}],
   "requiredOptions":[{"ruleType":"ABSOLUTELY_REQUIRED","options":[{...}]}],
   "conditionRules":[{"expression":"'auth_type' == API_KEY",
                      "expressionTree":{"condition":{"option":{...},"expectValue":"API_KEY"}},
                      "optionRule":{"requiredOptions":[...]}}],
   "valueConstraints":[...]}}
```

还原逻辑：

| JSON | 还原成 | 说明 |
|------|--------|------|
| `optionalOptions[]` | `OptionRule.Builder.optional(...)` | 直接映射 |
| `requiredOptions[].ruleType = ABSOLUTELY_REQUIRED` | `.required(...)` | 表单里会加"必填"校验 |
| `BUNDLED` | `.bundled(...)` | 一组字段要么都填要么都不填 |
| `EXCLUSIVE` | `.exclusive(...)` | 互斥 |
| `conditionRules[]` | `.conditional(控制字段, 期望值, 依赖字段...)` | 只还原单条件（字段 == 值）；多条件 and/or 取第一个，其余降级为普通可选字段 |
| `valueConstraints[]` | 忽略 | 3.1 新增的表达式约束，2.3.11 模型里没有对应物；非法值靠引擎提交时报错兜底 |

字段类型映射（决定表单控件是什么）：

| JSON `type` | 表单控件 |
|-------------|---------|
| `java.lang.Boolean` | 下拉 true/false |
| `java.lang.Integer` / `Long` / `Double` / `Float` / `BigDecimal` / `String` | 文本输入（`password` 字段自动变密码框；默认值含换行变多行） |
| `java.util.List<...>` / `java.util.Map<...>` | 多行文本 |
| 其它（枚举类、自定义类、匿名内部类） | **退化成普通文本输入** |

---

## 4. 精度损失（必须知道）

REST 载荷比内存里的 `OptionRule` 少信息，仍有一处限制：

1. **单选/枚举的候选值取决于引擎是否返回 `optionValues`**。新版 3.1 的
   `/option-rules` 会在选项里带 `optionValues`，本仓库已把它还原成 `SingleChoiceOption`
   （前端渲染为下拉框）。当前验证用的引擎构建（`3.1.0`，git `2d3983a`）不返回该字段，
   因此 Web 端会从 `${ST_WEB_BASEDIR_PATH}/connectors/*.jar` 反射枚举常量兜底。
   实测 `FakeSource.string.fake.mode` 已渲染为 `RANGE/TEMPLATE` 下拉框。
   没有对应连接器 jar 的 3.1 新连接器仍会退化为文本输入。
2. **`valueConstraints` 不做前端校验**。例如 "`start_mode.timestamp` 只在 `start_mode=timestamp` 时有效"
   这类约束不会体现在表单上，填错要到提交作业时由引擎报错。

> 37 个连接器 jar 合计约 1.1 GB，直接打进 fat jar 会让包从 87 MB 涨到 1.2 GB，
> 所以不在 Maven 依赖里内置。分发包提供空的 `connectors/` 目录，容器部署时可挂载该目录。
> 这些 jar 只用于反射枚举，不参与作业执行。

个别连接器的选项类型是匿名内部类，引擎序列化出来是 `...OptionBuilder$13$1@38dad05e` 这种
不可解析的字符串，没有 `optionValues` 时同样按 String 处理。

---

## 5. 数据源插件目录（另一个子系统，别混淆）

连接器元数据走 REST 解决了"选连接器"的问题，但数据源页面还有一个独立机制：
`DataSourceClient` 用自定义类加载器从磁盘加载 `datasource-*.jar`（JDBC/CDC/Kafka/ES 的瘦客户端，
要在 Web 进程里真连库、查库表结构），这是**不能**走 REST 的。

它按下面的顺序取第一个存在的目录（`AbstractDataSourceClient.resolvePluginDirectory()`）：

```
1. ${ST_WEB_BASEDIR_PATH}/datasource   （环境变量，其次同名系统属性）
2. ${SEATUNNEL_HOME}/datasource
3. ${user.dir}/datasource              （进程工作目录）
4. ${user.dir}/run/datasource          （本仓库的本地布局）
```

一个都不存在时打一条 WARN 并退回旧行为的 `/datasource`——这时只有随客户端 jar 打包的 S3 可用，
页面上"数据源类型"会只剩文件类有内容。实际生效的目录看日志：
`数据源插件目录: G:\code\seatunnel-web\run\datasource`。

本机做法：

```bash
# 1. 先构建数据源插件（产物是 -shaded.jar，带依赖）
./mvnw -Dmaven.test.skip=true -pl seatunnel-datasource/seatunnel-datasource-plugins -amd package

# 2. 收集到一个目录
mkdir -p run/datasource
cp seatunnel-datasource/seatunnel-datasource-plugins/*/target/*-shaded.jar run/datasource/

# 3. 启动时指定（可选：在仓库根目录启动时第 4 条兜底已经能命中）
ST_WEB_BASEDIR_PATH=G:/code/seatunnel-web/run java -jar ... --spring.profiles.active=pg
```

jar 名要匹配 `DatasourceLoadConfig.classLoaderJarName` 的前缀（`datasource-jdbc-mysql-` 等），
`-shaded.jar` 天然满足。缺哪个插件就只影响那一类数据源，日志里是一条
`datasource xxx is error` 的 WARN，不影响其它插件。

---

## 6. 验证记录

环境：引擎 3.1.0 @ `localhost:8090`，Web @ `8801`（pg profile）。

| 验证项 | 结果 |
|--------|------|
| `GET /connector/sources?status=ALL` | ✅ 46 个（探到引擎里真实安装的 source） |
| `GET /connector/sinks?status=ALL` | ✅ 44 个 |
| `GET /connector/transforms` | ✅ 8 个（Sql/Copy/FieldMapper/FilterRowKind/JsonPath/Replace/Split/TableRename） |
| `GET /connector/form?connectorType=source&connectorName=Jdbc` | ✅ 返回完整 FormStructure，含中英文 label/placeholder |
| `GET /datasource/support-datasources?showVirtualDataSource=false` | ✅ type=1 下 5 个：JDBC-Postgres / MySQL / ClickHouse / SQLServer / Oracle |
| `GET /datasource/dynamic-form?pluginName=JDBC-Postgres` | ✅ 返回 url/driver/user/password 表单 |
| `POST /datasource/create` + `check/connect` | ✅ 建 `local-pg` 指向本机 PG，连接测试返回 `true` |
| `GET /datasource/databases?datasourceName=local-pg` | ✅ `[dolphinscheduler, seatunnel_console, seatunnel]` |
| `GET /datasource/tables?...databaseName=seatunnel` | ✅ 列出 `public.role` / `public.t_st_job_*` 等表 |

刷新元数据：`GET /seatunnel/api/v1/connector/sync`（会重新探测一轮，耗时约 3–5 秒）。
缓存 TTL 30 分钟；探测全部失败时保留旧快照，并进入 1 分钟冷却，避免拖慢页面。
