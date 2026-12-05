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
import { Typography } from 'ant-design-vue'
import ButtonLink from '@/components/button-link'
import type { TableColumnType } from 'ant-design-vue'

interface ITableLinkParams {
  title: string
  key: string
  width?: number
  isCopy?: boolean
  sorter?: any
  minWidth?: string | number
  ellipsis?: any
  textColor?: (record: any) => string
  showEmpty?: boolean
  button: {
    permission?: string
    getHref?: (record: any) => string | null
    showText?: (record: any) => boolean
    onClick?: (record: any) => void
    disabled?: (record: any) => boolean
  }
}

export const useTableLink = (
  params: ITableLinkParams
): TableColumnType<any> => {
  const getButtonVnode = (record: any) => {
    const maxWidth = params.width ? params.width - 24 : undefined
    const textColor = params.textColor ? params.textColor(record) || '' : ''
    return h(
      ButtonLink,
      {
        href: params.button.getHref ? params.button.getHref(record) : undefined,
        onClick: () =>
          params.button.onClick && params.button.onClick(record),
        disabled: params.button.disabled && params.button.disabled(record)
      },
      {
        default: () =>
          h(
            Typography.Text,
            {
              ellipsis: { tooltip: true },
              style: {
                maxWidth: maxWidth ? `${maxWidth}px` : undefined,
                color: textColor || undefined
              }
            },
            () =>
              params.showEmpty
                ? record[params.key] || '-'
                : record[params.key]
          )
      }
    )
  }

  return {
    title: params.title,
    dataIndex: params.key,
    key: params.key,
    width: params.width,
    sorter: params.sorter,
    ellipsis: params.ellipsis,
    customRender: ({ record }) => getButtonVnode(record)
  }
}
