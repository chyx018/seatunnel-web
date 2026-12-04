# PostgreSQL 迁移：SQL 语句与参数顺序对照

> 对应分支：`dev/engine-rest-v2`
> 对应范围：元数据库从 MySQL 迁到 PostgreSQL 时，`MyBatis Mapper` 里必须改的写法。
> 本文只讲 SQL 层，不含引擎对接（REST v2）与框架升级部分，那两块见 `docs/MIGRATION.md`。

---

## 1. 一句话结论

MySQL 方言里只有四类东西在 PG 上会直接报错，加上一处框架级方言配置，其余 SQL 都能原样跑：

| # | 方言点 | MySQL 写法 | PostgreSQL 写法 | 不改的后果 |
|---|--------|-----------|----------------|-----------|
| 1 | 标识符引用 | `` `user` `` | `"user"` | PG 把反引号当语法错误：`syntax error at or near "\`"` |
| 2 | 分页 | `limit #{start}, #{offset}` | `limit #{offset} offset #{start}` | PG 不认逗号：`LIMIT #,# is not supported` |
| 3 | 参数类型推断 | `#{name} IS NULL` | `cast(#{name} as varchar) IS NULL` | PG 无法推断 `$1` 类型：`could not determine data type of parameter $1` |
| 4 | 自增主键 | 显式插 `id=null` 也能自增 | `id` 必须整列省略 | `null value in column "id" violates not-null constraint` |
| 5 | MyBatis-Plus 分页方言 | `new PaginationInnerInterceptor(DbType.MYSQL)` | `new PaginationInnerInterceptor()`（自动识别） | `IPage` 查询仍生成 `limit a, b`，PG 语法错 |

第 2 条就是"参数顺序"问题的来源，见第 3 节。

---

## 2. 影响面

SQL 文本的改动全部落在 `seatunnel-server/seatunnel-app/src/main/resources/org/apache/seatunnel/app/dal/mapper/` 下的 XML，共 9 个文件；另有 1 处框架配置（`MybatisPlusConfig.java`）：

| 文件 | 改动类型 | 涉及语句 |
|------|---------|---------|
| `UserMapper.xml` | 引号 + 分页 + 参数类型 | 11 处 `"user"`、`selectBySelectiveAndPage`、`queryUserNames` |
| `WorkspaceMapper.xml` | 参数类型 | `getWorkspaceNames` |
| `RoleMapper.xml` | 引号（保留字） | `insert`、`selectByRole` |
| `RoleUserRelationMapper.xml` | 自增主键列 | `insert` |
| `UserLoginLogMapper.xml` | 引号 + jdbcType | `insert` |
| `JobMapper.xml` | 引号 | `insert`、`selectJobDefineList`、`queryJobDefineList` |
| `JobInstanceMapper.xml` | 引号 | `Base_Column_List`、`queryJobInstanceListPaging` |
| `JobMetricsMapper.xml` | 引号 | `insert`、`insertBatchMetrics` |
| `DataSourceMapper.xml` | 引号 | `Base_Column_List`、`updateByPrimaryKeySelective` |
| `config/MybatisPlusConfig.java` | 分页方言 | `PaginationInnerInterceptor` 去掉写死的 `DbType.MYSQL` |
| `domain/request/BasePageReq.java` | 分页参数边界 | `getRealPageNo()` 对负数夹紧 |

DDL 侧新增 `script/seatunnel_server_pg.sql`（14 张表 + 4 条幂等种子数据），规则见第 5 节。

> 为什么 Mapper 接口和 DAO 一行不动：`#{}` 的取值靠 `@Param` 名字或属性名，与数据库无关；
> 真正跟数据库绑死的是 **SQL 文本**。所以迁移时 Java 侧只动了框架层的两处分页配置（第 4.3 节），
> 业务代码零改动，回滚成本最低。

---

## 3. 参数顺序：`limit` 那两个参数到底谁是谁

这是本次唯一"改了参数落位"的地方，也是唯一容易改错的地方。

