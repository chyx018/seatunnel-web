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

import { h, ref } from 'vue'
import {
  Button,
  Dropdown,
  Input,
  Menu,
  Modal,
  Popconfirm,
  Space,
  Tooltip,
  Typography
} from 'ant-design-vue'
import {
  EditOutlined,
  SwapOutlined,
  DeleteOutlined,
  ColumnHeightOutlined,
  CopyOutlined
} from '@ant-design/icons-vue'
import { useI18n } from 'vue-i18n'
import {
  COLUMN_WIDTH_CONFIG,
  calculateTableWidth
} from '@/common/column-width-config'
import { cloneDeep, remove, max } from 'lodash'
import SplitModal from './split-modal'
import type { TableColumns, TableColumn, ModelRecord } from './types'

export const useModelColumns = () => {
  const { t } = useI18n()
  const splitModalRef = ref()

  const handleSplit = (rowData: ModelRecord, outputData: ModelRecord[]) => {
    Modal.confirm({
      title: t('project.synchronization_definition.split_field'),
      content: () => h(SplitModal as any, { rowData, outputData, ref: splitModalRef }),
      okText: t('project.synchronization_definition.confirm'),
      cancelText: t('project.synchronization_definition.cancel'),
      onOk: () => {
        const { outputFields, separator, original_field } =
          splitModalRef.value.getFields()

        outputFields.forEach((field: string) => {
          outputData.push({
            ...rowData,
            name: field,
            isSplit: true,
            separator,
            original_field
          })
        })

        // For fields that have been split, the button is grayed out.
        const sourceGroup = outputData.filter((o: any) => !o.isSplit).map((o: any) => o.name)
        const splitGroup = outputData.filter((o: any) => o.isSplit).map((o: any) => o.original_field)

        splitGroup.forEach((s: any) => {
          if (sourceGroup.indexOf(s) >= 0) {
            outputData[sourceGroup.indexOf(s)].splitDisabled = true
          }
        })
      }
    })
  }

  const createColumns = ({
    nodeType,
    columnSelectable,
    transformType,
    outputTableData
  }: {
    nodeType: string
    columnSelectable: boolean
    transformType: string
    outputTableData: ModelRecord[]
  }) => {
    const renderNameEditor = (row: any, index: number) =>
      h('div', null, [
        h(Input as any, {
          value: outputTableData[index].name,
          status: !row.name ? 'error' : undefined,
          'onUpdate:value': (value: string) => {
            outputTableData[index].name = value
          },
          onBlur: () => {
            outputTableData[index].isEdit = false
          }
        }),
        !row.name &&
          h(
            'div',
            { style: { color: '#ff4d4f', fontSize: '12px' } },
            t('project.synchronization_definition.name_tips')
          )
      ])

    const renderNameWithEdit = (row: any, index: number) =>
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexWrap: 'nowrap',
            alignItems: 'center'
          }
        },
        [
          h(
            Typography.Text as any,
            { ellipsis: { tooltip: true } },
            () => row.name
          ),
          h(Button as any, {
            type: 'text',
            shape: 'circle',
            size: 'small',
            icon: h(EditOutlined),
            onClick: () => {
              outputTableData[index].isEdit = true
            }
          })
        ]
      )

    const basicColumns = [
      {
        title: '#',
        key: 'index',
        customRender: ({ index }: any) => index + 1,
        ...COLUMN_WIDTH_CONFIG['index']
      },
      {
        title: t('project.synchronization_definition.field_name'),
        key: 'name',
        dataIndex: 'name',
        ...COLUMN_WIDTH_CONFIG['name']
      },
      {
        title: t('project.synchronization_definition.field_type'),
        key: 'type',
        dataIndex: 'type',
        ...COLUMN_WIDTH_CONFIG['type'],
        ellipsis: true
      },
      {
        title: t('project.synchronization_definition.non_empty'),
        key: 'nullable',
        ...COLUMN_WIDTH_CONFIG['index'],
        customRender: ({ record }: any) =>
          record.nullable
            ? t('project.synchronization_definition.yes')
            : t('project.synchronization_definition.no')
      },
      {
        title: t('project.synchronization_definition.primary_key'),
        key: 'primaryKey',
        ...COLUMN_WIDTH_CONFIG['index'],
        customRender: ({ record }: any) =>
          record.primaryKey
            ? t('project.synchronization_definition.yes')
            : t('project.synchronization_definition.no')
      },
      {
        title: t('project.synchronization_definition.field_comment'),
        key: 'comment',
        dataIndex: 'comment',
        ...COLUMN_WIDTH_CONFIG['name'],
        ellipsis: true
      },
      {
        title: t('project.synchronization_definition.default_value'),
        key: 'defaultValue',
        dataIndex: 'defaultValue',
        ...COLUMN_WIDTH_CONFIG['state'],
        ellipsis: true
      }
    ] as any[]

    // AntD 的勾选列由 Table 的 rowSelection 提供，这里只负责去掉序号列
    const inputColumns = () =>
      (columnSelectable ? basicColumns.slice(1) : basicColumns) as TableColumns

    if (nodeType === 'transform' && transformType === 'FieldMapper') {
      const outputColumns = cloneDeep(basicColumns)
      const nameColumn = {
        title: t('project.synchronization_definition.field_name'),
        key: 'name',
        ...COLUMN_WIDTH_CONFIG['name'],
        customRender: ({ record, index }: any) =>
          record.isEdit
            ? renderNameEditor(record, index)
            : renderNameWithEdit(record, index)
      } as TableColumn
      outputColumns.splice(
        1,
        1,
        {
          title: t('project.synchronization_definition.original_field'),
          key: 'original_field',
          ...COLUMN_WIDTH_CONFIG['name'],
          customRender: ({ record }: any) => {
            return h('span', { class: record.isError && 'row-error' }, record.original_field)
          }
        },
        nameColumn
      )
      outputColumns.push({
        title: t('project.synchronization_definition.operation'),
        key: 'operation',
        ...COLUMN_WIDTH_CONFIG['operation'](2),
        customRender: ({ record, index }: any) => {
          return h(Space as any, null, {
            default: () => [
              h(
                Dropdown as any,
                {
                  trigger: ['click'],
                  overlay: () =>
                    h(Menu as any, {
                      items: [
                        {
                          label: t('project.synchronization_definition.move_to_top'),
                          disabled: index === 0,
                          key: 'move_to_top'
                        },
                        {
                          label: t(
                            'project.synchronization_definition.move_to_bottom'
                          ),
                          disabled: index === outputTableData.length - 1,
                          key: 'move_to_bottom'
                        },
                        {
                          label: t('project.synchronization_definition.move_up'),
                          disabled: index === 0,
                          key: 'move_up'
                        },
                        {
                          label: t('project.synchronization_definition.move_down'),
                          disabled: index === outputTableData.length - 1,
                          key: 'move_down'
                        }
                      ],
                      onClick: ({ key }: any) => {
                        if (key === 'move_to_top') {
                          const records = outputTableData.splice(index, 1)
                          outputTableData.unshift(records[0])
                        } else if (key === 'move_to_bottom') {
                          const records = outputTableData.splice(index, 1)
                          outputTableData.push(records[0])
                        } else if (key === 'move_up') {
                          changeIndex(outputTableData, index, index - 1)
                        } else if (key === 'move_down') {
                          changeIndex(outputTableData, index, index + 1)
                        }
                      }
                    })
                },
                {
                  default: () =>
                    h(Button as any, {
                      shape: 'circle',
                      size: 'small',
                      type: 'primary',
                      icon: h(SwapOutlined, { style: 'transform: rotate(90deg)' })
                    })
                }
              ),
              h(
                Popconfirm as any,
                {
                  title: t('project.synchronization_definition.delete_confirm'),
                  onConfirm: () => {
                    outputTableData.splice(index, 1)
                  }
                },
                {
                  default: () =>
                    h(Button as any, {
                      shape: 'circle',
                      size: 'small',
                      danger: true,
                      icon: h(DeleteOutlined)
                    })
                }
              )
            ]
          })
        }
      })
      return {
        inputColumns: inputColumns(),
        outputColumns: outputColumns,
        inputTableWidth: calculateTableWidth(basicColumns),
        outputTableWidth: calculateTableWidth(outputColumns)
      }
    }

    if (nodeType === 'transform' && transformType === 'MultiFieldSplit') {
      const outputColumns = cloneDeep(basicColumns)
      const nameColumn = {
        title: t('project.synchronization_definition.field_name'),
        key: 'name',
        ...COLUMN_WIDTH_CONFIG['name'],
        customRender: ({ record }: any) => {
          // Mark the same field name value in red.
          const onlyNameColumnTableData = outputTableData.map((o: any) => o.name)
          return h(
            'span',
            {
              class:
                onlyNameColumnTableData.indexOf(record.name) !==
                  onlyNameColumnTableData.lastIndexOf(record.name) && 'row-error'
            },
            record.name
          )
        }
      } as TableColumn
      outputColumns.splice(
        1,
        1,
        {
          title: t('project.synchronization_definition.original_field'),
          key: 'original_field',
          ...COLUMN_WIDTH_CONFIG['name'],
          customRender: ({ record }: any) => {
            return h('span', { class: record.isError && 'row-error' }, record.original_field)
          }
        },
        nameColumn
      )

      outputColumns.push({
        title: t('project.synchronization_definition.operation'),
        key: 'operation',
        ...COLUMN_WIDTH_CONFIG['operation'](1),
        width: 60,
        customRender: ({ record }: any) => {
          return record.isSplit
            ? h(
                Popconfirm as any,
                {
                  title: t('project.synchronization_definition.delete_confirm'),
                  onConfirm: () => {
                    // When a piece of information is deleted, the entries that
                    // are divided at the same time as the piece of information
                    // will be deleted together.
                    remove(
                      outputTableData,
                      (i) => i.original_field === record.original_field && i.isSplit
                    )

                    // After all the split fields are deleted, the Unsplit button is grayed out.
                    const sourceGroup = outputTableData
                      .filter((o: any) => !o.isSplit)
                      .map((o: any) => o.name)
                    const splitGroup = outputTableData
                      .filter((o: any) => o.isSplit)
                      .map((o: any) => o.original_field)

                    sourceGroup.forEach((s: any) => {
                      if (splitGroup.indexOf(s) < 0) {
                        outputTableData[sourceGroup.indexOf(s)].splitDisabled = false
                      }
                    })
                  }
                },
                {
                  default: () =>
                    h(Button as any, {
                      shape: 'circle',
                      size: 'small',
                      danger: true,
                      icon: h(DeleteOutlined)
                    })
                }
              )
            : h(
                Tooltip as any,
                { title: t('project.synchronization_definition.split') },
                {
                  default: () =>
                    h(Button as any, {
                      shape: 'circle',
                      size: 'small',
                      type: 'primary',
                      disabled: record.splitDisabled,
                      icon: h(ColumnHeightOutlined),
                      onClick: () => {
                        handleSplit(record, outputTableData)
                      }
                    })
                }
              )
        }
      })
      return {
        inputColumns: inputColumns(),
        outputColumns: outputColumns,
        inputTableWidth: calculateTableWidth(basicColumns),
        outputTableWidth: calculateTableWidth(outputColumns)
      }
    }

    if (nodeType === 'transform' && transformType === 'Copy') {
      const outputColumns = cloneDeep(basicColumns)

      const nameColumn = {
        title: t('project.synchronization_definition.field_name'),
        key: 'name',
        ...COLUMN_WIDTH_CONFIG['name'],
        customRender: ({ record, index }: any) => {
          // Mark the same field name value in red.
          const onlyNameColumnTableData = outputTableData.map((o: any) => o.name)
          return record.copyTimes !== -1
            ? h(
                'span',
                {
                  class:
                    onlyNameColumnTableData.indexOf(record.name) !==
                      onlyNameColumnTableData.lastIndexOf(record.name) &&
                    'row-error'
                },
                record.name
              )
            : record.isEdit
            ? renderNameEditor(record, index)
            : renderNameWithEdit(record, index)
        }
      } as TableColumn

      outputColumns.splice(
        1,
        1,
        {
          title: t('project.synchronization_definition.original_field'),
          key: 'original_field',
          ...COLUMN_WIDTH_CONFIG['name'],
          customRender: ({ record }: any) => record.original_field
        },
        nameColumn
      )

      outputColumns.push({
        title: t('project.synchronization_definition.operation'),
        key: 'operation',
        ...COLUMN_WIDTH_CONFIG['operation'](1),
        width: 60,
        customRender: ({ record, index }: any) => {
          return record.copyTimes === -1
            ? h(
                Popconfirm as any,
                {
                  title: t('project.synchronization_definition.delete_confirm'),
                  onConfirm: () => {
                    outputTableData.splice(index, 1)
                  }
                },
                {
                  default: () =>
                    h(Button as any, {
                      shape: 'circle',
                      size: 'small',
                      danger: true,
                      icon: h(DeleteOutlined)
                    })
                }
              )
            : h(
                Tooltip as any,
                { title: t('project.synchronization_definition.copy_field') },
                {
                  default: () =>
                    h(Button as any, {
                      shape: 'circle',
                      size: 'small',
                      type: 'primary',
                      icon: h(CopyOutlined),
                      onClick: () => {
                        const result = outputTableData.filter(
                          (o: any) =>
                            o.original_field === record.original_field &&
                            o.original_field !== o.name
                        )

                        const maxCopyTimes: any = max(
                          result.map((r: any) =>
                            Number(r.name.split(r.original_field)[1])
                          )
                        )

                        outputTableData[index].copyTimes = (maxCopyTimes ?? 0) + 1
                        outputTableData.push({
                          ...record,
                          name: record.name + record.copyTimes,
                          copyTimes: -1
                        })
                      }
                    })
                }
              )
        }
      })
      return {
        inputColumns: inputColumns(),
        outputColumns: outputColumns,
        inputTableWidth: calculateTableWidth(basicColumns),
        outputTableWidth: calculateTableWidth(outputColumns)
      }
    }

    const sourceOutputCheckType = () => {
      const resultColumns = [...basicColumns]
      const type = {
        title: t('project.synchronization_definition.field_type'),
        key: 'type',
        ...COLUMN_WIDTH_CONFIG['type'],
        ellipsis: true,
        customRender: ({ record }: any) =>
          record.outputDataType ? record.outputDataType : record.type
      }
      resultColumns.splice(2, 1, type)
      return resultColumns
    }

    return {
      inputColumns: inputColumns(),
      outputColumns: nodeType !== 'source' ? basicColumns : sourceOutputCheckType(),
      inputTableWidth: calculateTableWidth(basicColumns),
      outputTableWidth: calculateTableWidth(basicColumns)
    }
  }
  return { createColumns }
}

function changeIndex(list: any[], targetIndex: number, sourceIndex: number) {
  const record = list[sourceIndex]
  list[sourceIndex] = list[targetIndex]
  list[targetIndex] = record
}
