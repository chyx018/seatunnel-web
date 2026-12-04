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

package org.apache.seatunnel.app.bean.connector;

import org.apache.seatunnel.api.common.PluginIdentifier;
import org.apache.seatunnel.api.configuration.util.OptionRule;
import org.apache.seatunnel.app.domain.response.connector.ConnectorFeature;
import org.apache.seatunnel.app.domain.response.connector.ConnectorInfo;
import org.apache.seatunnel.app.dynamicforms.FormStructure;
import org.apache.seatunnel.app.thirdparty.engine.EngineConnectorMetadataService;
import org.apache.seatunnel.common.constants.PluginType;
import org.apache.seatunnel.server.common.SeatunnelErrorEnum;
import org.apache.seatunnel.server.common.SeatunnelException;

import org.springframework.stereotype.Component;

import lombok.NonNull;
import lombok.extern.slf4j.Slf4j;

import java.io.IOException;
import java.util.Collections;
import java.util.List;

/**
 * 连接器缓存门面（迁移版）。
 *
 * <p>原实现自己在构造函数里用类加载器扫描本机插件目录，把 OptionRule 和 FormStructure 全部
 * 建在内存里。3.1.0 之后 Web 端不再持有插件 jar，这条路走不通，改成委托给
 * {@link EngineConnectorMetadataService} 从引擎 REST {@code /option-rules} 拉取。
 *
 * <p>这里刻意保持原有方法签名不变（{@code getAllConnectors} / {@code getDownLoadConnector} /
 * {@code getNotDownLoadConnector} / {@code getFormStructure} / {@code getOptionRule} /
 * {@code getTransform} / {@code refresh}），让上层 Service 一行都不用改。
 *
 * <p>语义差异：远端引擎里的连接器就是"已安装"，所以"未下载列表"恒为空；"是否支持列投影"
 * 这类只有 2.x 插件对象才有的特性，统一返回不支持。
 */
@Slf4j
@Component
public class ConnectorCache {

    private final EngineConnectorMetadataService metadataService;

    public ConnectorCache(EngineConnectorMetadataService metadataService) {
        this.metadataService = metadataService;
    }

    public List<ConnectorInfo> getAllConnectors(PluginType pluginType) {
        return metadataService.getConnectors(pluginType);
    }

    public List<ConnectorInfo> getTransform() {
        return metadataService.getTransforms();
    }

    /**
     * 3.1 场景下"已下载"等同于"引擎里装了"，因此和 {@link #getAllConnectors} 同源。
     */
    public List<ConnectorInfo> getDownLoadConnector(PluginType pluginType) {
        return metadataService.getConnectors(pluginType);
    }

    /**
     * 远端引擎不区分"本地未下载"，恒返回空列表。
     */
    public List<ConnectorInfo> getNotDownLoadConnector(PluginType pluginType) {
        return Collections.emptyList();
    }

    /**
     * 列投影能力来自 2.x 插件类的标记接口，REST 元数据里没有，统一按"不支持"返回，
     * 避免调用方拿到 null 直接 NPE。
     */
    public ConnectorFeature getConnectorFeature(PluginIdentifier connectorInfo) {
        return new ConnectorFeature(false);
    }

    public void refresh() throws IOException {
        metadataService.refresh();
    }

    public FormStructure getFormStructure(
            @NonNull String pluginType, @NonNull String connectorName) {
        if (PluginType.SOURCE.getType().equals(pluginType)
                || PluginType.TRANSFORM.getType().equals(pluginType)
                || PluginType.SINK.getType().equals(pluginType)) {
            return metadataService.getFormStructure(pluginType, connectorName);
        }
        throw new SeatunnelException(SeatunnelErrorEnum.UNSUPPORTED_CONNECTOR_TYPE, pluginType);
    }

    public OptionRule getOptionRule(@NonNull String pluginType, @NonNull String connectorName) {
        return metadataService.getOptionRule(pluginType, connectorName);
    }
}