### 3.1 先看现象

`UserMapper.xml` 原写法（MySQL）：

```xml
limit #{start,jdbcType=INTEGER}, #{offset,jdbcType=INTEGER}
```

按 MySQL 语法 `LIMIT a, b` 的含义是 **跳过 a 行、取 b 行**，对应关系是：

| XML 里的占位符 | 调用方实际传的值 | MySQL 语义 |
|---|---|---|
| `#{start}` | `realPageNo * pageSize`（`realPageNo` 从 0 起） | 跳过的行数（偏移量） |
| `#{offset}` | `pageSize` | 返回的行数（页大小） |

也就是说：**形参名和它的语义是反的**。`start` 干的是 offset 的活，`offset` 干的是 limit 的活。这是上游代码的历史遗留，不是本次迁移引入的。

### 3.2 只换关键字会错

PG 的语法是 `LIMIT 行数 OFFSET 跳过行数`。如果只是把逗号换成空格、占位符位置照抄：

```sql
-- 错误写法：关键字对了，语义错位
limit #{start} offset #{offset}
```

以 `pageSize=10`、`realPageNo` 取 0/1/2 代入（`start = realPageNo * 10`）：

| realPageNo | start | offset | 错误写法生成 | 实际结果 | 期望 |
|---|---|---|---|---|---|
| 0 | 0 | 10 | `limit 0 offset 10` | 取 0 行 → 空列表 | 第 1–10 条 |
| 1 | 10 | 10 | `limit 10 offset 10` | 第 11–20 条 | 第 11–20 条（碰巧对） |
| 2 | 20 | 10 | `limit 20 offset 10` | 取 20 行 → 页大小翻倍 | 第 21–30 条 |

第一页直接空白，第二页碰巧对，第三页多返回一倍 —— 这种"半对"的错误最难在测试里发现。

### 3.3 正确写法

```xml
limit #{offset,jdbcType=INTEGER} offset #{start,jdbcType=INTEGER}
```

占位符位置整体对调，语义各自归位：

| XML 占位符 | 形参名 | 调用方实参 | PG 落位 | PG 语义 |
|---|---|---|---|---|
| 第 1 个 | `offset` | `pageSize` | `LIMIT` 后 | 返回行数 |
| 第 2 个 | `start` | `realPageNo * pageSize` | `OFFSET` 后 | 跳过的行数 |

实际生成的 SQL：

| realPageNo | pageSize | 生成 SQL | 结果 |
|---|---|---|---|
| 0 | 10 | `limit 10 offset 0` | 第 1–10 条 |
| 1 | 10 | `limit 10 offset 10` | 第 11–20 条 |
| 2 | 10 | `limit 10 offset 20` | 第 21–30 条 |

### 3.4 为什么改 SQL 顺序就够，不用改 Java 签名

MyBatis 绑定参数时看两件事：

1. **值从哪来** —— 由 `#{}` 里的名字决定（`@Param("start")` / `@Param("offset")`），与位置无关；
2. **值往哪塞** —— 由 `#{}` 在 SQL 文本里出现的先后决定，依次对应 JDBC 的 `$1, $2, ...`。

所以把两个 `#{...}` 在文本里对调，就等于把 `$1/$2` 的绑定对象对调，而 `UserMapper` 的接口签名、`UserDaoImpl` 的调用（`pageNo * pageSize, pageSize`）都不用动：

```java
// UserMapper.java：保持不变（名字确实是反的，但改名字要同步 DaoImpl，属于后续清理）
List<User> selectBySelectiveAndPage(
        @Param("user") User user, @Param("start") int start, @Param("offset") int offset);
```

```java
// UserDaoImpl.java:104：保持不变（这里的 pageNo 已是 0 基，即 BasePageReq.getRealPageNo()）
userMapper.selectBySelectiveAndPage(user, pageNo * pageSize, pageSize);
```

