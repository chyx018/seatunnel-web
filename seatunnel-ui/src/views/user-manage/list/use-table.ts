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

import { reactive, ref, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button, Space } from 'ant-design-vue'
import { userList, userDelete, userEnable, userDisable } from '@/service/user'
import type { ResponseTable } from '@/service/types'
import type { UserDetail } from '@/service/user/types'
import { useUserStore } from '@/store/user'
import { useSettingStore } from '@/store/setting'
import type { TableColumnsType } from 'ant-design-vue'

export function useTable() {
  const { t } = useI18n()
  const userStore = useUserStore()
  const settingStore = useSettingStore()
  const state = reactive({
    columns: [] as TableColumnsType,
    tableData: [],
    pageNo: ref(1),
    pageSize: ref(10),
    totalPage: ref(1),
    row: {},
    loading: ref(false),
    showFormModal: ref(false),
    showDeleteModal: ref(false),
    status: ref(0)
  })

  const createColumns = (state: any) => {
    const columns: TableColumnsType = []

    // 与 @/common/table 的 getTableColumn 行为保持一致（该文件仍是 naive 列格式）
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
        title: t('user_manage.id'),
        dataIndex: 'id',
        key: 'id'
      })
    }

    columns.push(
      {
        title: t('user_manage.username'),
        dataIndex: 'name',
        key: 'name'
      },
      {
        title: t('user_manage.create_time'),
        dataIndex: 'createTime',
        key: 'createTime'
      },
      {
        title: t('user_manage.update_time'),
        dataIndex: 'updateTime',
        key: 'updateTime'
      },
      {
        title: t('user_manage.operation'),
        key: 'operation',
        customRender: ({ record }) => {
          const row = record as UserDetail
          const currentUser = userStore.getUserInfo as UserDetail
          const isCurrentUser = Boolean(
            currentUser?.id && row?.id && currentUser.id === row.id
          )

          return h(Space, null, {
            default: () => [
              h(
                Button,
                { type: 'link', onClick: () => handleStatus(row) },
                {
                  default: () =>
                    row.status === 1
                      ? t('user_manage.enable')
                      : t('user_manage.disable')
                }
              ),
              h(
                Button,
                { type: 'link', onClick: () => handleEdit(row) },
                { default: () => t('user_manage.edit') }
              ),
              h(
                Button,
                {
                  type: 'link',
                  disabled: isCurrentUser,
                  onClick: () => handleDelete(row)
                },
                {
                  default: () => t('user_manage.delete')
                }
              )
            ]
          })
        }
      }
    )

    state.columns = columns
  }

  const handleStatus = (row: UserDetail) => {
    const req = row.status === 1 ? userEnable : userDisable
    req(row.id as number).then(() => {
      getTableData({
        pageSize: state.pageSize,
        pageNo: state.pageNo
      })
    })
  }

  const handleEdit = (row: UserDetail) => {
    state.showFormModal = true
    state.status = 1
    state.row = row
  }

  const handleDelete = (row: UserDetail) => {
    state.showDeleteModal = true
    state.row = row
  }

  const handleConfirmDeleteModal = () => {
    if (state.tableData.length === 1 && state.pageNo > 1) {
      --state.pageNo
    }

    userDelete((state.row as UserDetail).id as number).then(() => {
      state.showDeleteModal = false
      getTableData({
        pageSize: state.pageSize,
        pageNo: state.pageNo
      })
    })
  }

  const getTableData = (params: any) => {
    if (state.loading) return
    state.loading = true
    userList({ ...params }).then(
      (res: ResponseTable<Array<UserDetail> | []>) => {
        state.tableData = res.data as any
        state.totalPage = res.data.totalPage
        state.loading = false
      }
    )
  }

  return { state, createColumns, getTableData, handleConfirmDeleteModal }
}
