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

import { h, VNode } from 'vue'
import { Button, Popconfirm, Space, Switch, Tooltip } from 'ant-design-vue'
import { DeleteOutlined } from '@ant-design/icons-vue'
import { COLUMN_WIDTH_CONFIG } from '@/common/column-width-config'
import type { TableColumnType } from 'ant-design-vue'

export const useTableOperation = (
  params: {
    title: string
    key: string
    preRender?: (record: any, buttonVnodes: VNode[], index: number) => any
    width?: number
    noPermission?: boolean
    itemNum?: number
    buttons: {
      isDelete?: boolean
      isAuth?: boolean
      isSwitch?: boolean
      isCustom?: boolean
      isHidden?: (record: any) => boolean
      negativeText?: string
      positiveText?: string
      popTips?: string
      text: string | ((record: any) => string)
      icon?: VNode | ((record: any) => VNode)
      auth?: any
      disabled?: boolean | ((record: any) => boolean)
      class?: string
      value?: string | number | boolean | undefined
      checkedValue?: string | boolean | number
      uncheckedValue?: string | boolean | number
      onPositiveClick?: (record: any, index: number) => void
      onClick?: (record: any) => void
      onUpdateValue?: (value: any, record: any) => void
      customFunc?: (record: any) => VNode
      show?: any
    }[]
  }
): TableColumnType<any> => {
  const getButtonVnodes = (record: any, index: number) => {
    return params.buttons
      .filter((button) => !(button.isHidden && button.isHidden(record)))
      .map((button) => {
        const mergedDisabled =
          typeof button.disabled === 'function'
            ? button.disabled(record) || record.isEdit === false
            : !!button.disabled || record.isEdit === false

        const buttonIcon =
          typeof button.icon === 'function' ? button.icon(record) : button.icon

        const buttonText =
          typeof button.text === 'function' ? button.text(record) : button.text

        const commonProps: any = {
          disabled: mergedDisabled,
          shape: 'circle',
          size: 'small',
          class: button.class
        }

        if (button.isDelete) {
          // Tooltip 必须包在 Popconfirm 外面：Popconfirm 的触发器要直接拿到 onClick，
          // 中间再套一层 Tooltip 会让事件传不到按钮上
          return h(
            Tooltip,
            { title: buttonText },
            {
              default: () =>
                h(
                  Popconfirm,
                  {
                    title: button.popTips,
                    okText: button.positiveText,
                    cancelText: button.negativeText,
                    onConfirm: () =>
                      button.onPositiveClick &&
                      button.onPositiveClick(record, index)
                  },
                  {
                    default: () =>
                      h(Button, {
                        ...commonProps,
                        danger: true,
                        icon: buttonIcon || h(DeleteOutlined)
                      })
                  }
                )
            }
          )
        }

        if (button.isAuth) {
          return h(button.auth, {
            ...commonProps,
            row: record
          })
        }

        if (button.isSwitch) {
          return h(
            Tooltip,
            { title: buttonText },
            {
              default: () =>
                h(Switch, {
                  disabled: mergedDisabled,
                  checked: record.status === button.checkedValue,
                  onChange: (checked: boolean) =>
                    button.onUpdateValue &&
                    button.onUpdateValue(
                      checked ? button.checkedValue : button.uncheckedValue,
                      record
                    )
                })
            }
          )
        }

        if (button.isCustom && button.customFunc) {
          return button.customFunc(record)
        }

        const show =
          typeof button.show === 'function'
            ? button.show(record)
            : button.show === undefined
            ? true
            : !!button.show

        return show
          ? h(
              Tooltip,
              { title: buttonText },
              {
                default: () =>
                  h(Button, {
                    ...commonProps,
                    type: 'primary',
                    icon: buttonIcon,
                    onClick: () => button.onClick && button.onClick(record)
                  })
              }
            )
          : null
      })
      .filter(Boolean) as VNode[]
  }

  return {
    title: params.title,
    key: params.key,
    ...COLUMN_WIDTH_CONFIG['operation'](params.itemNum as any),
    customRender: ({ record, index }) => {
      const buttonVnodes = getButtonVnodes(record, index)
      const result =
        params.preRender && params.preRender(record, buttonVnodes, index)
      return result === undefined
        ? h(Space, null, { default: () => buttonVnodes })
        : result
    }
  }
}
