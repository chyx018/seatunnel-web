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

import org.apache.seatunnel.shade.com.fasterxml.jackson.core.JsonProcessingException;
import org.apache.seatunnel.shade.com.fasterxml.jackson.databind.JsonNode;

import org.apache.seatunnel.app.dal.entity.JobInstanceHistory;
import org.apache.seatunnel.app.dal.entity.JobMetrics;
import org.apache.seatunnel.app.thirdparty.metrics.IEngineMetricsExtractor;
import org.apache.seatunnel.common.utils.ExceptionUtils;
import org.apache.seatunnel.common.utils.JsonUtils;
import org.apache.seatunnel.engine.core.job.JobStatus;
import org.apache.seatunnel.server.common.SeatunnelErrorEnum;
import org.apache.seatunnel.server.common.SeatunnelException;

import org.apache.commons.lang3.StringUtils;

import lombok.Getter;
import lombok.NonNull;
import lombok.Setter;
import lombok.extern.slf4j.Slf4j;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Slf4j
/** Engine metrics extractor SeaTunnel Engine implement. */
public class SeaTunnelEngineMetricsExtractor implements IEngineMetricsExtractor {
    @Getter @Setter private SeaTunnelEngineProxy seaTunnelEngineProxy;

    public static final String[] clusterHealthMetricsKeys =
            new String[] {
                "processors",
                "load.systemAverage",
                "physical.memory.total",
                "physical.memory.free",
                "swap.space.total",
                "swap.space.free",
                "heap.memory.used",
                "heap.memory.free",
                "heap.memory.total",
                "heap.memory.max",
                "heap.memory.used/total",
                "heap.memory.used/max",
                "minor.gc.count",
                "minor.gc.time",
                "major.gc.count",
                "major.gc.time",
                "thread.count",
                "thread.peakCount",
                "operations.completed.count",
                "operations.running.count",
                "operations.pending.invocations.percentage",
                "operations.pending.invocations.count",
                "clientEndpoint.count",
                "connection.active.count",
                "client.connection.count",
                "connection.count"
            };

    private SeaTunnelEngineMetricsExtractor() {
        this.seaTunnelEngineProxy = SeaTunnelEngineProxy.getInstance();
    }

    public static SeaTunnelEngineMetricsExtractor getInstance() {
        return SeaTunnelEngineMetricsExtractorHolder.INSTANCE;
    }

    @Override
    public List<JobMetrics> getMetricsByJobEngineId(@NonNull String jobEngineId) {

        LinkedHashMap<Integer, String> jobPipelineStatus = getJobPipelineStatus(jobEngineId);
        try {
            String metricsContent = seaTunnelEngineProxy.getMetricsContent(jobEngineId);
            if (StringUtils.isEmpty(metricsContent)) {
                return new ArrayList<>();
            }

            JsonNode jsonNode = JsonUtils.stringToJsonNode(metricsContent);
            LinkedHashMap<Integer, JobMetrics> metricsMap =
                    extractMetrics(jobPipelineStatus, jsonNode);
            return Arrays.asList(metricsMap.values().toArray(new JobMetrics[0]));
        } catch (JsonProcessingException e) {
            throw new SeatunnelException(
                    SeatunnelErrorEnum.LOAD_ENGINE_METRICS_JSON_ERROR,
                    "SeaTunnel",
                    ExceptionUtils.getMessage(e));
        }
    }

    /**
     * 3.1 的 {@code /job-info} 把 pipeline 状态放在 {@code diagnostics.pipelines} 里。
     * 老版本（{@code pipelineStateMapperMap}）的结构不再使用。
     */
    @Override
    public LinkedHashMap<Integer, String> getJobPipelineStatus(@NonNull String jobEngineId) {
        LinkedHashMap<Integer, String> pipelineStatusMap = new LinkedHashMap<>();
        try {
            String jobInfo = seaTunnelEngineProxy.getMetricsContent(jobEngineId);
            if (StringUtils.isEmpty(jobInfo)) {
                return pipelineStatusMap;
            }
            JsonNode root = JsonUtils.stringToJsonNode(jobInfo);
            JsonNode pipelines = root.path("diagnostics").path("pipelines");
            if (pipelines.isArray()) {
                for (JsonNode pipeline : pipelines) {
                    pipelineStatusMap.put(
                            pipeline.path("pipelineId").asInt(),
                            pipeline.path("pipelineStatus").asText(""));
                }
            }
            if (pipelineStatusMap.isEmpty()) {
                String jobStatus = root.path("jobStatus").asText(null);
                if (StringUtils.isNotEmpty(jobStatus)) {
                    pipelineStatusMap.put(1, jobStatus);
                }
            }
        } catch (JsonProcessingException e) {
            throw new SeatunnelException(
                    SeatunnelErrorEnum.LOAD_ENGINE_JOB_STATUS_JSON_ERROR,
                    "SeaTunnel",
                    ExceptionUtils.getMessage(e));
        }
        return pipelineStatusMap;
    }

