/*
 * Licensed to the Apache Software Foundation (ASF) under one or more
 * contributor license agreements.  See the NOTICE file distributed with
 * this work for additional information regarding copyright ownership.
 * The ASF licenses this file to You under the Apache License, Version 2.0
 * (the "License"); you may not use this file except in compliance with
 * the License.  You may obtain a copy of the License at
 *
 *    http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.apache.seatunnel.app.thirdparty.engine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;
import org.apache.seatunnel.engine.core.job.JobDAGInfo;
import org.apache.seatunnel.engine.core.job.JobStatus;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * SeaTunnel Engine 代理（迁移版）。
 *
 * <p><b>改动说明</b>：原实现通过 {@code SeaTunnelClient} + Hazelcast {@code ClientConfig}
 * 以内存对象协议直连 2.x 集群。该协议在 3.x 已不存在，因此这里整体替换为
 * <b>REST API v2</b>（HTTP + JSON）。
 *
 * <p>收益：控制台不再需要与引擎同版本、不需要 classpath 下的 {@code hazelcast-client.yaml}、
 * 可以连远程集群（只要 8080/8090 可达）。
 *
 * <p>接口地址由环境变量 {@code SEATUNNEL_ENGINE_BASE_URL} 指定，默认
 * {@code http://localhost:8090}（Zeta 3.1 的 HTTP 服务默认端口）。
 *
 * <p><b>尚未迁移</b>：{@link #getJobInfo(String)} 依赖 2.x 的 {@code JobDAGInfo} 内部结构，
 * 3.1.0 的 DAG 需要从 {@code GET /job-info/{id}} 的 JSON 重新建模，见 docs/MIGRATION.md P2。
 */
@Slf4j
public class SeaTunnelEngineProxy {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final RestClient http;
    private final String baseUrl;

    private static class SeaTunnelEngineProxyHolder {
        private static final SeaTunnelEngineProxy INSTANCE = new SeaTunnelEngineProxy();
    }

    public static SeaTunnelEngineProxy getInstance() {
        return SeaTunnelEngineProxyHolder.INSTANCE;
    }

    private SeaTunnelEngineProxy() {
        this.baseUrl =
                System.getenv().getOrDefault(
                        "SEATUNNEL_ENGINE_BASE_URL",
                        System.getProperty("seatunnel.engine.base-url", "http://localhost:8090"));
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        // 超时必须显式设置：默认客户端没有读超时，引擎卡住会把线程池耗尽
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.http = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
        log.info("SeaTunnel 引擎 REST 客户端已初始化: {}", baseUrl);
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    /**
     * 提交作业（REST v2）。
     *
     * <p>替代 2.x 的 {@code SeaTunnelClient.createExecutionContext(...).execute()}：
     * 把 HOCON 配置作为 multipart 文件上传，返回引擎 jobId。
     *
     * @param config HOCON 配置正文
     * @param fileName 上传时的文件名（引擎要求 .conf 后缀）
     * @return 引擎返回的 jobId
     */
    public String submitJob(@NonNull String config, @NonNull String fileName) {
        ByteArrayResource file =
                new ByteArrayResource(config.getBytes(StandardCharsets.UTF_8)) {
                    @Override
                    public String getFilename() {
                        return fileName;
                    }
                };
        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        parts.add("jobFile", file);

        JsonNode result =
                http.post()
                        .uri("/submit-job/upload")
                        .contentType(MediaType.MULTIPART_FORM_DATA)
                        .body(parts)
                        .retrieve()
                        .body(JsonNode.class);
        if (result == null || result.path("jobId").asText().isEmpty()) {
            throw new EngineUnavailableException(
                    baseUrl + "/submit-job/upload (响应中没有 jobId: " + result + ")", null);
        }
        return result.path("jobId").asText();
    }

    /** {@code GET /job-info/{id}}：返回完整 JSON（含 metrics、jobDag、状态） */
    public String getMetricsContent(@NonNull String jobEngineId) {
        return getJson("/job-info/" + jobEngineId).toString();
    }

    /** 作业状态字符串，如 RUNNING / FINISHED / FAILED */
    public String getJobPipelineStatusStr(@NonNull String jobEngineId) {
        JsonNode info = getJson("/job-info/" + jobEngineId);
        return info.path("jobStatus").asText(null);
    }

    /**
     * 3.1.0 的 DAG 结构与 2.x 的 {@code JobDAGInfo} 不同，需要单独建模。
     *
     * @deprecated 见 docs/MIGRATION.md P2；调用方应改为直接读 {@code /job-info/{id}} 的 JSON
     */
    @Deprecated
    public JobDAGInfo getJobInfo(@NonNull String jobEngineId) {
        throw new UnsupportedOperationException(
                "3.1.0 不再返回 JobDAGInfo，请改用 GET /job-info/{jobId} 的 JSON（见 docs/MIGRATION.md P2）");
    }

    public JobStatus getJobStatus(@NonNull String jobEngineId) {
        try {
            String status = getJobPipelineStatusStr(jobEngineId);
            return status == null ? null : JobStatus.valueOf(status);
        } catch (Exception e) {
            log.warn("无法从引擎获取作业状态: {}", jobEngineId, e);
            return null;
        }
    }

    /** {@code GET /overview}：集群健康指标（统一转成字符串 Map，兼容原调用方） */
    public Map<String, String> getClusterHealthMetrics() {
        JsonNode overview = getJson("/overview");
        Map<String, String> result = new LinkedHashMap<>();
        overview.fields()
                .forEachRemaining(
                        e -> result.put(e.getKey(), e.getValue().asText()));
        return result;
    }

    /** {@code GET /running-jobs}：所有运行中作业的指标内容 */
    public String getAllRunningJobMetricsContent() {
        return getJson("/running-jobs").toString();
    }

    /** {@code POST /stop-job}：带 savepoint 停止（3.x 的"暂停"语义） */
    public void pauseJob(@NonNull String jobEngineId) {
        try {
            http.post()
                    .uri("/stop-job")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("jobId", jobEngineId, "isStopWithSavePoint", true))
                    .retrieve()
                    .toBodilessEntity();
        } catch (Exception e) {
            log.warn("暂停作业失败: {}", jobEngineId, e);
        }
    }

    /**
     * 从 savepoint 恢复。
     *
     * <p>3.x 的恢复是「用 savepoint 重新提交」：{@code POST /submit-job} 带
     * {@code jobId} + {@code isStartWithSavePoint=true}，但要求同时提供作业配置。
     * 原方法签名只给了 savepoint 文件路径，无法满足 3.x，故标记为待迁移。
     */
    @Deprecated
    public void restoreJob(
            @NonNull String filePath, @NonNull Long jobInstanceId, @NonNull Long jobEngineId) {
        throw new UnsupportedOperationException(
                "3.1.0 恢复作业需要重新提交配置（POST /submit-job + isStartWithSavePoint），"
                        + "见 docs/MIGRATION.md P2；参数: "
                        + filePath
                        + ", "
                        + jobInstanceId
                        + ", "
                        + jobEngineId);
    }

    private JsonNode getJson(String path) {
        try {
            return http.get().uri(path).retrieve().body(JsonNode.class);
        } catch (Exception e) {
            throw new EngineUnavailableException(baseUrl + path, e);
        }
    }

    /** 引擎不可达/返回异常时抛出，避免上层拿到 null 后继续拼装 */
    public static class EngineUnavailableException extends RuntimeException {
        public EngineUnavailableException(String path, Throwable cause) {
            super("调用 SeaTunnel 引擎失败: " + path, cause);
        }
    }
}
