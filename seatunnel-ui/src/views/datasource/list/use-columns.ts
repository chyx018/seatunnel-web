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

import { h } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button, Popconfirm, Popover, Space, Tooltip } from 'ant-design-vue'
import { DeleteOutlined, EditOutlined } from '@ant-design/icons-vue'
import JsonHighlight from '../components/json-highlight'
import { useSettingStore } from '@/store/setting'
import type { TableColumnsType } from 'ant-design-vue'

export function useColumns(onCallback: Function) {
  const { t } = useI18n()
  const settingStore = useSettingStore()

  const getColumns = (): TableColumnsType => {
    const columns: TableColumnsType = []

    if (settingStore.getSequenceColumn) {
      columns.push({
        title: '#',
        key: 'index',
        width: 50,
        customRender: ({ index }) => index + 1
      })
    }

    if (settingStore.getDataUniqueValue) {
      columns.push({
        title: t('datasource.id'),
        dataIndex: 'id',
        key: 'id'
      })
    }

    columns.push(
      {
        title: t('datasource.datasource_name'),
        dataIndex: 'datasourceName',
        key: 'datasourceName'
      },
      {
        title: t('datasource.datasource_user_name'),
        dataIndex: 'createUserName',
        key: 'createUserName'
      },
      {
        title: t('datasource.datasource_type'),
        dataIndex: 'pluginName',
        key: 'pluginName',
        width: 180
      },
      {
        title: t('datasource.datasource_parameter'),
        key: 'parameter',
        width: 180,
        customRender: ({ record }) =>
          record.datasourceConfig
            ? h(
                Popover,
                { trigger: 'click' },
                {
                  default: () =>
                    h(
                      Button,
                      { type: 'link' },
                      { default: () => t('datasource.click_to_view') }
                    ),
                  content: () =>
                    h(JsonHighlight, {
                      params: JSON.stringify(record.datasourceConfig)
                    })
                }
              )
            : '--'
      },
      {
        title: t('datasource.description'),
        key: 'description',
        customRender: ({ record }) => record.description || '-'
      },
      {
        title: t('datasource.create_time'),
        dataIndex: 'createTime',
        key: 'createTime'
      },
      {
        title: t('datasource.update_time'),
        dataIndex: 'updateTime',
        key: 'updateTime'
      },
      {
        title: t('datasource.operation'),
        key: 'operation',
        fixed: 'right',
        width: 100,
        customRender: ({ record }) =>
          h(Space, null, {
            default: () => [
              h(
                Tooltip,
                { title: t('datasource.edit') },
                {
                  default: () =>
                    h(Button, {
                      type: 'primary',
                      shape: 'circle',
                      size: 'small',
                      icon: h(EditOutlined),
                      onClick: () => onCallback(record.id, 'edit')
                    })
                }
              ),
              h(
                Tooltip,
                { title: t('datasource.delete') },
                {
                  default: () =>
                    h(
                      Popconfirm,
                      {
                        title: t('datasource.delete_confirm'),
                        okText: t('datasource.confirm'),
                        cancelText: t('datasource.cancel'),
                        onConfirm: () => onCallback(record.id, 'delete')
                      },
                      {
                        default: () =>
                          h(Button, {
                            danger: true,
                            shape: 'circle',
                            size: 'small',
                            icon: h(DeleteOutlined)
                          })
                      }
                    )
                }
              )
            ]
          })
      }
    )

    return columns
  }

  return {
    getColumns
  }
}