> **建议（未做）**：P4 阶段把形参改名为 `offset` / `limit`，同时改 `UserDaoImpl`、`ScriptDaoImpl` 两处调用。
> 现在不改，是为了让"迁移"和"重构"两个变更互不干扰、可单独回滚。

---

## 4. 逐语句清单

### 4.1 标识符：反引号 → 双引号

**改法**：`` `xxx` `` → `"xxx"`，且保持全小写（PG 的双引号是大小写敏感的，全小写才和 MySQL 的小写标识符行为一致）。

`UserMapper.xml` 全文件 11 处 `"user"`，逐条如下：

| 语句 | 改动点 |
|------|--------|
| `Base_Column_List` | `"password"` `"status"` `"type"` |
| `insert` | `insert into "user" (...)` |
| `updateByPrimaryKey` / `updateStatus` | `update "user"` |
| `deleteByPrimaryKey` | `delete from "user"` |
| `selectByPrimaryKey` / `selectBySelectiveAndPage` / `selectByName` / `selectByNameAndPasswd` / `queryEnabledUsers` / `queryUserNames` | `from "user"` |
| `selectBySelectiveAndPage` / `countBySelective` | `and "username" = ...` |

其它文件的保留字/易撞名表：

| 文件 | 被引起来的标识符 | 原因 |
|------|-----------------|------|
| `RoleMapper.xml` | `"role"`、`"type"` | `ROLE`、`TYPE` 在 PG 里是保留/半保留字 |
| `UserLoginLogMapper.xml` | `"user_login_log"`、`"token_status"` | 统一风格，避免大小写歧义 |
| `JobMapper.xml` | `"t_st_job_definition"`、`"name"`、`"description"`、`"job_type"`、`"user"` | `name` 在部分 PG 版本/函数参数上下文里易冲突 |
| `JobInstanceMapper.xml` | `"user"`（`LEFT JOIN "user" cu`） | 表名本身是保留字 |
| `JobMetricsMapper.xml` | `"t_st_job_metrics"`、`"create_user_id"` 等 | 统一风格 |
| `DataSourceMapper.xml` | `"t_st_datasource"` 及其全部列 | 统一风格 |

**为什么 MySQL 端口径没坏**：默认 profile 的 JDBC URL 追加了 `sql_mode=ANSI_QUOTES`

```
jdbc:mysql://localhost:3306/seatunnel?...&sql_mode=ANSI_QUOTES
```

`ANSI_QUOTES` 让 MySQL 也把双引号当标识符引用（而不是字符串），于是同一份 XML 在 MySQL 和 PG 上都能跑，不必维护两套 Mapper。

> 注意：开了 `ANSI_QUOTES` 之后，MySQL 里原本用双引号写的**字符串字面量**会失效。本仓库 XML 里没有这种写法，已全局搜索确认。

---

### 4.2 参数类型推断：`cast(... as varchar)`

**问题语句**：`UserMapper.queryUserNames`

```xml
<!-- 改动前 -->
where #{searchName} IS NULL OR username LIKE concat('%', #{searchName}, '%')
```

```xml
<!-- 改动后 -->
where cast(#{searchName} as varchar) IS NULL
   OR username LIKE concat('%', cast(#{searchName} as varchar), '%')
```

`WorkspaceMapper.getWorkspaceNames` 同样处理：

```xml
<!-- 改动前 -->
where #{searchName} IS NULL OR workspace_name LIKE concat('%', #{searchName}, '%')
<!-- 改动后 -->
where cast(#{searchName} as varchar) IS NULL
   OR workspace_name LIKE concat('%', cast(#{searchName} as varchar), '%')
```

**根因**：MySQL 是"客户端拼 SQL + 服务端宽松推断"，`?` 传 null 也能跑。PG 走扩展查询协议，服务端在 prepare 阶段就要确定每个 `$n` 的类型；一个既出现在 `IS NULL` 又出现在 `concat()` 里的 null 参数，没有任何上下文能推断出类型，直接抛：

```
ERROR: could not determine data type of parameter $1
```