    @Override
    public JobInstanceHistory getJobHistoryById(String jobEngineId) {
        JobInstanceHistory jobInstanceHistory = new JobInstanceHistory();
        jobInstanceHistory.setDag(seaTunnelEngineProxy.getJobDagJson(jobEngineId));
        return jobInstanceHistory;
    }

    @Override
    public boolean isJobEnd(@NonNull String jobEngineId) {
        JobStatus jobStatus = seaTunnelEngineProxy.getJobStatus(jobEngineId);
        return jobStatus == JobStatus.FINISHED
                || jobStatus == JobStatus.CANCELED
                || jobStatus == JobStatus.FAILED;
    }

    @Override
    public JobStatus getJobStatus(@NonNull String jobEngineId) {
        return seaTunnelEngineProxy.getJobStatus(jobEngineId);
    }

    @Override
    public List<Map<String, String>> getClusterHealthMetrics() {
        List<Map<String, String>> zetaClusterMetrics = new ArrayList<>();
        Map<String, String> clusterHealthMetrics = seaTunnelEngineProxy.getClusterHealthMetrics();
        for (Map.Entry<String, String> entry : clusterHealthMetrics.entrySet()) {
            Map<String, String> hostMetrics = new LinkedHashMap<>();
            String[] split = entry.getKey().split(":");
            hostMetrics.put("host", split[0]);
            hostMetrics.put("port", split[1]);

            String value = entry.getValue();
            value = value.replace(" ", "");
            Map<String, String> otherMetrics = JsonUtils.toMap(value);
            for (String key : clusterHealthMetricsKeys) {
                hostMetrics.put(key, otherMetrics.get(key));
            }
            zetaClusterMetrics.add(hostMetrics);
        }
        return zetaClusterMetrics;
    }

    @Override
    public Map<Integer, JobMetrics> getMetricsByJobEngineIdRTMap(@NonNull String jobEngineId) {
        LinkedHashMap<Integer, String> jobPipelineStatus = getJobPipelineStatus(jobEngineId);
        try {
            String metricsContent = seaTunnelEngineProxy.getMetricsContent(jobEngineId);
            if (StringUtils.isEmpty(metricsContent)) {
                return new HashMap<>();
            }

            JsonNode jsonNode = JsonUtils.stringToJsonNode(metricsContent);
            return extractMetrics(jobPipelineStatus, jsonNode);
        } catch (JsonProcessingException e) {
            throw new SeatunnelException(
                    SeatunnelErrorEnum.LOAD_ENGINE_METRICS_JSON_ERROR,
                    "SeaTunnel",
                    ExceptionUtils.getMessage(e));
        }
    }

    /**
     * 3.1 的指标是 job 级聚合值（{@code metrics} 对象），没有 2.x 那种按 pipeline 拆分的
     * {@code [{tags:{pipelineId}, value:...}]} 数组。这里把聚合值归到第一个 pipeline，
     * 同时为每个 pipeline 建一行，保证 DAG 上的多 pipeline 分组仍能渲染。
     */
    private LinkedHashMap<Integer, JobMetrics> extractMetrics(
            LinkedHashMap<Integer, String> jobPipelineStatus, JsonNode root) {
        LinkedHashMap<Integer, JobMetrics> metricsMap = new LinkedHashMap<>();
        JsonNode metrics = root.path("metrics");
        if (!metrics.isObject()) {
            return metricsMap;
        }

        if (jobPipelineStatus.isEmpty()) {
            String jobStatus = root.path("jobStatus").asText(null);
            metricsMap.put(1, newPipelineMetrics(1, jobStatus));
        } else {
            jobPipelineStatus
                    .keySet()
                    .forEach(
                            pipelineId ->
                                    metricsMap.put(
                                            pipelineId,
                                            newPipelineMetrics(
                                                    pipelineId,
                                                    jobPipelineStatus.get(pipelineId))));
        }

        JobMetrics primary = metricsMap.values().iterator().next();
        applyMetrics(primary, metrics);
        return metricsMap;
    }

