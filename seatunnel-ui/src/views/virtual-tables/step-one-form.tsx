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
import { defineComponent, ref, toRef } from 'vue'
import { Form, FormItem, Input, Select } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useSource } from '../datasource/components/use-source'
import { useTable } from '../datasource/list/use-table'
import styles from './index.module.scss'

const StepOneForm = defineComponent({
  name: 'StepOneForm',
  props: {
    params: {
      type: Object,
      default: {}
    }
  },
  setup(props, { expose }) {
    const { t } = useI18n()
    const { state: sourceState } = useSource(true)
    const { data: datasourceState, getList } = useTable()
    const rules = {
      pluginName: [
        {
          required: true,
          trigger: 'change',
          message: t('virtual_tables.source_type_tips')
        }
      ],
      datasourceName: [
        {
          required: true,
          trigger: 'change',
          message: t('virtual_tables.source_name_tips')
        }
      ],
      tableName: [
        {
          required: true,
          trigger: 'change',
          message: t('virtual_tables.virtual_tables_name_tips')
        }
      ]
    }
    const paramsRef = toRef(props, 'params')
    const stepOneFormRef = ref()

    const handleUpdateType = (type: string) => {
      if (type === paramsRef.value.pluginName) return
      datasourceState.pageSize = 99999
      getList(type)
      paramsRef.value.datasourceName = null
      paramsRef.value.tableName = null
    }

    expose({
      validate: async () => {
        await stepOneFormRef.value.validate()
      }
    })

    return () => (
      <Form
        rules={rules}
        ref={stepOneFormRef}
        labelAlign='right'
        model={paramsRef.value}
        labelCol={{ style: { width: '100px' } }}
      >
        <FormItem label={t('virtual_tables.source_type')} name='pluginName'>
          <Select
            showSearch
            value={props.params.pluginName}
            placeholder={t('virtual_tables.source_type_tips')}
            options={sourceState.types.map((group: any) => ({
              label: group.label,
              options: group.children
            }))}
            loading={sourceState.loading}
            class={styles['type-width']}
            onChange={(value: string) => void handleUpdateType(value)}
          />
        </FormItem>
        <FormItem
          label={t('virtual_tables.source_name')}
          name='datasourceName'
        >
          <Select
            showSearch
            value={paramsRef.value.datasourceName}
            placeholder={t('virtual_tables.source_name_tips')}
            options={datasourceState.list.map(
              (item: { datasourceName: string; id: string }) => ({
                label: item.datasourceName,
                value: item.datasourceName,
                id: item.id
              })
            )}
            class={styles['type-width']}
            onChange={(value: string, option: { id: string }) => {
              paramsRef.value.datasourceId = option.id
            }}
          />
        </FormItem>
        <FormItem
          label={t('virtual_tables.virtual_tables_name')}
          name='tableName'
        >
          <Input
            allowClear
            value={paramsRef.value.tableName}
            onUpdate:value={(value: string) =>
              (paramsRef.value.tableName = value)
            }
            placeholder={t('virtual_tables.virtual_tables_name_tips')}
            class={styles['type-width']}
          />
        </FormItem>
      </Form>
    )
  }
})

export default StepOneForm
