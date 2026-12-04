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
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;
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
import java.util.Locale;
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
 * {@code http://localhost:8090}（按本仓库部署习惯配置的 Zeta HTTP 端口）。
 *
 * <p>3.1.0 的 DAG 结构（{@code vertexInfoMap} 是数组、缺少 {@code connectorType}）在
 * {@link #getJobDagJson(String)} 中转换成 Web 端沿用的 Map 结构。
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
        return postConfig(config, fileName, null);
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
     * 把 3.1 的 {@code jobDag} 转成 Web 端沿用的 DAG 结构。
     *
     * <p>3.1 的 {@code vertexInfoMap} 是数组，且没有 {@code connectorType}；Web 端与前端
     * 需要的是「以 vertexId 为 key 的 Map + connectorType」。这里顺便从
     * {@code vertexName}（如 {@code pipeline-1 [Source[0]-FakeSource]}）里提取连接器名。
     */
    public String getJobDagJson(@NonNull String jobEngineId) {
        JsonNode info = getJson("/job-info/" + jobEngineId);
        JsonNode dag = info.path("jobDag");
        if (!dag.isObject()) {
            throw new EngineUnavailableException(
                    baseUrl + "/job-info/" + jobEngineId + " (响应中没有 jobDag)", null);
        }

        ObjectNode converted = MAPPER.createObjectNode();
        converted.put("jobId", dag.path("jobId").asLong());
        JsonNode pipelineEdges = dag.path("pipelineEdges");
        converted.set(
                "pipelineEdges",
                pipelineEdges.isObject() ? pipelineEdges : MAPPER.createObjectNode());

        ObjectNode vertexInfoMap = MAPPER.createObjectNode();
        for (JsonNode vertex : dag.path("vertexInfoMap")) {
            int vertexId = vertex.path("vertexId").asInt();
            ObjectNode item = MAPPER.createObjectNode();
            item.put("vertexId", vertexId);
            // JobDAG.VertexInfo.type 是 PluginType 枚举，Jackson 默认按枚举名（SOURCE/SINK）反序列化
            item.put("type", vertex.path("type").asText("").toUpperCase(Locale.ROOT));
            item.put(
                    "connectorType",
                    connectorTypeFromVertexName(vertex.path("vertexName").asText("")));
            vertexInfoMap.set(String.valueOf(vertexId), item);
        }
        converted.set("vertexInfoMap", vertexInfoMap);
        return converted.toString();
    }

    public JobStatus getJobStatus(@NonNull String jobEngineId) {
        try {
            return toJobStatus(getJobPipelineStatusStr(jobEngineId));
        } catch (Exception e) {
            log.warn("无法从引擎获取作业状态: {}", jobEngineId, e);
            return null;
        }
    }

    /** 统一 3.1 与 2.x 的状态拼写差异，未知状态返回 null。 */
    public static JobStatus toJobStatus(String status) {
        if (status == null || status.isEmpty()) {
            return null;
        }
        switch (status) {
            case "DEPLOYING":
                return JobStatus.SCHEDULED;
            case "CANCELLED":
            case "CANCELLING":
                return JobStatus.CANCELED;
            default:
                try {
                    return JobStatus.valueOf(status);
                } catch (IllegalArgumentException e) {
                    log.warn("未知的引擎作业状态: {}", status);
                    return null;
                }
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
     * <p>3.x 的恢复语义是「带 savepoint 重新提交」：{@code POST /submit-job/upload} 附加
     * {@code jobId} 与 {@code isStartWithSavePoint=true}，并重新上传原作业配置。
     *
     * @return 引擎返回的 jobId（通常与原 jobId 相同）
     */
    public String restoreJob(
            @NonNull String config, @NonNull String fileName, @NonNull String jobEngineId) {
        return postConfig(config, fileName, jobEngineId);
    }

    private String postConfig(String config, String fileName, String restoreJobEngineId) {
        ByteArrayResource file =
                new ByteArrayResource(config.getBytes(StandardCharsets.UTF_8)) {
                    @Override
                    public String getFilename() {
                        return fileName;
                    }
                };
        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        // 3.1 的 multipart 字段名是 config_file（不是 jobFile）
        parts.add("config_file", file);

        JsonNode result =
                http.post()
                        .uri(
                                builder -> {
                                    builder.path("/submit-job/upload");
                                    if (restoreJobEngineId != null) {
                                        builder.queryParam("jobId", restoreJobEngineId)
                                                .queryParam("isStartWithSavePoint", true);
                                    }
                                    return builder.build();
                                })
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

    private static String connectorTypeFromVertexName(String vertexName) {
        String name = vertexName;
        int separator = name.indexOf("]-");
        if (separator >= 0) {
            name = name.substring(separator + 2);
        }
        if (name.endsWith("]")) {
            name = name.substring(0, name.length() - 1);
        }
        for (String suffix : new String[] {"-MultiTableSink", "-MultiTableSource"}) {
            if (name.endsWith(suffix)) {
                name = name.substring(0, name.length() - suffix.length());
                break;
            }
        }
        return name;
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
