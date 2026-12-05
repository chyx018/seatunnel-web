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

import { defineComponent, toRefs, onMounted } from 'vue'
import { Button, Card, Pagination, Space, Table } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useTable } from './use-table'
import FormModal from './components/form-modal'
import DeleteModal from './components/delete-modal'

const UserManageList = defineComponent({
  setup() {
    const { t } = useI18n()
    const { state, createColumns, getTableData, handleConfirmDeleteModal } =
      useTable()

    const handleFormModal = () => {
      state.showFormModal = true
      state.status = 0
      state.row = {}
    }

    const handleCancelFormModal = () => {
      state.showFormModal = false
    }

    const handleConfirmFormModal = () => {
      state.showFormModal = false
      requestData()
    }

    const handleCancelDeleteModal = () => {
      state.showDeleteModal = false
    }

    const handlePageSize = () => {
      state.pageNo = 1
      requestData()
    }

    const handlePageChange = (page: number, pageSize: number) => {
      if (pageSize !== state.pageSize) {
        state.pageSize = pageSize
        handlePageSize()
      } else {
        state.pageNo = page
        requestData()
      }
    }

    const requestData = () => {
      getTableData({
        pageSize: state.pageSize,
        pageNo: state.pageNo
      })
    }

    onMounted(() => {
      createColumns(state)
      requestData()
    })

    return {
      t,
      ...toRefs(state),
      requestData,
      handleFormModal,
      handleCancelFormModal,
      handleConfirmFormModal,
      handleCancelDeleteModal,
      handleConfirmDeleteModal,
      handlePageSize,
      handlePageChange
    }
  },
  render() {
    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card title={this.t('user_manage.user_manage')}>
          {{
            extra: () => (
              <Button type='primary' onClick={this.handleFormModal}>
                {this.t('user_manage.create')}
              </Button>
            )
          }}
        </Card>
        <Card>
          <Space direction='vertical' style={{ width: '100%' }}>
            <Table
              rowKey='id'
              loading={this.loading}
              columns={this.columns}
              dataSource={this.tableData}
              pagination={false}
            />
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <Pagination
                current={this.pageNo}
                pageSize={this.pageSize}
                total={this.totalPage ? this.totalPage * this.pageSize : 0}
                showSizeChanger
                showQuickJumper
                pageSizeOptions={['10', '30', '50']}
                onChange={this.handlePageChange}
              />
            </div>
          </Space>
        </Card>
        <FormModal
          showModal={this.showFormModal}
          status={this.status}
          row={this.row}
          onCancelModal={this.handleCancelFormModal}
          onConfirmModal={this.handleConfirmFormModal}
        />
        <DeleteModal
          showModal={this.showDeleteModal}
          row={this.row}
          onCancelModal={this.handleCancelDeleteModal}
          onConfirmModal={this.handleConfirmDeleteModal}
        />
      </Space>
    )
  }
})

export default UserManageList
