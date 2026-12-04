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

import org.apache.seatunnel.api.common.PluginIdentifier;
import org.apache.seatunnel.api.configuration.Option;
import org.apache.seatunnel.api.configuration.Options;
import org.apache.seatunnel.api.configuration.util.OptionRule;
import org.apache.seatunnel.app.domain.response.connector.ConnectorInfo;
import org.apache.seatunnel.app.dynamicforms.FormStructure;
import org.apache.seatunnel.app.thirdparty.framework.SeaTunnelOptionRuleWrapper;
import org.apache.seatunnel.common.constants.PluginType;

import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.fasterxml.jackson.databind.JsonNode;

import lombok.extern.slf4j.Slf4j;

import java.io.File;
import java.io.InputStream;
import java.math.BigDecimal;
import java.net.URL;
import java.net.URLClassLoader;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * 连接器元数据服务（迁移版）。
 *
 * <p><b>背景</b>：原实现（{@code PluginDiscoveryUtil} + {@code SeaTunnelSinkPluginDiscovery}）
 * 靠类加载器扫描本机 {@code connectors/} 目录里的插件 jar，直接从 2.3.11 的 {@code OptionRule}
 * 反射出连接器列表和表单。3.1.0 之后 Web 端不再与引擎同机、也不再持有引擎插件 jar，
 * 这条路走不通（见 docs/MIGRATION.md P2）。
 *
 * <p><b>现在的做法</b>：把引擎的 {@code GET /option-rules?type=&plugin=} 当成元数据源，
 * 把返回的 JSON 还原成 2.3.11 的 {@link OptionRule}，再交给原来的
 * {@link SeaTunnelOptionRuleWrapper} 生成 {@link FormStructure}。这样表单渲染、校验、
 * 排序、国际化等逻辑全部复用，不用重写一套。
 *
 * <p><b>连接器名单从哪来</b>：引擎没有"列出所有插件"的接口，{@code /option-rules} 必须指定
 * {@code plugin}。所以先用 classpath 里的 {@code plugin-mapping.properties} 拿到候选名字，
 * 再逐个探测：探测成功 = 该引擎里真实装了，探测失败（引擎回 {@code status=FAIL}）= 跳过。
 * 名单可以另外通过 {@code seatunnel-web.engine.extra-plugins} 追加（格式
 * {@code source:Doris,sink:Doris}）。
 *
 * <p><b>已知精度损失</b>（REST 载荷本身就比内存里的 OptionRule 少信息）：
 *
 * <ul>
 *   <li>{@code optionValues} 存在时直接还原成 {@code SingleChoiceOption}；当前引擎构建不返回
 *       该字段时，会从 classpath（或 {@code ${ST_WEB_BASEDIR_PATH}/connectors}）里的连接器类
 *       反射枚举常量，仍然渲染成下拉框；两者都拿不到的匿名内部类退化为普通文本输入；
 *   <li>{@code valueConstraints}（3.1 新增的表达式约束）没有对应模型，直接忽略，
 *       非法值要靠引擎提交时报错兜底。
 * </ul>
 */
@Slf4j
@Component
public class EngineConnectorMetadataService {

    private static final String ENGINE_TYPE = "seatunnel";

    private static final long CACHE_TTL_MILLIS = Duration.ofMinutes(30).toMillis();

    /** 探测失败后的冷却时间，避免引擎不可用时每个请求都打一轮。 */
    private static final long FAILURE_BACKOFF_MILLIS = Duration.ofMinutes(1).toMillis();

    private static final int PROBE_THREADS = 6;

    /**
     * {@code plugin-mapping.properties} 只登记 source/sink 到 jar 的映射，没有 transform 段，
     * 所以 transform 名单在这里兜底（3.1.0 内置的转换插件）。
     */
    private static final List<String> DEFAULT_TRANSFORMS =
            List.of(
                    "Sql",
                    "FieldMapper",
                    "FilterRowKind",
                    "Replace",
                    "Copy",
                    "MultiFieldSplit",
                    "JsonPath",
                    "Split",
                    "TableRename");

    private final RestClient http;

    private final String baseUrl;

    private final AtomicReference<Snapshot> snapshot = new AtomicReference<>(Snapshot.empty());

    private final Object loadLock = new Object();

    private volatile long loadedAt;

    private volatile long lastFailAt;

