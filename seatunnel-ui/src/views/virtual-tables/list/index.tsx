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

import { defineComponent } from 'vue'
import { Button, Card, Input, Select, Space, Table } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useTable } from './use-table'
import { useColumns } from './use-columns'
import { useSource } from '@/views/datasource/components/use-source'
import styles from '../index.module.scss'

const VirtualTablesList = defineComponent({
  setup() {
    const { t } = useI18n()
    const router = useRouter()
    const { state: sourceState } = useSource(true)
    const { columns } = useColumns(
      (id: string, type: 'edit' | 'delete') => {
        if (type === 'edit') {
          router.push({ name: 'virtual-tables-editor', params: { id: id } })
        } else {
          onDelete(id)
        }
      }
    )
    const {
      state,
      onSearch,
      onDelete,
      onPageChange,
      onPageSizeChange
    } = useTable()

    return () => (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card title={t('virtual_tables.virtual_tables')}>
          {{
            extra: () => (
              <Space>
                <Select
                  allowClear
                  value={state.params.pluginName}
                  onUpdate:value={(value: string) =>
                    (state.params.pluginName = value)
                  }
                  placeholder={t('virtual_tables.source_type_tips')}
                  options={sourceState.types.map((group: any) => ({
                    label: group.label,
                    options: group.children
                  }))}
                  class={styles['type-width']}
                />
                <Input
                  allowClear
                  value={state.params.datasourceName}
                  onUpdate:value={(value: string) =>
                    (state.params.datasourceName = value)
                  }
                  placeholder={t('virtual_tables.source_name_tips')}
                />
                <Button type='primary' onClick={onSearch}>
                  {t('virtual_tables.search')}
                </Button>
                <Button
                  onClick={() => {
                    router.push({ name: 'virtual-tables-create' })
                  }}
                  type='primary'
                  ghost
                >
                  {t('virtual_tables.create')}
                </Button>
              </Space>
            )
          }}
        </Card>
        <Card>
          <Table
            rowKey='tableId'
            columns={columns.value}
            dataSource={state.list}
            loading={state.loading}
            pagination={{
              current: state.page,
              pageSize: state.pageSize,
              total: state.itemCount,
              showSizeChanger: true,
              showQuickJumper: true,
              pageSizeOptions: ['10', '30', '50'],
              onChange: (current: number, size: number) =>
                size !== state.pageSize
                  ? onPageSizeChange(size)
                  : onPageChange(current)
            }}
          />
        </Card>
      </Space>
    )
  }
})

export default VirtualTablesList
