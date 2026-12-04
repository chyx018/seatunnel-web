# Apache SeaTunnel

<img src="https://seatunnel.apache.org/image/logo.png" alt="seatunnel logo" height="200px" align="right" />

[![Backend Workflow](https://github.com/apache/seatunnel/actions/workflows/backend.yml/badge.svg?branch=dev)](https://github.com/apache/seatunnel/actions/workflows/backend.yml)
[![Slack](https://img.shields.io/badge/slack-%23seatunnel-4f8eba?logo=slack)](https://join.slack.com/t/apacheseatunnel/shared_invite/zt-123jmewxe-RjB_DW3M3gV~xL91pZ0oVQ)
[![Twitter Follow](https://img.shields.io/twitter/follow/ASFSeaTunnel.svg?label=Follow&logo=twitter)](https://twitter.com/ASFSeaTunnel)

---
[![EN doc](https://img.shields.io/badge/document-English-blue.svg)](README.md)

SeaTunnel was formerly named Waterdrop , and renamed SeaTunnel since October 12, 2021.

---

So, What we are?

An open-source web console to manage your seatunnel-script, and would push them to any scheduling-system easily.
Click it if your want to know more about our design. 👉🏻[Design](https://github.com/apache/seatunnel/issues/1947)

## Fork notice

This repository is a fork of [apache/seatunnel-web](https://github.com/apache/seatunnel-web).
Compared with the baseline commit `b85d52b` (a snapshot of upstream `main` taken on 2026-12-03),
this fork has been changed to:

- **JDK 17 + Spring Boot 3.5.16** (Spring Framework 6.2, Jakarta EE annotations).
- **PostgreSQL** as an additional metadata store (`pg` profile); H2 and MySQL profiles are still available.
- **SeaTunnel Engine 3.1.0 over REST API v2**, replacing the 2.x Java client / Hazelcast protocol.
- **Connector metadata fetched from the engine** (`GET /option-rules`) instead of scanning local plugin jars.
- **A trimmed distribution**: the application fat jar went from 170.4 MB to about 86.9 MB.

The complete change list, per-commit history and known limitations are in
[FORK-CHANGES.md](FORK-CHANGES.md). SQL-level migration details are in
[docs/PG-SQL-CHANGES.md](docs/PG-SQL-CHANGES.md), framework notes in
[docs/MIGRATION.md](docs/MIGRATION.md), and connector metadata in
[docs/CONNECTOR-METADATA.md](docs/CONNECTOR-METADATA.md).

## Compatibility

| SeaTunnel Web Version | SeaTunnel Version | Doc                                                                          |
|-----------------------|-------------------|------------------------------------------------------------------------------|
| 1.0.3-SNAPSHOT (this fork, `dev/engine-rest-v2`) | 3.1.0 (REST API v2) | [FORK-CHANGES.md](FORK-CHANGES.md) |
| 1.0.3-SNAPSHOT (upstream) | 2.3.11        | [Docs](https://github.com/apache/seatunnel-web/blob/main/README.md)          |
| 1.0.2                 | 2.3.8             | [Docs](https://github.com/apache/seatunnel-web/blob/1.0.2-release/README.md) |
| 1.0.1                 | 2.3.3             | [Docs](https://github.com/apache/seatunnel-web/blob/1.0.1-release/README.md) |
| 1.0.0                 | 2.3.3             | [Docs](https://github.com/apache/seatunnel-web/blob/1.0.0-release/README.md) |

> Note: the compile-time `seatunnel-api` / `seatunnel-engine-core` dependency is still 2.3.11 (used for
> `JobStatus`, `OptionRule`, etc.). Runtime job submission and metadata queries go to a SeaTunnel 3.1.0
> engine over HTTP, so Web and Engine no longer need to share a host or an installation path.

## How to start

### 1 Prerequisites

| Component | Requirement |
|---|---|
| JDK | **17+** for both build and runtime |
| Maven | 3.6+ (or use the bundled `./mvnw`) |
| SeaTunnel Engine | **3.1.0 Zeta** with the HTTP API reachable (default `http://localhost:8090`; override with `SEATUNNEL_ENGINE_BASE_URL`) |
| Metadata database | H2 (in-memory, no setup), PostgreSQL 16 (`pg` profile) or MySQL 8 (default profile) |
| Node.js | 20+ (frontend only; Vite 6) |

This fork submits jobs with `POST /submit-job/upload` and reads job status from `GET /job-info/{id}`,
so SeaTunnel Web and the engine **do not** need the same OS, host or installation path, and no
`hazelcast-client.yaml` or Zeta Client node is required.

Datasource plugins are different: they still run inside the Web process and are loaded from local
`${ST_WEB_BASEDIR_PATH}/datasource/*.jar`.

### 2 Run locally (IDEA or command line)

#### 2.1 Prepare the metadata database

Pick one of the three profiles.

**H2 (fastest, no external database):**

```bash
java -Xmx512m -jar seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar \
  --spring.profiles.active=h2 --server.port=8801
```

The H2 schema is created from `script/seatunnel_server_h2.sql`; the H2 console is at `/h2` (`sa` / `sa`).

**PostgreSQL 16:**

```bash
psql -U postgres -c "create database seatunnel"

export SEATUNNEL_DB_URL=jdbc:postgresql://localhost:5432/seatunnel
export SEATUNNEL_DB_USER=postgres
export SEATUNNEL_DB_PASSWORD=postgres

java -Xmx512m -jar seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar \
  --spring.profiles.active=pg --server.port=8801
```

The `pg` profile runs `script/seatunnel_server_pg.sql` on every start (`spring.sql.init.mode=always`).
The script is idempotent and creates 14 tables plus the `admin/admin` seed user.

**MySQL 8 (upstream default):** create the database, then run
`sh seatunnel-server/seatunnel-app/src/main/resources/script/init_sql.sh` after editing
`seatunnel_server_env.sh`. Keep `sql_mode=ANSI_QUOTES` in the JDBC URL (already configured) so the
same mapper SQL works on both MySQL and PostgreSQL.

#### 2.2 Build

```bash
export JAVA_HOME=/path/to/jdk-17
sh build.sh code
```

To build only the backend module:

```bash
./mvnw -Dmaven.test.skip=true -Dspotless.check.skip=true -Dspotless.apply.skip=true \
  -pl seatunnel-server/seatunnel-app -am package
```

The executable fat jar is written to `seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar`
(about 86.9 MB after dependency trimming). The plain `seatunnel-app-1.0.3-SNAPSHOT.jar` is kept for
`seatunnel-web-dist` to place under `libs/`.

> `build.sh` skips test compilation/execution because the test suite needs external services
> (MySQL, Kafka, Zeta, etc.). After the Jakarta / Boot 3 import fixes, `mvn test-compile` succeeds;
> the spotless skips are useful when the checkout uses CRLF line endings.

#### 2.3 Start the backend

```bash
# SeaTunnel 3.1.0 HTTP API, default http://localhost:8090
export SEATUNNEL_ENGINE_BASE_URL=http://localhost:8090

# Override the bundled development JWT secret in production
export JWT_SECRET=change-me-to-a-long-random-string

# Optional: only needed when datasource plugins are used
export ST_WEB_BASEDIR_PATH=/path/to/run

java -Xmx512m -jar seatunnel-server/seatunnel-app/target/seatunnel-app-1.0.3-SNAPSHOT-exec.jar \
  --spring.profiles.active=pg --server.port=8801
```

Notes:

- `plugin-mapping.properties` is already in `seatunnel-server/seatunnel-app/src/main/resources`.
  You do **not** need to copy it from the engine installation.
- Connector metadata is fetched from the engine at startup (background warm-up) and cached for 30 minutes.
  Refresh it with `GET /seatunnel/api/v1/connector/sync`.
  Extra connector candidates can be added with
  `-Dseatunnel.web.engine.extra-plugins=source:Doris,sink:Doris`.
- There is no `hazelcast-client.yaml` and no need to set `SEATUNNEL_HOME` for job submission.
- To render enum / single-choice options as dropdowns, put connector plugin jars in
  `${ST_WEB_BASEDIR_PATH}/connectors` (the distribution ships an empty `connectors/` directory).
  The console only reflects enum constants from these jars; jobs still run on the engine.
  Do not add all connectors to the fat jar: the 37 jars total about 1.1 GB.
- Default console account: `admin` / `admin`.

#### 2.4 Optional: build datasource plugins

Datasource plugins connect to databases from inside the Web process, so they are still loaded from disk:

```bash
./mvnw -Dmaven.test.skip=true -pl seatunnel-datasource/seatunnel-datasource-plugins -amd package
mkdir -p run/datasource
cp seatunnel-datasource/seatunnel-datasource-plugins/*/target/*-shaded.jar run/datasource/
export ST_WEB_BASEDIR_PATH=$PWD/run
```

#### 2.5 Run the frontend

The frontend migration has started: Vue 3.5 + Vite 6 + Ant Design Vue. The login page, the layout
layer (app root, header menu, sidebar, user dropdown), the datasource list and create/edit pages, the
shared dynamic form, the DAG node configuration and task settings, and the second virtual-table step
are migrated; the remaining views still use naive-ui and will be replaced domain by domain.

```bash
cd seatunnel-ui
npm install
npm run dev
```

Open http://127.0.0.1:5173/login and log in with `admin/admin`.

### 3 Run SeaTunnel Web on a server

#### 3.1 Prepare SeaTunnel Engine 3.1.0

Deploy a SeaTunnel **3.1.0** Zeta engine (build from source or download the 3.1.0 binary package), start it,
and make sure its HTTP API is reachable from the Web node. The Web app defaults to
`http://<engine-host>:8090`; override it with `SEATUNNEL_ENGINE_BASE_URL`. No Zeta Client node is
needed on the Web host: job submission and metadata queries are plain HTTP.

#### 3.2 Build the Web package

```bash
cd seatunnel-web
export JAVA_HOME=/path/to/jdk-17
sh build.sh code
```

The package is written to `seatunnel-web/seatunnel-web-dist/target/apache-seatunnel-web-${project.version}.tar.gz`.

> The Dockerfile uses `eclipse-temurin:17-jre-alpine`, exposes port 8801, and starts the app in
> foreground `run` mode. It was built and run with Kiri (`kiri build`, then a container login and
> 46-source check). Mount connector jars at `/opt/app/seatunnel-web/connectors` for enum dropdowns.
> `build.sh code` skips test execution and spotless checks; `mvn test-compile` passes.

#### 3.3 Install

```bash
tar -zxvf apache-seatunnel-web-${project.version}.tar.gz
```

#### 3.4 Initialize the metadata database

- PostgreSQL: create the database (for example `create database seatunnel;`). The `pg` profile creates
  the tables automatically on startup.
- MySQL: edit `apache-seatunnel-web-${project.version}/script/seatunnel_server_env.sh` and run
  `sh apache-seatunnel-web-${project.version}/script/init_sql.sh`.

#### 3.5 Configure and start the backend

Set the database and engine environment variables before starting:

```bash
export SEATUNNEL_ENGINE_BASE_URL=http://<engine-host>:8090
export JWT_SECRET=<long-random-secret>
# For the pg profile:
export SEATUNNEL_DB_URL=jdbc:postgresql://<db-host>:5432/seatunnel
export SEATUNNEL_DB_USER=<user>
export SEATUNNEL_DB_PASSWORD=<password>
# Optional, for datasource plugins:
export ST_WEB_BASEDIR_PATH=/path/to/apache-seatunnel-web-<version>
```

Start with the `pg` (or `h2` / default MySQL) profile:

```bash
cd apache-seatunnel-web-${project.version}
sh bin/seatunnel-backend-daemon.sh start
```

Open http://127.0.0.1:8801/ui/ and log in with `admin/admin`.

### How to use it

After all the pre-work is done, we can open the following URL: 127.0.0.1:7890(please replace it according to your configuration) to use it.

Now ,let me show you how to use it.

#### User manage

![img.png](docs/images/UserImage.png)


#### Task manage
![img.png](docs/images/TaskImage.png)

#### Datasource manage
![img.png](docs/images/DatasourceImage.png)

#### Virtual Tables manage
![img.png](docs/images/VirtualImage.png)

### Features

#### 1 Configuration Placeholders
Placeholders are used in configurations to represent values that will be dynamically substituted at runtime or during processing.
They enhance configuration flexibility and reusability by allowing specific values to be injected as needed.

##### 1.1 Placeholder Format
\${p1:v1}: p1 is a placeholder for a configuration value. If the p1 value is not provided at execution time, the default value v1 is used.
\${p1}: If the p1 value is not provided at execution time, the execution will fail with an error.

##### 1.2 Escaping Placeholders
To escape placeholders, add a backslash before the placeholder. For example, \\\${p1:v1} or \\\${p1}.
This is necessary when you want to pass the placeholder as-is to the engine without replacing the value in Seatunnel-web.

##### 1.3 How Seatunnel-web Handles Placeholders
During job execution, before sending the job to the engine, Seatunnel-web replaces the actual values in placeholders. This ensures that the actual executed job is recorded in Seatunnel-web history.

NOTE: This feature is currently useful when execution is done through the API. The UI does not provide an option to pass placeholder values.

### Upgrades
#### 1. Upgrade from 1.0.1 or before to 1.0.2 or after.
Execute the following SQL to upgrade the database:

```ALTER TABLE `t_st_job_instance` ADD COLUMN `error_message` varchar(4096) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL DEFAULT NULL;```

#### 2. Upgrade from 1.0.2 or before to 1.0.3 or after.
- Execute the following SQL to upgrade the database:
  ```
    ALTER TABLE `user` ADD COLUMN `auth_provider` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'DB';
  ```
- Enabling LDAP Support,
  - For LDAP support, you need to add the LDAP server configurations and include LDAP in the list of authentication providers in the application.yml file. 
  - If no authentication providers are defined, default DB strategy will be used, and no changes are required.
  - Below is a sample configuration for both the authentication providers and LDAP server settings.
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