`cast(... as varchar)` 给这个参数钉死类型，服务端就能 prepare 了。PG 里不带长度的 `varchar` 等价于 `text`，与 `username`（`varchar(255)`）比较、拼接都不需要额外转换。

**副作用**：`#{searchName}` 在 SQL 里出现两次，会被绑定成两个独立参数（`$1`、`$2`），值相同。PG 允许，代价可忽略。

---

### 4.3 分页：见第 3 节

只有 `UserMapper.selectBySelectiveAndPage` 一处手写分页。

其余分页走 MyBatis-Plus 的 `IPage`（如 `DatasourceMapper.selectDatasourceByParam`），由 `PaginationInnerInterceptor` 生成方言 SQL。**这里有个隐式方言绑定**：

```java
// MybatisPlusConfig.java：改动前
interceptor.addInnerInterceptor(new PaginationInnerInterceptor(DbType.MYSQL));
```

写死 `DbType.MYSQL` 时，MP 无脑拼 MySQL 的 `limit a, b`，切到 PG 一样会撞 `LIMIT #,# is not supported`。改成不指定方言，让它按连接的 JDBC URL 自动识别：

```java
// MybatisPlusConfig.java：改动后
interceptor.addInnerInterceptor(new PaginationInnerInterceptor());
```

这类"SQL 不存在于任何 XML、由框架运行时拼出来"的分页，光搜 Mapper 是搜不到的，迁移时必须单独过一遍框架配置。

#### 负偏移量：PG 不宽容

分页参数还有一处隐式差异。`BasePageReq` 把 1 基页号转 0 基：

```java
public int getRealPageNo() { return pageNo - 1; }
```

前端在边界情况下会传 `pageNo=0`，这里就得到 `-1`，乘 `pageSize` 后 SQL 里的偏移量是负数。

| 数据库 | `OFFSET -10` 的行为 |
|--------|---------------------|
| MySQL | 静默按 0 处理，返回第一页（所以历史上前端传 0 也没人发现） |
| PostgreSQL | 直接报错 `ERROR: OFFSET must not be negative` |

改法是在唯一的换算出口夹紧，所有分页接口一次修完：

```java
public int getRealPageNo() { return Math.max(pageNo - 1, 0); }
```

---

### 4.4 自增主键：`insert` 的列清单

**问题语句**：`RoleUserRelationMapper.insert`

```xml
<!-- 改动前：id 显式入列，值为 null -->
insert into role_user_relation (id, role_id, user_id)
values (#{id,jdbcType=INTEGER}, #{roleId,jdbcType=INTEGER}, #{userId,jdbcType=INTEGER})
```

```xml
<!-- 改动后：id 为 null 时整列省略 -->
insert into role_user_relation
<trim prefix="(" suffix=")" suffixOverrides=",">
  <if test="id != null">id,</if>
  role_id,
  user_id,
</trim>
<trim prefix="values (" suffix=")" suffixOverrides=",">
  <if test="id != null">#{id,jdbcType=INTEGER},</if>
  #{roleId,jdbcType=INTEGER},
  #{userId,jdbcType=INTEGER},
</trim>
```

**根因**：DDL 里 `id` 是 `generated by default as identity`。PG 的 identity 只在"列被省略"或"显式写 `DEFAULT`"时才生效；**显式传 NULL 会当成真的 NULL 去插**，于是撞 not-null 约束：

```
ERROR: null value in column "id" of relation "role_user_relation" violates not-null constraint
```

MySQL 的 `AUTO_INCREMENT` 恰好相反：显式插 NULL 也会自增，所以这个问题在 MySQL 上永远暴露不出来。

**触发路径**：`POST /seatunnel/api/v1/user`（新增用户）→ 先插 `"user"`，再插 `role_user_relation` → 第二步炸。表现为"新建用户报 Unknown exception"，且用户表里已经留下一条脏数据（因为两步不在同一事务里）。

**为什么用 `<trim>` 而不是直接删掉 id**：保留"调用方显式指定 id"的能力（比如数据导入），同时让默认路径走 identity，MySQL/PG 行为一致。

