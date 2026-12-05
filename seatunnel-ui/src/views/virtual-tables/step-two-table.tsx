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
import { defineComponent, PropType, toRef, ref, onMounted } from 'vue'
import {
  Button,
  Empty,
  Input,
  Popconfirm,
  Select,
  Space,
  Tooltip,
  Typography
} from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { EditOutlined, DeleteOutlined } from '@ant-design/icons-vue'
import styles from './index.module.scss'

const EditRow = defineComponent({
  name: 'EditRow',
  props: {
    row: {
      type: Object as PropType<any>,
      default: {}
    },
    plain: {
      type: Boolean,
      default: false
    },
    fieldTypes: {
      type: Array as PropType<string[]>,
      default: []
    }
  },
  emits: ['updateValue', 'delete'],
  setup(props, { emit }) {
    const { t } = useI18n()
    const inputRef = ref()
    const fieldTypeRef = ref()
    const onUpdateValue = (field: keyof any, value: any) => {
      emit('updateValue', field, value)
    }
    onMounted(() => {
      inputRef.value?.focus()
    })
    return () => (
      <tr>
        <td>
          <Input
            autofocus
            allowClear
            status={props.row.fieldName ? undefined : 'error'}
            value={props.row.fieldName}
            onUpdate:value={(value: string) =>
              void onUpdateValue('fieldName', value)
            }
            ref={inputRef}
          />
          {!props.row.fieldName && (
            <div style={{ color: '#ff4d4f', fontSize: '12px', lineHeight: '14px' }}>
              {t('virtual_tables.field_name_tips')}
            </div>
          )}
        </td>
        <td>
          <div v-show={props.row.isEdit}>
            <Select
              ref={fieldTypeRef}
              showSearch
              value={props.row.fieldType}
              options={props.fieldTypes.map((item) => ({
                label: item,
                value: item
              }))}
              onChange={(value: string) =>
                void onUpdateValue('fieldType', value)
              }
            />
          </div>
        </td>
        <td>
          <Select
            value={props.row.nullable as number}
            options={[
              { value: 1, label: t('virtual_tables.yes') },
              { value: 0, label: t('virtual_tables.no') }
            ]}
            onChange={(value: number) => void onUpdateValue('nullable', value)}
          />
        </td>
        <td>
          <Select
            value={props.row.primaryKey as number}
            options={[
              { value: 1, label: t('virtual_tables.yes') },
              { value: 0, label: t('virtual_tables.no') }
            ]}
            onChange={(value: number) =>
              void onUpdateValue('primaryKey', value)
            }
          />
        </td>
        <td>
          <Input
            allowClear
            value={props.row.fieldComment}
            onUpdate:value={(value: string) =>
              void onUpdateValue('fieldComment', value)
            }
          />
        </td>
        <td>
          <Input
            allowClear
            value={props.row.defaultValue}
            onUpdate:value={(value: string) =>
              void onUpdateValue('defaultValue', value)
            }
          />
        </td>
        {!props.plain && (
          <td>
            <Space align='start'>
              <Button
                size='small'
                onClick={() => void onUpdateValue('isEdit', false)}
              >
                {t('virtual_tables.cancel')}
              </Button>
              <Button
                type='primary'
                size='small'
                onClick={() => {
                  if (!props.row.fieldName) {
                    inputRef.value?.focus()
                    return
                  }
                  if (!props.row.fieldType) {
                    fieldTypeRef.value?.focus()
                    return
                  }
                  onUpdateValue('isEdit', false)
                }}
              >
                {t('virtual_tables.confirm')}
              </Button>
            </Space>
          </td>
        )}
      </tr>
    )
  }
})

const StepTwoTable = defineComponent({
  name: 'StepTwoTable',
  props: {
    list: {
      type: Array as PropType<any[]>,
      default: []
    },
    plain: {
      type: Boolean,
      default: false
    },
    fieldTypes: {
      type: Array as PropType<string[]>,
      default: []
    }
  },
  setup(props) {
    const { t } = useI18n()
    const listRef = toRef(props, 'list')
    return () => (
      <table class={['ant-table', styles['step-two-table']]}>
        <thead class='ant-table-thead'>
          <tr>
            <th>
              <Typography.Text type='danger'>*</Typography.Text>
              {t('virtual_tables.field_name')}
            </th>
            <th class={styles['table-cell-center']}>
              <Typography.Text type='danger'>*</Typography.Text>
              {t('virtual_tables.field_type')}
            </th>
            <th class={styles['table-cell-center']}>
              <Typography.Text type='danger'>*</Typography.Text>
              {t('virtual_tables.is_null')}
            </th>
            <th class={styles['table-cell-center']}>
              <Typography.Text type='danger'>*</Typography.Text>
              {t('virtual_tables.is_primary_key')}
            </th>
            <th>{t('virtual_tables.description')}</th>
            <th>{t('virtual_tables.default_value')}</th>
            {!props.plain && <th>{t('virtual_tables.operation')}</th>}
          </tr>
        </thead>
        <tbody class='ant-table-tbody'>
          {listRef.value.map((row, index) =>
            row.isEdit && !props.plain ? (
              <EditRow
                key={row.key}
                row={row}
                plain={props.plain}
                fieldTypes={props.fieldTypes}
                onUpdateValue={(field: keyof any, value: any) => {
                  // @ts-ignore
                  listRef.value[index][field] = value
                }}
                class={styles[row.isEdit ? 'edit-row' : 'plain-row']}
              />
            ) : (
              <tr>
                <td>
                  <span>{row.fieldName}</span>
                </td>
                <td class={styles['table-cell-center']}>
                  <span>{row.fieldType}</span>
                </td>
                <td class={styles['table-cell-center']}>
                  <span>
                    {row.nullable
                      ? t('virtual_tables.yes')
                      : t('virtual_tables.no')}
                  </span>
                </td>
                <td class={styles['table-cell-center']}>
                  <span>
                    {row.primaryKey
                      ? t('virtual_tables.yes')
                      : t('virtual_tables.no')}
                  </span>
                </td>
                <td>
                  <span>{row.fieldComment}</span>
                </td>
                <td>
                  <span>{row.defaultValue}</span>
                </td>
                {!props.plain && (
                  <td>
                    <Space align='start'>
                      <Tooltip title={t('virtual_tables.edit')}>
                        <Button
                          type='primary'
                          shape='circle'
                          size='small'
                          icon={<EditOutlined />}
                          onClick={() => {
                            listRef.value[index]['isEdit'] = true
                          }}
                        />
                      </Tooltip>
                      <Tooltip title={t('virtual_tables.delete')}>
                        <Popconfirm
                          title={t('virtual_tables.delete_confirm')}
                          onConfirm={() => {
                            listRef.value.splice(index, 1)
                          }}
                        >
                          <Button
                            danger
                            shape='circle'
                            size='small'
                            icon={<DeleteOutlined />}
                          />
                        </Popconfirm>
                      </Tooltip>
                    </Space>
                  </td>
                )}
              </tr>
            )
          )}
          <tr v-show={!listRef.value.length}>
            <td colspan={6}>
              <Empty />
            </td>
          </tr>
        </tbody>
      </table>
    )
  }
})

export default StepTwoTable
