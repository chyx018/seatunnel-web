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

import {
  defineComponent,
  onMounted,
  onUnmounted,
  PropType,
  toRefs,
  watch,
  ref,
  reactive
} from 'vue'
import { useSyncTask } from './use-sync-task'
import {
  Button,
  Card,
  Col,
  DatePicker,
  Input,
  Row,
  Select,
  Space,
  Table
} from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { stateType } from '@/common/common'
import LogModal from '@/components/log-modal'
import LogViewerModal from './log-viewer-modal'
import { SearchOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { useAsyncState } from '@vueuse/core'
import { queryLog } from '@/service/log'
import { LogRes } from '@/service/log/types'
import ColumnSelector from '@/components/column-selector'
import { getRangeShortCuts } from '@/utils/timePickeroption'
import { useRoute, useRouter } from 'vue-router'
import _ from 'lodash'
import dayjs from 'dayjs'

const RangePicker = DatePicker.RangePicker

const props = {
  syncTaskType: {
    type: String as PropType<string>,
    default: 'BATCH'
  }
}

const SyncTask = defineComponent({
  name: 'SyncTask',
  props,
  setup(props) {
    let logTimer: number
    const { t } = useI18n()
    const {
      variables,
      getTableData,
      batchBtnListClick,
      creatInstanceButtons,
      createColumns,
      onReset
    } = useSyncTask(props.syncTaskType)
    const route = useRoute()
    const router = useRouter()

    const tableColumn = ref([]) as any
    const requestData = () => {
      getTableData({
        pageNo: variables.page,
        pageSize: variables.pageSize,
        taskName: variables.taskName,
        executorName: variables.executeUser,
        host: variables.host,
        stateType: variables.stateType,
        startDate: variables.datePickerRange
          ? variables.datePickerRange[0]
          : '',
        endDate: variables.datePickerRange ? variables.datePickerRange[1] : '',
        syncTaskType: variables.syncTaskType
      })
    }
    const rangeShortCuts = reactive({
      rangeOption: {}
    })
    rangeShortCuts.rangeOption = getRangeShortCuts(t)

    const onUpdatePageSize = () => {
      variables.page = 1
      requestData()
    }

    const onPageChange = (page: number, pageSize: number) => {
      variables.page = page
      variables.pageSize = pageSize
      requestData()
    }

    const onPageSizeChange = (pageSize: number) => {
      variables.pageSize = pageSize
      onUpdatePageSize()
    }

    const getLogs = (row: any) => {
      const { state } = useAsyncState(
        queryLog({
          taskInstanceId: Number(row.id),
          limit: variables.limit,
          skipLineNum: variables.skipLineNum
        }).then((res: LogRes) => {
          if (res.log) {
            variables.logRef += res.log
          }
          if (res.hasNext) {
            variables.limit += 1000
            variables.skipLineNum += 1000
            clearTimeout(logTimer)
            logTimer = setTimeout(() => {
              getLogs(row)
            }, 2000)
          } else {
            variables.logLoadingRef = false
          }
        }),
        null
      )

      return state
    }

    const refreshLogs = (row: any) => {
      variables.logRef = ''
      variables.limit = 1000
      variables.skipLineNum = 0
      getLogs(row)
    }

    const handleSearch = () => {
      variables.page = 1

      const query = {} as any
      if (variables.taskName) {
        query.taskName = variables.taskName
      }

      if (variables.executeUser) {
        query.executeUser = variables.executeUser
      }

      if (variables.host) {
        query.host = variables.host
      }

      if (variables.stateType) {
        query.stateType = variables.stateType
      }

      if (variables.datePickerRange) {
        query.startDate = variables.datePickerRange[0]
        query.endDate = variables.datePickerRange[1]
      }

      router.replace({
        query: !_.isEmpty(query)
          ? {
            ...route.query,
            ...query,
            syncTaskType: props.syncTaskType,
            }
          : {
              ...route.query,
              syncTaskType: props.syncTaskType,
            }
      })
      requestData()
    }

    const handleKeyup = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        handleSearch()
      }
    }

    const initSearch = () => {
      const { startDate, endDate } = route.query
      if (startDate && endDate) {
        variables.datePickerRange = [startDate as string, endDate as string]
      }
      variables.taskName = (route.query.taskName as string) || ''
      variables.executeUser = (route.query.executeUser as string) || ''
      variables.host = (route.query.host as string) || ''
      variables.stateType = (route.query.stateType as string) || null
    }

    onMounted(() => {
      initSearch()
      createColumns(variables)
      creatInstanceButtons(variables)
      requestData()
    })

    onUnmounted(() => {
      clearTimeout(logTimer)
    })

    watch(useI18n().locale, () => {
      createColumns(variables)
      creatInstanceButtons(variables)
      rangeShortCuts.rangeOption = getRangeShortCuts(t)
    })

    watch(
      () => variables.showModalRef,
      () => {
        if (variables.showModalRef) {
          getLogs(variables.row)
        } else {
          variables.row = {}
          variables.logRef = ''
          variables.logLoadingRef = true
          variables.skipLineNum = 0
          variables.limit = 1000
          clearTimeout(logTimer)
        }
      }
    )

    const handleChangeColumn = (options: any) => {
      tableColumn.value = options
    }

    return {
      t,
      ...toRefs(variables),
      requestData,
      onUpdatePageSize,
      onPageChange,
      onPageSizeChange,
      refreshLogs,
      handleSearch,
      onReset,
      handleKeyup,
      handleChangeColumn,
      batchBtnListClick,
      tableColumn,
      rangeShortCuts
    }
  },
  render() {
    const { t } = this
    const ranges = Object.entries(this.rangeShortCuts.rangeOption as any).reduce(
      (acc: any, [label, value]: [string, any]) => {
        acc[label] = [dayjs(value[0]), dayjs(value[1])]
        return acc
      },
      {} as any
    )
    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card>
          <Row gutter={[5, 10]}>
            <Col span={5}>
              <Input
                v-model={[this.taskName, 'value']}
                placeholder={this.t(
                  'project.synchronization_instance.task_name'
                )}
                onPressEnter={this.handleKeyup}
              />
            </Col>
            <Col span={4}>
              <Input
                v-model={[this.executeUser, 'value']}
                placeholder={this.t(
                  'project.synchronization_instance.execute_user'
                )}
                onPressEnter={this.handleKeyup}
              />
            </Col>
            <Col span={5}>
              <Select
                style={{ width: '100%' }}
                v-model={[this.stateType, 'value']}
                options={stateType(this.t).slice(1)}
                placeholder={this.t('project.synchronization_instance.state')}
                allowClear
              />
            </Col>
            <Col span={7}>
              <RangePicker
                value={this.datePickerRange as any}
                valueFormat='YYYY-MM-DD HH:mm:ss'
                showTime
                placeholder={[
                  this.t('project.synchronization_instance.start_time'),
                  this.t('project.synchronization_instance.end_time')
                ]}
                ranges={ranges}
                onChange={(_dates: any, dateStrings: [string, string]) => {
                  this.datePickerRange = dateStrings
                }}
              />
            </Col>
            <Col span={3}>
              <Space style={{ justifyContent: 'flex-end', width: '100%' }}>
                <Button icon={<ReloadOutlined />} onClick={this.onReset} />
                <Button
                  type='primary'
                  icon={<SearchOutlined />}
                  onClick={this.handleSearch}
                />
              </Space>
            </Col>
          </Row>
        </Card>
        <Card title={t('project.synchronizing_task_instance')}>
          {{
            extra: () => (
              <Space>
                <ColumnSelector
                  tableKey='taskInstance'
                  tableColumns={this.columns}
                  onChangeOptions={this.handleChangeColumn}
                ></ColumnSelector>
                {/* <Dropdown
                  trigger={['click']}
                  overlay={
                    <Menu
                      items={this.buttonList.map((item: any) => ({
                        key: item.key,
                        label: item.label
                      }))}
                      onClick={({ key }: any) => this.batchBtnListClick(key)}
                    />
                  }
                >
                  <Button>
                    {t('project.workflow.operation')}
                    <DownOutlined style={{ marginLeft: '5px' }} />
                  </Button>
                </Dropdown> */}
              </Space>
            ),
            default: () => (
              <Table
                rowKey='id'
                loading={this.loadingRef}
                columns={this.tableColumn}
                dataSource={this.tableData}
                scroll={{ x: this.tableWidth }}
                rowSelection={{
                  selectedRowKeys: this.checkedRowKeys,
                  onChange: (keys: Array<string | number>) =>
                    (this.checkedRowKeys = keys)
                }}
                pagination={{
                  current: this.page,
                  pageSize: this.pageSize,
                  total: this.total,
                  showSizeChanger: true,
                  showQuickJumper: true,
                  pageSizeOptions: ['10', '30', '50'],
                  onChange: (page: number, size: number) =>
                    size !== this.pageSize
                      ? this.onPageSizeChange(size)
                      : this.onPageChange(page, size)
                }}
              />
            )
          }}
        </Card>
        <LogModal
          showModalRef={this.showModalRef}
          logRef={this.logRef}
          row={this.row}
          logLoadingRef={this.logLoadingRef}
          onConfirmModal={() => (this.showModalRef = false)}
          onRefreshLogs={this.refreshLogs}
        />
        <LogViewerModal
          show={this.showLogViewerModal}
          jobId={this.currentJobId}
          jobName={this.currentJobName}
          onUpdateShow={(v: boolean) => this.showLogViewerModal = v}
        />
      </Space>
    )
  }
})

export { SyncTask }
