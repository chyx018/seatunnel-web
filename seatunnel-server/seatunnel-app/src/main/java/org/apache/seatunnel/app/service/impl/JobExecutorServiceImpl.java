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

package org.apache.seatunnel.app.service.impl;

import org.apache.seatunnel.app.common.Result;
import org.apache.seatunnel.app.dal.dao.IJobInstanceDao;
import org.apache.seatunnel.app.dal.entity.JobInstance;
import org.apache.seatunnel.app.domain.request.job.JobExecParam;
import org.apache.seatunnel.app.domain.response.engine.Engine;
import org.apache.seatunnel.app.domain.response.executor.JobExecutorRes;
import org.apache.seatunnel.app.service.IJobExecutorService;
import org.apache.seatunnel.app.service.IJobInstanceService;
import org.apache.seatunnel.app.thirdparty.engine.SeaTunnelEngineProxy;
import org.apache.seatunnel.app.thirdparty.metrics.EngineMetricsExtractorFactory;
import org.apache.seatunnel.app.thirdparty.metrics.IEngineMetricsExtractor;
import org.apache.seatunnel.app.utils.JobUtils;
import org.apache.seatunnel.engine.core.job.JobResult;
import org.apache.seatunnel.engine.core.job.JobStatus;
import org.apache.seatunnel.server.common.SeatunnelErrorEnum;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.stereotype.Service;

import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;

import jakarta.annotation.Resource;

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Date;
import java.util.concurrent.CompletableFuture;

@Slf4j
@Service
public class JobExecutorServiceImpl implements IJobExecutorService {
    @Resource private IJobInstanceService jobInstanceService;
    @Resource private IJobInstanceDao jobInstanceDao;
    @Autowired private AsyncTaskExecutor taskExecutor;

    @Override
    public Result<Long> jobExecute(Long jobDefineId, JobExecParam executeParam) {

        JobExecutorRes executeResource =
                jobInstanceService.createExecuteResource(jobDefineId, executeParam);
        String jobConfig = executeResource.getJobConfig();

        String configFile = writeJobConfigIntoConfFile(jobConfig, jobDefineId);

        try {
            executeJobBySeaTunnel(configFile, executeResource.getJobInstanceId());
            return Result.success(executeResource.getJobInstanceId());
        } catch (RuntimeException e) {
            Result<Long> failure =
                    Result.failure(SeatunnelErrorEnum.JOB_EXEC_SUBMISSION_ERROR, e.getMessage());
            // Even though job execution submission failed, we still need to return the
            // jobInstanceId to the user
            // as the job instance has been created in the database.
            failure.setData(executeResource.getJobInstanceId());
            return failure;
        }
    }

