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

import { defineComponent, onMounted, toRefs, watch, h } from 'vue'
import { Button, Card, Input, Space, Table } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { SearchOutlined } from '@ant-design/icons-vue'
import { useTable } from './use-table'
import { TaskModal } from './task-modal'
import { useRoute, useRouter } from 'vue-router'
import _ from 'lodash'

const SynchronizationDefinition = defineComponent({
  name: 'SynchronizationDefinition',
  setup() {
    const { t } = useI18n()
    const route = useRoute()
    const router = useRouter()
    const { variables, createColumns, getTableData } = useTable()
    console.log('SynchronizationDefinition')
    const requestData = () => {
      getTableData({
        pageSize: variables.pageSize,
        pageNo: variables.page,
        searchName: variables.searchName
      })
    }

    const onUpdatePageSize = () => {
      variables.page = 1
      requestData()
    }

    const onChangePage = (page: number, pageSize: number) => {
      if (pageSize !== variables.pageSize) {
        variables.pageSize = pageSize
        variables.page = 1
      } else {
        variables.page = page
      }
      requestData()
    }

    const onCancelModal = () => {
      variables.showModalRef = false
    }

    const onConfirmModal = () => {
      variables.showModalRef = false
      requestData()
    }

    const handleModalChange = () => {
      variables.showModalRef = true
    }

    const onSearch = () => {
      variables.page = 1

      const query = {} as any
      if (variables.searchName) {
        query.searchName = variables.searchName
      }

      router.replace({
        query: !_.isEmpty(query)
          ? {
              ...query,
              ...route.query,
            }
          : {
              ...route.query,
            }
      })
      requestData()
    }

    const handleKeyup = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        onSearch()
      }
    }

    const initSearch = () => {
      const { searchName } = route.query
      if (searchName) {
        variables.searchName = searchName as string
      }
    }

    onMounted(() => {
      initSearch()
      createColumns(variables)
      requestData()
    })

    watch(useI18n().locale, () => {
      createColumns(variables)
    })

    return {
      t,
      ...toRefs(variables),
      onUpdatePageSize,
      onChangePage,
      requestData,
      onCancelModal,
      onConfirmModal,
      handleModalChange,
      onSearch,
      handleKeyup,
    }
  },
  render() {
    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card>
          <Space
            direction='horizontal'
            style={{ width: '100%', justifyContent: 'space-between' }}
          >
            <Button type='primary' onClick={this.handleModalChange}>
              {this.t(
                'project.synchronization_definition.create_synchronization_task'
              )}
            </Button>
            <Space>
              <Input
                allowClear
                value={this.searchName}
                onUpdate:value={(value: string) => (this.searchName = value)}
                placeholder={this.t(
                  'project.synchronization_definition.task_name'
                )}
                onKeyup={this.handleKeyup}
              />

              <Button
                type='primary'
                icon={h(SearchOutlined)}
                onClick={this.onSearch}
              />
            </Space>
          </Space>
        </Card>
        <Card>
          <Space direction='vertical' size='middle' style={{ width: '100%' }}>
            <Table
              rowKey='id'
              loading={this.loadingRef}
              columns={this.columns}
              dataSource={this.tableData}
              pagination={{
                current: this.page,
                pageSize: this.pageSize,
                total: this.totalPage * this.pageSize,
                showSizeChanger: true,
                showQuickJumper: true,
                pageSizeOptions: ['10', '30', '50'],
                onChange: this.onChangePage
              }}
            />
          </Space>
        </Card>
        <TaskModal
          showModalRef={this.showModalRef}
          onCancelModal={this.onCancelModal}
          onConfirmModal={this.onConfirmModal}
        />
      </Space>
    )
  }
})

export default SynchronizationDefinition
