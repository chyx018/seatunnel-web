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

import { h, ref, watch, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { EditOutlined } from '@ant-design/icons-vue'
import { useTableOperation } from '@/hooks'
import type { TableColumnsType } from 'ant-design-vue'

export function useColumns(onCallback: Function) {
  const { t } = useI18n()
  const columns = ref<TableColumnsType>([])
  const getColumns = (): TableColumnsType => {
    return [
      {
        title: 'ID',
        key: 'id',
        customRender: ({ index }) => index + 1
      },
      {
        title: t('virtual_tables.table_name'),
        dataIndex: 'tableName',
        key: 'tableName',
        align: 'left'
      },
      {
        title: t('virtual_tables.database_name'),
        dataIndex: 'databaseName',
        key: 'databaseName',
        align: 'left'
      },
      {
        title: t('virtual_tables.source_name'),
        dataIndex: 'datasourceName',
        key: 'datasourceName',
        align: 'left'
      },
      {
        title: t('virtual_tables.source_type'),
        dataIndex: 'pluginName',
        key: 'pluginName'
      },
      {
        title: t('virtual_tables.creator'),
        dataIndex: 'createUserName',
        key: 'createUserName'
      },
      {
        title: t('virtual_tables.creation_time'),
        dataIndex: 'createTime',
        key: 'createTime'
      },
      {
        title: t('virtual_tables.updater'),
        dataIndex: 'updateUserName',
        key: 'updateUserName'
      },
      {
        title: t('virtual_tables.update_time'),
        dataIndex: 'updateTime',
        key: 'updateTime'
      },
      useTableOperation({
        title: t('virtual_tables.operation'),
        key: 'operation',
        buttons: [
          {
            text: t('datasource.edit'),
            icon: h(EditOutlined),
            onClick: (record: any) => void onCallback(record.tableId, 'edit')
          },
          {
            isDelete: true,
            text: t('datasource.delete'),
            onPositiveClick: (record: any) =>
              void onCallback(record.tableId, 'delete'),
            negativeText: t('datasource.cancel'),
            positiveText: t('datasource.confirm'),
            popTips: t('datasource.delete_confirm')
          }
        ]
      })
    ]
  }

  watch(useI18n().locale, () => {
    columns.value = getColumns()
  })

  onMounted(() => {
    columns.value = getColumns()
  })

  return {
    columns
  }
}