    public String writeJobConfigIntoConfFile(String jobConfig, Long jobDefineId) {
        String projectRoot = System.getProperty("user.dir");
        String filePath =
                projectRoot + File.separator + "profile" + File.separator + jobDefineId + ".conf";
        try {
            File file = new File(filePath);
            if (!file.exists()) {
                file.getParentFile().mkdirs();
            }

            FileWriter fileWriter = new FileWriter(file);
            BufferedWriter bufferedWriter = new BufferedWriter(fileWriter);

            bufferedWriter.write(jobConfig);
            bufferedWriter.close();

            log.info("File created and content written successfully.");
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
        return filePath;
    }

    /**
     * 提交作业到引擎（迁移版）。
     *
     * <p>2.x 的实现是 {@code SeaTunnelClient.createExecutionContext(...).execute()}（Hazelcast 协议），
     * 3.x 改为 REST v2：{@code POST /submit-job/upload} 上传 HOCON 文件，返回 jobId。
     * 之后由线程池轮询 {@code GET /job-info/{jobId}} 直到终态，再落库。
     */
    private void executeJobBySeaTunnel(String filePath, Long jobInstanceId) {
        String config;
        try {
            config = new String(Files.readAllBytes(Paths.get(filePath)), StandardCharsets.UTF_8);
        } catch (IOException e) {
            markJobFailed(jobInstanceId, e);
            throw new RuntimeException("读取作业配置失败: " + filePath, e);
        }

        String engineJobId;
        try {
            engineJobId =
                    SeaTunnelEngineProxy.getInstance().submitJob(config, jobInstanceId + ".conf");
        } catch (RuntimeException e) {
            log.error("Job submission via REST failed, instance={}", jobInstanceId, e);
            markJobFailed(jobInstanceId, e);
            throw e;
        }

        JobInstance jobInstance = jobInstanceDao.getJobInstance(jobInstanceId);
        jobInstance.setJobEngineId(engineJobId);
        jobInstanceDao.update(jobInstance);
        log.info("Job submitted via REST: instance={}, engineJobId={}", jobInstanceId, engineJobId);

        // 状态轮询放到 Spring 线程池，不阻塞提交接口
        CompletableFuture.runAsync(
                () -> waitJobFinishRest(jobInstanceId, engineJobId), taskExecutor);
    }

    private void markJobFailed(Long jobInstanceId, Exception e) {
        JobInstance jobInstance = jobInstanceDao.getJobInstance(jobInstanceId);
        if (jobInstance == null) {
            return;
        }
        jobInstance.setJobStatus(JobStatus.FAILED);
        jobInstance.setEndTime(new Date());
        jobInstance.setErrorMessage(
                JobUtils.getJobInstanceErrorMessage(e == null ? "unknown" : e.getMessage()));
        jobInstanceDao.update(jobInstance);
    }

    /** 轮询引擎状态直到终态；不再持有任何 Hazelcast 客户端连接 */
    private void waitJobFinishRest(Long jobInstanceId, String jobEngineId) {
        String status = null;
        try {
            while (true) {
                status = SeaTunnelEngineProxy.getInstance().getJobPipelineStatusStr(jobEngineId);
                if (status == null) {
                    log.warn("No status from engine for job {}, retrying", jobEngineId);
                } else if (isTerminal(status)) {
                    break;
                }
                Thread.sleep(2000);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Status polling interrupted for job {}", jobEngineId);
            return;
        } catch (RuntimeException e) {
            log.error("Failed to poll status for job {}", jobEngineId, e);
            status = "FAILED";
        }

        JobResult result = new JobResult(toJobStatus(status), "");
        jobInstanceService.complete(jobInstanceId, jobEngineId, result);
        log.info("Job {} finished with status {}", jobEngineId, status);
    }

    private boolean isTerminal(String status) {
        return "FINISHED".equals(status)
                || "FAILED".equals(status)
                || "CANCELLED".equals(status)
                || "CANCELED".equals(status)
                || "SAVEPOINT_DONE".equals(status);
    }

    private JobStatus toJobStatus(String status) {
        if (status == null) {
            return JobStatus.FAILED;
        }
        try {
            return JobStatus.valueOf(status);
        } catch (IllegalArgumentException e) {
            // 2.x 枚举叫 CANCELED，3.x 可能叫 CANCELLED，统一映射
            if ("CANCELLED".equals(status)) {
                return JobStatus.CANCELED;
            }
            return JobStatus.FAILED;
        }
    }

    @Override
    public Result<Void> jobPause(Long jobInstanceId) {
        JobInstance jobInstance = jobInstanceDao.getJobInstance(jobInstanceId);
        if (getJobStatusFromEngine(jobInstance, jobInstance.getJobEngineId())
                == JobStatus.RUNNING) {
            pauseJobInEngine(jobInstance.getJobEngineId());
        }
        return Result.success();
    }

    private JobStatus getJobStatusFromEngine(@NonNull JobInstance jobInstance, String jobEngineId) {

        Engine engine = new Engine(jobInstance.getEngineName(), jobInstance.getEngineVersion());

        IEngineMetricsExtractor engineMetricsExtractor =
                (new EngineMetricsExtractorFactory(engine)).getEngineMetricsExtractor();

        return engineMetricsExtractor.getJobStatus(jobEngineId);
    }

    private void pauseJobInEngine(@NonNull String jobEngineId) {
        SeaTunnelEngineProxy.getInstance().pauseJob(jobEngineId);
    }

    @Override
    public Result<Void> jobStore(Long jobInstanceId) {
        JobInstance jobInstance = jobInstanceDao.getJobInstance(jobInstanceId);
        String config = jobInstance.getJobConfig();
        if (config == null || config.trim().isEmpty()) {
            String filePath =
                    System.getProperty("user.dir")
                            + File.separator
                            + "profile"
                            + File.separator
                            + jobInstance.getJobDefineId()
                            + ".conf";
            try {
                config = new String(Files.readAllBytes(Paths.get(filePath)), StandardCharsets.UTF_8);
            } catch (IOException e) {
                throw new RuntimeException("作业配置不存在，无法恢复: " + filePath, e);
            }
        }

        String jobEngineId =
                SeaTunnelEngineProxy.getInstance()
                        .restoreJob(
                                config,
                                jobInstance.getJobDefineId() + ".conf",
                                jobInstance.getJobEngineId());
        log.info(
                "Job restored from savepoint: instance={}, oldEngineId={}, newEngineId={}",
                jobInstanceId,
                jobInstance.getJobEngineId(),
                jobEngineId);

        jobInstance.setJobEngineId(jobEngineId);
        jobInstance.setJobStatus(JobStatus.RUNNING);
        jobInstance.setEndTime(null);
        jobInstance.setErrorMessage(null);
        jobInstanceDao.update(jobInstance);

        CompletableFuture.runAsync(
                () -> waitJobFinishRest(jobInstanceId, jobEngineId), taskExecutor);
        return Result.success();
    }
}