**其它 insert 已经是安全的**（`"user"`、`"role"`、`"user_login_log"` 的 insert 本来就没把 `id` 写进列清单），无需改动。

---

## 5. DDL 转换规则（`script/seatunnel_server_pg.sql`）

由 `seatunnel_server_mysql.sql` 机器转换生成（正则解析 `CREATE TABLE` 块），规则如下：

| MySQL | PostgreSQL | 说明 |
|-------|-----------|------|
| `bigint(20)` | `bigint` | 括号里的显示宽度 PG 不支持 |
| `int(11)` | `integer` | 同上 |
| `tinyint(1)` | `boolean` | 语义就是布尔，如 `token_status` |
| `tinyint`（无宽度） | `smallint` | **不能写 `tinyinteger`**，PG 无此类型（踩过） |
| `timestamp(3)` / `datetime(3)` | `timestamptz(3)` | 保留毫秒精度 |
| `mediumtext` / `longtext` | `text` | |
| `json` | `jsonb` | |
| `AUTO_INCREMENT` | `generated by default as identity` | 配合 4.4 的列省略写法 |
| `CHARACTER SET` / `COLLATE` | 删除 | 由库级 encoding 统一决定 |
| `ENGINE` / `ROW_FORMAT` / `COMMENT` | 删除 | 存储引擎选项 |
| `ON UPDATE CURRENT_TIMESTAMP` | 删除 | PG 无此列选项，靠应用侧写 `update_time` |

**表名前后的引号**：`user`、`workspace`、`role` 等保留字表统一加双引号，与 Mapper 保持一致。

**id 策略不是全表统一**：`role` / `role_user_relation` / `"user"` / `user_login_log` / `workspace` 用 identity（业务上不需要预知 id）；`t_st_*` 系列用 `bigint not null` 由应用侧生成雪花 id，**不能**给它们加 identity，否则插入时显式 id 与序列会打架。

**种子数据幂等**：4 条 `insert ... select ... where not exists (...)`，`spring.sql.init.mode=always` 每次启动都会执行，所以必须幂等。`admin/admin` 的密码哈希是 `md5("seatunnel" + "admin")` = `7f97da8846fed829bb8d1fd9f8030f3b`（`defaultSalt=seatunnel`）。

---

## 6. 注解式 Mapper 核查结论（ScriptMapper）

**结论：本 fork 里没有任何注解式 SQL；`ScriptMapper` 等脚本相关代码已在本轮删除。**

核查过程与证据（迁移前）：

| 核查项 | 结果 |
|--------|------|
| `ScriptMapper.java` 是否带 `@Select`/`@Insert`/`@Update`/`@Delete` | 没有。只有 `@Param`（参数命名），不含 SQL |
| 是否存在 `ScriptMapper.xml` | 不存在。`resources/.../dal/mapper/` 下 14 个 XML 里没有 `Script*.xml`，基线提交 `b85d52b` 里也没有（从未有过，不是被删） |
| 全仓是否存在注解 SQL | `grep -rn "@Select\|@Insert\|@Update\|@Delete"` 只命中 Spring MVC 的 `@DeleteMapping`，无一处 MyBatis 注解 SQL |
| schema 里是否有 `t_st_script` 等表 | 没有。MySQL/PG 两版 DDL 都无 script 相关表 |
| 上游入口是否可用 | `ScriptController.java` 整个类被注释掉，`IScriptDao` 无任何注入点 |

也就是说，`ScriptMapper`、`ScriptParamMapper`、`ScriptJobApplyMapper` 这三个接口属于**没有 SQL、没有表、没有调用方**的死代码（`ScriptDaoImpl` 里还在用，但 `IScriptDao` 本身没人注入）。它们不会在启动时报错（MyBatis 只在方法被调用时才校验语句是否存在），但一旦有人把 script 功能打开，会立刻抛：