    /** 枚举常量缓存：引擎不返回 optionValues 时，从连接器类反射出来。 */
    private static final Map<String, List<String>> ENUM_VALUES = new ConcurrentHashMap<>();

    private volatile ClassLoader connectorClassLoader;

    public EngineConnectorMetadataService() {
        this.baseUrl = SeaTunnelEngineProxy.getInstance().getBaseUrl();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        // 单个连接器的 option-rules 可能较大（Jdbc 有 50+ 选项），读超时给宽一点
        factory.setReadTimeout(Duration.ofSeconds(20));
        this.http = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
        // 后台预热，避免第一次打开页面时同步探测上百个连接器
        Thread warmUp =
                new Thread(
                        () -> {
                            try {
                                ensureLoaded();
                            } catch (Exception e) {
                                log.warn("连接器元数据预热失败: {}", e.toString());
                            }
                        },
                        "connector-metadata-warmup");
        warmUp.setDaemon(true);
        warmUp.start();
    }

    public List<ConnectorInfo> getConnectors(PluginType pluginType) {
        ensureLoaded();
        return snapshot.get().connectors.getOrDefault(pluginType, Collections.emptyList());
    }

    public List<ConnectorInfo> getTransforms() {
        return getConnectors(PluginType.TRANSFORM);
    }

    public OptionRule getOptionRule(String pluginType, String connectorName) {
        Entry entry = getEntry(pluginType, connectorName);
        return entry == null ? null : entry.optionRule;
    }

    public FormStructure getFormStructure(String pluginType, String connectorName) {
        Entry entry = getEntry(pluginType, connectorName);
        return entry == null ? null : entry.formStructure;
    }

    public void refresh() {
        synchronized (loadLock) {
            loadAll();
        }
    }

    private Entry getEntry(String pluginType, String connectorName) {
        ensureLoaded();
        return snapshot.get().entries.get(key(pluginType, connectorName));
    }

    private void ensureLoaded() {
        long now = System.currentTimeMillis();
        if (!snapshot.get().isEmpty() && now - loadedAt < CACHE_TTL_MILLIS) {
            return;
        }
        if (now - lastFailAt < FAILURE_BACKOFF_MILLIS) {
            // 刚失败过，直接用旧快照（可能为空），别把请求都拖住
            return;
        }
        synchronized (loadLock) {
            now = System.currentTimeMillis();
            if (!snapshot.get().isEmpty() && now - loadedAt < CACHE_TTL_MILLIS) {
                return;
            }
            if (now - lastFailAt < FAILURE_BACKOFF_MILLIS) {
                return;
            }
            loadAll();
        }
    }

