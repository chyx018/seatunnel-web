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

import { defineComponent, nextTick, PropType, ref } from 'vue'
import {
  AutoComplete,
  Checkbox,
  CheckboxGroup,
  Form,
  FormItem,
  Input,
  Radio,
  RadioGroup,
  Select,
  Space,
  Spin,
  Transfer
} from 'ant-design-vue'
import { DynamicFormItem } from '@/components/dynamic-form/dynamic-form-item'
import { KINDS } from './config'
import {
  useConfigurationForm,
  getSceneModeOptions
} from './use-configuration-form'
import { useI18n } from 'vue-i18n'
import type { NodeType, TableOption, State } from './types'
import { debounce } from 'lodash'

const ConfigurationForm = defineComponent({
  name: 'ConfigurationForm',
  props: {
    // eslint-disable-next-line vue/require-default-prop
    nodeType: {
      type: String as PropType<string>
    },
    // eslint-disable-next-line vue/require-default-prop
    nodeId: {
      type: String as PropType<string>
    },
    // eslint-disable-next-line vue/require-default-prop
    transformType: {
      type: String as PropType<string>
    }
  },
  emits: ['tableNameChange'],
  setup(props, { expose, emit }) {
    const {
      state,
      dagStore,
      getDatasourceOptions,
      getDatabaseOptions,
      getTableOptions,
      updateFormValues
    } = useConfigurationForm(
      props.nodeType as NodeType,
      props.transformType as string
    )
    const { t } = useI18n()
    const formRef = ref()

    const onTableChange = (tableName: any) => {
      state.model.tableName = tableName
      if (props.nodeType === 'sink' && state.model.database) {
        getTableOptions(state.model.database, '')
      }
      emit('tableNameChange', state.model)
    }

    const prevQueryTableName = ref('')
    const onTableSearch = debounce(async (tableName: any) => {
      // If it is a sink node and there is input content.
      if (props.nodeType === 'sink' && tableName) {
        try {
          // rely on database
          if (state.model.database && prevQueryTableName.value !== tableName) {
            await getTableOptions(state.model.database, tableName)
            prevQueryTableName.value = tableName

            // If there are no results after searching, add user input as a custom value to the options
            const existingOption = state.tableOptions.find(
                (option: TableOption) => option.value === tableName
            )

            if (!existingOption) {
              const newOption: TableOption = {
                label: tableName,
                value: tableName
              }
              state.tableOptions = [...state.tableOptions, newOption]
            }
          }
        } catch (err) {
          // If the interface call fails, also use user input as a custom value
          const existingOption = state.tableOptions.find(
              (option: TableOption) => option.value === tableName
          )

          if (!existingOption) {
            const newOption: TableOption = {
              label: tableName,
              value: tableName
            }
            state.tableOptions = [...state.tableOptions, newOption]
          }
        }
      } else {
        // The source node maintains its original logic
        if (state.model.database && prevQueryTableName.value !== tableName) {
          getTableOptions(state.model.database, tableName)
          prevQueryTableName.value = tableName
        }
      }
    }, 1000)

    const onDatabaseChange = (v: any) => {
      nextTick(() => {
      if(state.model.database) {
        let size = state.model.sceneMode === 'MULTIPLE_TABLE' ? 9999999 : 100
          getTableOptions(state.model.database as any, '', size)
        }
      })
    }

    expose({
      validate: async () => {
        try {
          await formRef.value.validate()
          return true
        } catch (err) {
          return false
        }
      },
      getValues: () => state.model,
      setValues: updateFormValues
    })

    return () => (
      <Spin spinning={state.loading}>
        <Form ref={formRef} model={state.model} rules={state.rules}>
          <FormItem
            label={t('project.synchronization_definition.node_name')}
            name='name'
          >
            <Input
              allowClear
              value={state.model.name}
              onUpdate:value={(value: string) => (state.model.name = value)}
              placeholder={t(
                'project.synchronization_definition.node_name_placeholder'
              )}
            />
          </FormItem>

          {props.nodeType === 'source' && (
            <FormItem
              label={t('project.synchronization_definition.scene_mode')}
              name='sceneMode'
            >
              <Select
                showSearch
                options={getSceneModeOptions(dagStore.getDagInfo.jobType, t)}
                value={state.model.sceneMode}
                onChange={(v: any) => {
                  if (v !== state.model.sceneMode) {
                    state.model.sceneMode = v
                    getDatasourceOptions(v)
                    state.model.datasourceInstanceId = null
                    state.model.database = null
                    state.model.tableName = null
                    state.formStructure = []
                    state.databaseOptions = []
                    state.tableOptions = []
                  }
                }}
              />
            </FormItem>
          )}

          {props.nodeType !== 'transform' && (
            <FormItem
              label={t('project.synchronization_definition.source_name')}
              name='datasourceInstanceId'
            >
              <Select
                showSearch
                loading={state.datasourceLoading}
                options={state.datasourceOptions}
                value={state.model.datasourceInstanceId}
                onChange={(v: any, option: any) => {
                  if (v !== state.model.datasourceInstanceId) {
                    state.model.datasourceInstanceId = v
                    getDatabaseOptions(v, option)
                    state.model.database = null
                    state.model.tableName = null
                    state.tableOptions = []
                  }
                }}
              />
            </FormItem>
          )}

          {props.nodeType !== 'transform' && (
            <FormItem
              label={t('project.synchronization_definition.database')}
              name='database'
            >
              <Select
                showSearch
                loading={state.databaseLoading}
                mode={
                  state.model.sceneMode === 'SPLIT_TABLE'
                    ? 'multiple'
                    : undefined
                }
                options={state.databaseOptions}
                value={state.model.database}
                onChange={(v: any) => {
                  if (v !== state.model.database) {
                    state.model.database = v
                    onDatabaseChange(v)
                    state.model.tableName = null
                  }
                }}
              />
            </FormItem>
          )}

          {dagStore.getDagInfo.jobType === 'DATA_INTEGRATION' &&
            (props.nodeType === 'sink' || props.nodeType === 'source') && (
              <FormItem
                label={t('project.synchronization_definition.table_name')}
                name='tableName'
              >
                {props.nodeType === 'sink' ? (
                  <AutoComplete
                    allowClear
                    loading={state.tableLoading}
                    options={state.tableOptions}
                    value={state.model.tableName ?? undefined}
                    placeholder={t(
                      'project.synchronization_definition.target_name_tips'
                    )}
                    onSearch={onTableSearch}
                    onChange={(value: string) =>
                      (state.model.tableName = value)
                    }
                    onSelect={(value: string) => onTableChange(value)}
                  />
                ) : (
                  <Select
                    showSearch
                    filterOption={false}
                    allowClear
                    loading={state.tableLoading}
                    options={state.tableOptions}
                    value={state.model.tableName}
                    placeholder={t(
                      'project.synchronization_definition.target_name_tips'
                    )}
                    onSearch={onTableSearch}
                    onChange={onTableChange}
                  />
                )}
              </FormItem>
            )}

          {state.model.sceneMode === 'MULTIPLE_TABLE' && (
            <FormItem
              label={t('project.synchronization_definition.table_name')}
              name='tableName'
            >
              <Transfer
                style={{ width: '100%' }}
                showSearch
                titles={[
                  t('project.synchronization_definition.table_sync'),
                  t('project.synchronization_definition.selected_table')
                ]}
                dataSource={state.tableOptions.map((option: TableOption) => ({
                  key: option.value,
                  title: option.label
                }))}
                targetKeys={(state.model.tableName as string[]) || []}
                render={(item: any) => item.title}
                onChange={(keys: string[]) => onTableChange(keys)}
              />
            </FormItem>
          )}

          {props.transformType === 'FilterRowKind' && (
            <>
              <FormItem
                label={t('project.synchronization_definition.kind')}
                name='kind'
                rules={[{ required: true, validator: () => Promise.resolve() }]}
              >
                <RadioGroup
                  value={state.model.kind}
                  onChange={(event: any) =>
                    (state.model.kind = event.target.value)
                  }
                >
                  <Space>
                    <Radio value={0}>
                      {t('project.synchronization_definition.include_kind')}
                    </Radio>
                    <Radio value={1}>
                      {t('project.synchronization_definition.exclude_kind')}
                    </Radio>
                  </Space>
                </RadioGroup>
              </FormItem>
              <FormItem name='kinds'>
                <CheckboxGroup
                  value={state.model.kinds}
                  onChange={(value: any) => (state.model.kinds = value)}
                >
                  <Space>
                    {KINDS.map((kind) => (
                      <Checkbox value={kind.value}>{kind.label}</Checkbox>
                    ))}
                  </Space>
                </CheckboxGroup>
              </FormItem>
            </>
          )}

          {props.transformType === 'Sql' && (
            <FormItem
              label={t('project.synchronization_definition.sql_content_label')}
              name='query'
            >
              <Input.TextArea
                value={state.model.query}
                onUpdate:value={(value: string) =>
                  (state.model.query = value)
                }
                allowClear
                placeholder={t(
                  'project.synchronization_definition.sql_content_label_placeholder'
                )}
              />
            </FormItem>
          )}

          {state.formStructure.length > 0 && (
            <DynamicFormItem
              model={state.model}
              formStructure={state.formStructure}
              name={state.formName}
              locales={state.formLocales}
            />
          )}
        </Form>
      </Spin>
    )
  }
})

export default ConfigurationForm