```
org.apache.ibatis.binding.BindingException:
Invalid bound statement (not found): ...ScriptMapper.selectByPrimaryKey
```

**处置（已完成）**：
- 采用方案 A：删除 `ScriptController`、三个 Mapper/DAO/实体、相关 DTO/Enum/Req/Res 共 30+ 个文件；
- 全量编译 `mvn -pl seatunnel-server/seatunnel-app -am package` 通过。
- 如果以后要恢复 script 功能，需要重新设计 ①三张表的 DDL ②三个 Mapper 的 XML（按第 2–4 节的规则写成 PG 兼容）。

同类"无 SQL 的纯接口 Mapper"还有 `ProcessTaskRelationMapper`、`SchedulerConfigMapper`（属于已下线的 DolphinScheduler 调度链路），同样不建议在本次迁移中动。

---

## 7. 验证记录

环境：`PG 5432/seatunnel` + 后端 `8801`（`--spring.profiles.active=pg`）。

| 验证项 | 语句 | 结果 |
|--------|------|------|
| 登录 | `selectByNameAndPasswd`（`"user"`） | ✅ admin/admin 返回 token |
| 工作空间下拉 | `getWorkspaceNames`（cast + 引号） | ✅ 返回 `default` |
| 用户列表分页 | `selectBySelectiveAndPage`（`limit ... offset ...`） | ✅ `pageNo=1` 返回第 1 页；`pageNo=2` 返回空页；`pageNo=0` 不再报负偏移 |
| 新增用户 | `"user"` insert（identity 回填）+ `role_user_relation` insert | ✅ 返回 `{"id":4}`，PG 下 `useGeneratedKeys` 能正确回填 id；验证后已删除 |
| 删除用户 | `deleteByUserId` + `deleteByPrimaryKey` | ✅ 测试数据清理干净，列表回到只剩 admin |
| 数据源列表（IPage） | MP 自动方言生成分页 | ✅ 空表下 count + limit 均正常执行，说明自动识别到 PG 方言 |
| 建表 | `spring.sql.init.mode=always` 执行 pg.sql | ✅ 14 张表 + 种子数据，反复重启不重复插入 |

> 注意构建环境：本机 `JAVA_HOME` 指向 JDK 8，直接 `./mvnw package` 会在个别模块报
> `无效的目标发行版: 17`。打包前需 `set JAVA_HOME=G:\Apps\jdk-17\jdk-17.0.21.1+2`（或临时 `export`）。
> 另外 `-DskipTests` 仍会编译测试代码，跨模块打包建议用 `-Dmaven.test.skip=true`。

复现命令：

```bash
TOKEN=$(curl -s -X POST http://localhost:8801/seatunnel/api/v1/user/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin"}' | jq -r .data.token)

curl -s -X POST http://localhost:8801/seatunnel/api/v1/user \
  -H "Content-Type: application/json" -H "token: $TOKEN" \
  -d '{"username":"pg_probe","password":"pg_probe_123","status":0,"type":1}'
```

---

## 8. 遗留问题（本次未处理）

| 问题 | 影响 | 处理建议 |
|------|------|---------|
| `UserMapper.selectBySelectiveAndPage` 形参名 `start`/`offset` 语义相反 | 可读性差，后人容易改错 | P4 重命名为 `offset`/`limit`，同步 `UserDaoImpl` |
| `DatasourceMapper.selectDatasourceByParam` 里用了 `datasource_id` 列 | `t_st_datasource` 无此列，`datasourceId != null` 时才会炸 | 上游 bug，改为 `id` |
| `DataSourceMapper.xml` 文件名与接口名 `DatasourceMapper` 大小写不一致 | 不影响加载（按 `mapper-locations` 通配），仅易混淆 | 顺手改名 |
| `t_st_*` 表 id 由应用生成 | PG 下无 identity 校验，重复 id 只能靠主键冲突暴露 | 保持现状 |
| 三个 script 系列 Mapper 无 SQL | 死代码，见第 6 节 | ✅ 已删除 |