    private void applyMetrics(JobMetrics target, JsonNode metrics) {
        target.setReadRowCount(longValue(metrics.get("SourceReceivedCount")));
        target.setWriteRowCount(longValue(metrics.get("SinkWriteCount")));
        target.setReadQps((long) doubleValue(metrics.get("SourceReceivedQPS")));
        target.setWriteQps((long) doubleValue(metrics.get("SinkWriteQPS")));
        target.setRecordDelay(longValue(metrics.get("CDCRecordEmitDelay")));
        target.setSourceTableNames(tableNames(metrics.get("TableSourceReceivedCount")));
        target.setSinkTableNames(tableNames(metrics.get("TableSinkWriteCount")));
    }

    @Override
    public Map<Long, HashMap<Integer, JobMetrics>> getAllRunningJobMetrics() {
        HashMap<Long, HashMap<Integer, JobMetrics>> allRunningJobMetricsHashMap = new HashMap<>();

        try {
            String allJobMetricsContent = seaTunnelEngineProxy.getAllRunningJobMetricsContent();

            if (StringUtils.isEmpty(allJobMetricsContent)) {
                return new HashMap<>();
            }
            JsonNode jsonNode = JsonUtils.stringToJsonNode(allJobMetricsContent);
            for (JsonNode item : jsonNode) {
                long jobEngineId = item.path("jobId").asLong();
                LinkedHashMap<Integer, JobMetrics> metricsMap = new LinkedHashMap<>();

                List<Integer> pipelineIds = new ArrayList<>();
                item.path("jobDag")
                        .path("pipelineEdges")
                        .fieldNames()
                        .forEachRemaining(
                                key -> {
                                    try {
                                        pipelineIds.add(Integer.valueOf(key));
                                    } catch (NumberFormatException ignored) {
                                        // 非数字 pipeline key 忽略
                                    }
                                });
                if (pipelineIds.isEmpty()) {
                    pipelineIds.add(1);
                }
                Collections.sort(pipelineIds);
                for (Integer pipelineId : pipelineIds) {
                    metricsMap.put(
                            pipelineId,
                            getOrCreatePipelineMetricsMapStatusRunning(
                                    metricsMap, pipelineId));
                }

                applyMetrics(metricsMap.get(pipelineIds.get(0)), item.path("metrics"));
                allRunningJobMetricsHashMap.put(jobEngineId, metricsMap);
            }

        } catch (Exception e) {
            log.error("Failed to fetch running job metrics", e);
        }
        return allRunningJobMetricsHashMap;
    }

    private JobMetrics newPipelineMetrics(Integer pipelineId, String status) {
        JobMetrics metrics = new JobMetrics();
        metrics.setPipelineId(pipelineId);
        JobStatus jobStatus = SeaTunnelEngineProxy.toJobStatus(status);
        metrics.setStatus(jobStatus == null ? JobStatus.UNKNOWABLE : jobStatus);
        return metrics;
    }

    private JobMetrics getOrCreatePipelineMetricsMapStatusRunning(
            LinkedHashMap<Integer, JobMetrics> metricsMap, Integer pipelineId) {
        JobMetrics currPipelineMetrics = metricsMap.get(pipelineId);
        if (currPipelineMetrics == null) {
            currPipelineMetrics = new JobMetrics();
            currPipelineMetrics.setStatus(JobStatus.RUNNING);
            currPipelineMetrics.setPipelineId(pipelineId);
            metricsMap.put(pipelineId, currPipelineMetrics);
        }
        return currPipelineMetrics;
    }

    private static long longValue(JsonNode node) {
        if (node == null || node.isNull()) {
            return 0L;
        }
        if (node.isNumber()) {
            return node.asLong();
        }
        try {
            return (long) Double.parseDouble(node.asText());
        } catch (NumberFormatException e) {
            return 0L;
        }
    }

    private static double doubleValue(JsonNode node) {
        if (node == null || node.isNull()) {
            return 0D;
        }
        if (node.isNumber()) {
            return node.asDouble();
        }
        try {
            return Double.parseDouble(node.asText());
        } catch (NumberFormatException e) {
            return 0D;
        }
    }

    /** {@code {"Source[0].fake": "2"}} -> {@code "fake"} */
    private static String tableNames(JsonNode tableMetrics) {
        if (tableMetrics == null || !tableMetrics.isObject()) {
            return null;
        }
        Set<String> names = new LinkedHashSet<>();
        tableMetrics
                .fieldNames()
                .forEachRemaining(
                        key -> {
                            int dot = key.lastIndexOf('.');
                            names.add(dot >= 0 ? key.substring(dot + 1) : key);
                        });
        return names.isEmpty() ? null : String.join(",", names);
    }

    private static class SeaTunnelEngineMetricsExtractorHolder {
        private static final SeaTunnelEngineMetricsExtractor INSTANCE =
                new SeaTunnelEngineMetricsExtractor();
    }
}
