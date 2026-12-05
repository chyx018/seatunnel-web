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

import { defineComponent, onMounted, toRefs, watch } from 'vue'
import { Card, Space, Table } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useRunningInstance } from './use-running-instance'

const RunningInstance = defineComponent({
  name: 'RunningInstance',
  setup() {
    const { t } = useI18n()
    const { variables, getTableData, createColumns } = useRunningInstance()

    onMounted(() => {
      createColumns(variables)
      getTableData()
    })

    watch(useI18n().locale, () => {
      createColumns(variables)
    })

    return {
      t,
      ...toRefs(variables)
    }
  },
  render() {
    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card>
          <Table
            rowKey={(_record: any, index: number) => String(index)}
            loading={this.loadingRef}
            columns={this.columns}
            dataSource={this.tableData}
            pagination={false}
          />
        </Card>
      </Space>
    )
  }
})

export { RunningInstance }