    private void loadAll() {
        Set<PluginType> types = new LinkedHashSet<>();
        types.add(PluginType.SOURCE);
        types.add(PluginType.SINK);
        types.add(PluginType.TRANSFORM);
        Map<String, Candidate> candidates = collectCandidates(types);
        if (candidates.isEmpty()) {
            lastFailAt = System.currentTimeMillis();
            return;
        }

        Map<String, Entry> entries = new ConcurrentHashMap<>();
        ExecutorService pool =
                Executors.newFixedThreadPool(
                        PROBE_THREADS,
                        runnable -> {
                            Thread thread = new Thread(runnable, "connector-metadata-probe");
                            thread.setDaemon(true);
                            return thread;
                        });
        CountDownLatch latch = new CountDownLatch(candidates.size());
        try {
            candidates.values()
                    .forEach(
                            candidate ->
                                    pool.execute(
                                            () -> {
                                                try {
                                                    probe(candidate, entries);
                                                } finally {
                                                    latch.countDown();
                                                }
                                            }));
            if (!latch.await(120, TimeUnit.SECONDS)) {
                log.warn("探测引擎连接器超时，已拿到 {} 个", entries.size());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            pool.shutdownNow();
        }

        if (entries.isEmpty()) {
            // 引擎不可达或全部探不通：保留旧快照，避免页面直接清空
            lastFailAt = System.currentTimeMillis();
            log.warn("未能从引擎拿到任何连接器元数据（base={}）", baseUrl);
            return;
        }
        snapshot.set(buildSnapshot(entries));
        loadedAt = System.currentTimeMillis();
        lastFailAt = 0L;
        log.info("连接器元数据已从引擎加载: {}", summary(snapshot.get()));
    }

    private Snapshot buildSnapshot(Map<String, Entry> entries) {
        Map<PluginType, List<ConnectorInfo>> connectors = new LinkedHashMap<>();
        for (PluginType type : PluginType.values()) {
            List<ConnectorInfo> list = new ArrayList<>();
            entries.values().stream()
                    .filter(entry -> entry.pluginIdentifier.getPluginType().equals(type.getType()))
                    .map(entry -> entry.connectorInfo)
                    .sorted(
                            (left, right) ->
                                    left.getPluginIdentifier()
                                            .getPluginName()
                                            .compareTo(right.getPluginIdentifier().getPluginName()))
                    .forEach(list::add);
            connectors.put(type, Collections.unmodifiableList(list));
        }
        return new Snapshot(connectors, Collections.unmodifiableMap(entries));
    }

    private String summary(Snapshot snapshot) {
        StringBuilder builder = new StringBuilder();
        for (PluginType type : PluginType.values()) {
            builder.append(type.getType())
                    .append('=')
                    .append(snapshot.connectors.getOrDefault(type, Collections.emptyList()).size())
                    .append(' ');
        }
        return builder.toString().trim();
    }

    private void probe(Candidate candidate, Map<String, Entry> entries) {
        String uri =
                String.format(
                        "/option-rules?type=%s&plugin=%s",
                        candidate.pluginType.getType(), candidate.pluginName);
        JsonNode body;
        try {
            body = http.get().uri(uri).retrieve().body(JsonNode.class);
        } catch (RestClientException e) {
            log.debug("连接器 {} 探测失败: {}", candidate.pluginName, e.toString());
            return;
        }
        if (body == null || "FAIL".equalsIgnoreCase(body.path("status").asText())) {
            log.debug(
                    "引擎中没有连接器 {}（{}）",
                    candidate.pluginName,
                    body == null ? "empty body" : body.path("message").asText());
            return;
        }
        JsonNode ruleNode = body.get("optionRule");
        if (ruleNode == null || ruleNode.isNull()) {
            return;
        }
        try {
            OptionRule optionRule = parseOptionRule(ruleNode);
            FormStructure formStructure = buildFormStructure(optionRule, candidate);
            PluginIdentifier identifier =
                    PluginIdentifier.of(
                            ENGINE_TYPE, candidate.pluginType.getType(), candidate.pluginName);
            ConnectorInfo connectorInfo = new ConnectorInfo(identifier, candidate.artifactId);
            entries.put(
                    key(candidate.pluginType.getType(), candidate.pluginName),
                    new Entry(identifier, connectorInfo, optionRule, formStructure));
        } catch (Exception e) {
            // 单个连接器解析失败不能拖垮整个列表：登记连接器但表单置空，页面不至于 500
            log.warn("连接器 {} 元数据解析失败: {}", candidate.pluginName, e.toString());
            PluginIdentifier identifier =
                    PluginIdentifier.of(
                            ENGINE_TYPE, candidate.pluginType.getType(), candidate.pluginName);
            entries.put(
                    key(candidate.pluginType.getType(), candidate.pluginName),
                    new Entry(
                            identifier,
                            new ConnectorInfo(identifier, candidate.artifactId),
                            null,
                            null));
        }
    }

    private FormStructure buildFormStructure(OptionRule optionRule, Candidate candidate) {
        try {
            return SeaTunnelOptionRuleWrapper.wrapper(
                    optionRule, candidate.pluginName, candidate.pluginType);
        } catch (Exception e) {
            log.warn(
                    "连接器 {} 动态表单生成失败（类型不在支持范围内）: {}",
                    candidate.pluginName,
                    e.toString());
            return null;
        }
    }

    // ------------------------------------------------------------------
    // 名单收集
    // ------------------------------------------------------------------

    private Map<String, Candidate> collectCandidates(Set<PluginType> types) {
        Map<String, Candidate> candidates = new LinkedHashMap<>();
        Properties mapping = loadPluginMapping();
        for (String name : mapping.stringPropertyNames()) {
            String[] parts = name.split("\\.");
            if (parts.length < 3 || !"seatunnel".equals(parts[0])) {
                continue;
            }
            PluginType pluginType = toPluginType(parts[1]);
            if (pluginType == null || !types.contains(pluginType)) {
                continue;
            }
            String pluginName = name.substring(("seatunnel." + parts[1] + ".").length());
            candidates.put(
                    key(pluginType.getType(), pluginName),
                    new Candidate(pluginType, pluginName, mapping.getProperty(name).trim()));
        }
        candidates.putAll(parseExtraPlugins(types));
        if (types.contains(PluginType.TRANSFORM)) {
            for (String transform : DEFAULT_TRANSFORMS) {
                candidates.putIfAbsent(
                        key(PluginType.TRANSFORM.getType(), transform),
                        new Candidate(PluginType.TRANSFORM, transform, null));
            }
        }
        return candidates;
    }

    private Map<String, Candidate> parseExtraPlugins(Set<PluginType> types) {
        Map<String, Candidate> extra = new LinkedHashMap<>();
        String raw = System.getProperty("seatunnel.web.engine.extra-plugins", "");
        if (raw == null || raw.isBlank()) {
            return extra;
        }
        for (String item : raw.split(",")) {
            String[] parts = item.trim().split(":");
            if (parts.length != 2) {
                continue;
            }
            PluginType pluginType = toPluginType(parts[0]);
            if (pluginType == null || !types.contains(pluginType)) {
                continue;
            }
            extra.put(
                    key(pluginType.getType(), parts[1]),
                    new Candidate(pluginType, parts[1].trim(), null));
        }
        return extra;
    }

    private Properties loadPluginMapping() {
        Properties properties = new Properties();
        try (InputStream in =
                Thread.currentThread()
                        .getContextClassLoader()
                        .getResourceAsStream("plugin-mapping.properties")) {
            if (in == null) {
                log.warn("classpath 下没有 plugin-mapping.properties，连接器名单只能靠 extra-plugins");
                return properties;
            }
            properties.load(in);
        } catch (Exception e) {
            log.warn("读取 plugin-mapping.properties 失败: {}", e.toString());
        }
        return properties;
    }

    private PluginType toPluginType(String raw) {
        if (raw == null) {
            return null;
        }
        switch (raw.toLowerCase()) {
            case "source":
                return PluginType.SOURCE;
            case "sink":
                return PluginType.SINK;
            case "transform":
                return PluginType.TRANSFORM;
            default:
                return null;
        }
    }

    // ------------------------------------------------------------------
    // JSON -> OptionRule（2.3.11 模型）
    // ------------------------------------------------------------------

    private OptionRule parseOptionRule(JsonNode ruleNode) {
        Map<String, Option<?>> registry = new LinkedHashMap<>();
        collectOptions(ruleNode, registry);

        OptionRule.Builder builder = OptionRule.builder();

        List<Option<?>> optionalOptions = toOptionList(ruleNode.get("optionalOptions"), registry);
        if (!optionalOptions.isEmpty()) {
            builder.optional(optionalOptions.toArray(new Option<?>[0]));
        }

        for (JsonNode requiredNode : iterable(ruleNode.get("requiredOptions"))) {
            List<Option<?>> options = toOptionList(requiredNode.get("options"), registry);
            if (options.isEmpty()) {
                continue;
            }
            String ruleType = requiredNode.path("ruleType").asText("");
            switch (ruleType) {
                case "ABSOLUTELY_REQUIRED":
                    builder.required(options.toArray(new Option<?>[0]));
                    break;
                case "BUNDLED":
                    builder.bundled(options.toArray(new Option<?>[0]));
                    break;
                case "EXCLUSIVE":
                    builder.exclusive(options.toArray(new Option<?>[0]));
                    break;
                case "CONDITIONAL":
                    // 条件信息在 conditionRules 里（带表达式），这里跳过，下面统一重建
                    break;
                default:
                    log.debug("忽略未知 ruleType: {}", ruleType);
                    break;
            }
        }

        for (JsonNode conditionNode : iterable(ruleNode.get("conditionRules"))) {
            applyConditionRule(builder, conditionNode, registry);
        }
        return builder.build();
    }

    /**
     * 3.1 的条件规则结构：
     *
     * <pre>
     * {"expression":"'auth_type' == API_KEY",
     *  "expressionTree":{"condition":{"option":{...},"expectValue":"API_KEY"}},
     *  "optionRule":{"optionalOptions":[],"requiredOptions":[{"ruleType":"ABSOLUTELY_REQUIRED",...}]}}
     * </pre>
     *
     * <p>只还原单条件（字段 == 值）。多条件 and/or 的情况 2.3.11 的 Builder 只能表达"一个字段
     * 多个取值"，所以这里取第一个条件，其余降级为普通可选字段。
     */
    @SuppressWarnings({"unchecked", "rawtypes"})
    private void applyConditionRule(
            OptionRule.Builder builder, JsonNode conditionNode, Map<String, Option<?>> registry) {
        JsonNode condition = conditionNode.path("expressionTree").path("condition");
        JsonNode controlNode = condition.path("option");
        String controlKey = controlNode.path("key").asText(null);
        Option<?> controlOption = controlKey == null ? null : registry.get(controlKey);
        if (controlOption == null) {
            log.debug("条件规则的控制字段 {} 不在表单里，跳过", controlKey);
            return;
        }
        JsonNode expectNode = condition.get("expectValue");
        if (expectNode == null || expectNode.isNull()) {
            return;
        }
        Object expectValue =
                expectNode.isBoolean()
                        ? expectNode.asBoolean()
                        : expectNode.isNumber() ? expectNode.asLong() : expectNode.asText();

        List<Option<?>> dependents =
                toOptionList(
                        conditionNode.path("optionRule").get("requiredOptions"),
                        registry,
                        true);
        if (dependents.isEmpty()) {
            return;
        }
        builder.conditional(
                (Option) controlOption, expectValue, dependents.toArray(new Option<?>[0]));
    }

    private void collectOptions(JsonNode node, Map<String, Option<?>> registry) {
        if (node == null || node.isNull()) {
            return;
        }
        if (node.isObject()) {
            if (node.hasNonNull("key") && node.has("type")) {
                String key = node.get("key").asText();
                if (!registry.containsKey(key)) {
                    Option<?> option = toOption(node);
                    if (option != null) {
                        registry.put(key, option);
                    }
                }
            }
            node.fields().forEachRemaining(entry -> collectOptions(entry.getValue(), registry));
        } else if (node.isArray()) {
            node.forEach(child -> collectOptions(child, registry));
        }
    }

    private List<Option<?>> toOptionList(JsonNode optionsNode, Map<String, Option<?>> registry) {
        return toOptionList(optionsNode, registry, false);
    }

    /**
     * @param nestedRequired 为 true 时，入参是 requiredOptions 数组（元素里再套 options），
     *     否则直接是 options 数组
     */
    private List<Option<?>> toOptionList(
            JsonNode optionsNode, Map<String, Option<?>> registry, boolean nestedRequired) {
        List<Option<?>> result = new ArrayList<>();
        for (JsonNode element : iterable(optionsNode)) {
            JsonNode optionNode = nestedRequired ? element.get("options") : element;
            if (nestedRequired) {
                for (JsonNode inner : iterable(optionNode)) {
                    addOption(inner, registry, result);
                }
            } else if (optionNode != null) {
                addOption(optionNode, registry, result);
            }
        }
        return result;
    }

    private void addOption(
            JsonNode optionNode, Map<String, Option<?>> registry, List<Option<?>> result) {
        String key = optionNode.path("key").asText(null);
        if (key == null) {
            return;
        }
        Option<?> option = registry.get(key);
        if (option == null) {
            option = toOption(optionNode);
            if (option != null) {
                registry.put(key, option);
            }
        }
        if (option != null && result.stream().noneMatch(item -> item.key().equals(key))) {
            result.add(option);
        }
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private Option<?> toOption(JsonNode node) {
        String key = node.path("key").asText(null);
        if (key == null) {
            return null;
        }
        String typeName = node.path("type").asText("java.lang.String");
        JsonNode defaultNode = node.get("defaultValue");

        List<String> optionValues = new ArrayList<>();
        for (JsonNode value : iterable(node.get("optionValues"))) {
            optionValues.add(value.asText());
        }
        if (optionValues.isEmpty() && !"java.lang.Boolean".equals(typeName)) {
            // 当前引擎构建不返回 optionValues；从连接器 jar 反射枚举常量兜底。
            optionValues = resolveEnumValues(typeName);
        }

        Option option;
        if (!optionValues.isEmpty()
                && !"java.lang.Boolean".equals(typeName)
                && !typeName.startsWith("java.util.List")
                && !typeName.startsWith("java.util.Map")) {
            // 3.1 的 optionValues 给出了枚举/单选的候选值，还原成 SingleChoiceOption，
            // 前端会渲染成下拉框；之前忽略这个字段导致枚举退化成文本框。
            Options.SingleChoiceOptionBuilder<String> builder =
                    Options.key(key).singleChoice(String.class, optionValues);
            option =
                    defaultNode == null || defaultNode.isNull()
                            ? builder.noDefaultValue()
                            : builder.defaultValue(defaultNode.asText());
        } else {
            switch (typeName) {
            case "java.lang.Boolean":
                {
                    Options.TypedOptionBuilder builder = Options.key(key).booleanType();
                    option =
                            defaultNode == null || defaultNode.isNull()
                                    ? builder.noDefaultValue()
                                    : builder.defaultValue(defaultNode.asBoolean());
                    break;
                }
            case "java.lang.Integer":
                {
                    Options.TypedOptionBuilder builder = Options.key(key).intType();
                    option =
                            defaultNode == null || defaultNode.isNull()
                                    ? builder.noDefaultValue()
                                    : builder.defaultValue(defaultNode.asInt());
                    break;
                }
            case "java.lang.Long":
                {
                    Options.TypedOptionBuilder builder = Options.key(key).longType();
                    option =
                            defaultNode == null || defaultNode.isNull()
                                    ? builder.noDefaultValue()
                                    : builder.defaultValue(defaultNode.asLong());
                    break;
                }
            case "java.lang.Double":
                {
                    Options.TypedOptionBuilder builder = Options.key(key).doubleType();
                    option =
                            defaultNode == null || defaultNode.isNull()
                                    ? builder.noDefaultValue()
                                    : builder.defaultValue(defaultNode.asDouble());
                    break;
                }
            case "java.lang.Float":
                {
                    Options.TypedOptionBuilder builder = Options.key(key).floatType();
                    option =
                            defaultNode == null || defaultNode.isNull()
                                    ? builder.noDefaultValue()
                                    : builder.defaultValue((float) defaultNode.asDouble());
                    break;
                }
            case "java.math.BigDecimal":
                {
                    Options.TypedOptionBuilder builder = Options.key(key).bigDecimalType();
                    option =
                            defaultNode == null || defaultNode.isNull()
                                    ? builder.noDefaultValue()
                                    : builder.defaultValue(new BigDecimal(defaultNode.asText()));
                    break;
                }
            case "java.time.Duration":
                // Duration 在 JSON 里是数字+单位，无法安全还原，交给用户填
                option = Options.key(key).durationType().noDefaultValue();
                break;
            default:
                if (typeName.startsWith("java.util.List")) {
                    option = Options.key(key).listType().noDefaultValue();
                } else if (typeName.startsWith("java.util.Map")) {
                    option = Options.key(key).mapType().noDefaultValue();
                } else {
                    // 枚举、匿名内部类（引擎序列化出来是 Foo$1@1a2b3c）、连接器自定义类：
                    // 都退化成字符串，表单里表现为普通文本输入（见类注释的精度损失说明）
                    Options.TypedOptionBuilder builder = Options.key(key).stringType();
                    option =
                            defaultNode == null || defaultNode.isNull()
                                    ? builder.noDefaultValue()
                                    : builder.defaultValue(defaultNode.asText());
                }
                break;
            }
        }

        String description = node.hasNonNull("description") ? node.get("description").asText() : null;
        if (description != null && !description.isEmpty()) {
            option = option.withDescription(description);
        }
        List<String> fallbackKeys = new ArrayList<>();
        for (JsonNode fallback : iterable(node.get("fallbackKeys"))) {
            fallbackKeys.add(fallback.asText());
        }
        if (!fallbackKeys.isEmpty()) {
            option = option.withFallbackKeys(fallbackKeys.toArray(new String[0]));
        }
        return option;
    }

    /**
     * 引擎的 option type 形如 org.apache.seatunnel.connectors...StartMode。
     * 连接器 jar 在 classpath 上时，直接反射枚举常量；加载失败则保持原来的文本输入。
     */
    private List<String> resolveEnumValues(String typeName) {
        if (typeName == null
                || !typeName.contains(".")
                || typeName.startsWith("java.")
                || typeName.startsWith("javax.")
                || typeName.startsWith("jakarta.")) {
            return Collections.emptyList();
        }
        return ENUM_VALUES.computeIfAbsent(typeName, this::loadEnumValues);
    }

    private List<String> loadEnumValues(String typeName) {
        try {
            Class<?> clazz = Class.forName(typeName, false, connectorClassLoader());
            if (!clazz.isEnum()) {
                return Collections.emptyList();
            }
            Object[] constants = clazz.getEnumConstants();
            if (constants == null || constants.length == 0) {
                return Collections.emptyList();
            }
            List<String> values = new ArrayList<>(constants.length);
            for (Object constant : constants) {
                values.add(((Enum<?>) constant).name());
            }
            log.debug("从连接器类 {} 解析到 {} 个枚举值", typeName, values.size());
            return values;
        } catch (Throwable t) {
            log.debug("无法从连接器类 {} 解析枚举值: {}", typeName, t.toString());
            return Collections.emptyList();
        }
    }

    /**
     * 优先用应用 classpath；如果部署时把引擎连接器 jar 放到
     * {@code ${ST_WEB_BASEDIR_PATH}/connectors}，也会一并加载。
     */
    private ClassLoader connectorClassLoader() {
        ClassLoader loader = connectorClassLoader;
        if (loader != null) {
            return loader;
        }
        synchronized (this) {
            if (connectorClassLoader == null) {
                connectorClassLoader = buildConnectorClassLoader();
            }
            return connectorClassLoader;
        }
    }

    private ClassLoader buildConnectorClassLoader() {
        ClassLoader parent = EngineConnectorMetadataService.class.getClassLoader();
        String base = System.getenv("ST_WEB_BASEDIR_PATH");
        if (base == null || base.isEmpty()) {
            base = System.getenv("SEATUNNEL_HOME");
        }
        if (base == null || base.isEmpty()) {
            log.debug("未设置 ST_WEB_BASEDIR_PATH / SEATUNNEL_HOME，连接器枚举只从应用 classpath 加载");
            return parent;
        }
        File[] jars =
                new File(base, "connectors")
                        .listFiles((dir, name) -> name.toLowerCase().endsWith(".jar"));
        log.debug("连接器枚举 ClassLoader 基目录: {}, jars: {}", base, jars == null ? 0 : jars.length);
        if (jars == null || jars.length == 0) {
            return parent;
        }
        URL[] urls = new URL[jars.length];
        try {
            for (int i = 0; i < jars.length; i++) {
                urls[i] = jars[i].toURI().toURL();
            }
            return new URLClassLoader(urls, parent);
        } catch (Exception e) {
            log.warn("加载 {} 下的连接器 jar 失败: {}", base, e.toString());
            return parent;
        }
    }

    private static Iterable<JsonNode> iterable(JsonNode node) {
        if (node == null || !node.isArray()) {
            return Collections.emptyList();
        }
        return node;
    }

    private static String key(String pluginType, String pluginName) {
        return pluginType + ":" + pluginName;
    }

    private static final class Candidate {
        private final PluginType pluginType;
        private final String pluginName;
        private final String artifactId;

        private Candidate(PluginType pluginType, String pluginName, String artifactId) {
            this.pluginType = pluginType;
            this.pluginName = pluginName;
            this.artifactId = artifactId;
        }
    }

    private static final class Entry {
        private final PluginIdentifier pluginIdentifier;
        private final ConnectorInfo connectorInfo;
        private final OptionRule optionRule;
        private final FormStructure formStructure;

        private Entry(
                PluginIdentifier pluginIdentifier,
                ConnectorInfo connectorInfo,
                OptionRule optionRule,
                FormStructure formStructure) {
            this.pluginIdentifier = pluginIdentifier;
            this.connectorInfo = connectorInfo;
            this.optionRule = optionRule;
            this.formStructure = formStructure;
        }
    }

    private static final class Snapshot {
        private final Map<PluginType, List<ConnectorInfo>> connectors;
        private final Map<String, Entry> entries;

        private Snapshot(Map<PluginType, List<ConnectorInfo>> connectors, Map<String, Entry> entries) {
            this.connectors = connectors;
            this.entries = entries;
        }

        private static Snapshot empty() {
            return new Snapshot(Collections.emptyMap(), Collections.emptyMap());
        }

        private boolean isEmpty() {
            return entries.isEmpty();
        }
    }
}
