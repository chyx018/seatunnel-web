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

package org.apache.seatunnel.app.domain.request;

import io.swagger.annotations.ApiModelProperty;
import lombok.Data;

@Data
public class BasePageReq {
    @ApiModelProperty(value = "page number", required = true, dataType = "Integer")
    private Integer pageNo;

    @ApiModelProperty(value = "page size", required = true, dataType = "Integer")
    private Integer pageSize;

    /**
     * 转成 0 基页号（DAO 再乘 pageSize 得到 SQL 的 OFFSET）。
     *
     * <p>PG 迁移：MySQL 的 `LIMIT ?, ?` 遇到负数偏移量会静默按 0 处理，PostgreSQL 直接抛
     * `ERROR: OFFSET must not be negative`。前端可能传 pageNo=0（1 基页号的边界值），
     * 会把这里的值算成 -1，进而在 SQL 里变成负 OFFSET，所以统一夹紧到 0。
     */
    public int getRealPageNo() {
        return Math.max(pageNo - 1, 0);
    }
}
