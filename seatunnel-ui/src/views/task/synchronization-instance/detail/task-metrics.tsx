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

import { defineComponent, onMounted, onUnmounted, nextTick } from 'vue'
import { Card, Col, DatePicker, Row, Select, Space } from 'ant-design-vue'
import dayjs from 'dayjs'
import { useTaskMetrics } from './use-task-metrics'
import styles from './task-metrics.module.scss'
import { useI18n } from 'vue-i18n'

const RangePicker = DatePicker.RangePicker

const TaskMetrics = defineComponent({
  name: 'TaskMetrics',
  setup() {
    const { variables, initCharts, updateCharts, handleDateRangeChange, handleTimeOptionChange } = useTaskMetrics()
    let timer: ReturnType<typeof setInterval>
    const { t } = useI18n()

    onMounted(async () => {
      await nextTick()
      initCharts()
      updateCharts()
      timer = setInterval(() => {
        updateCharts()
      }, 10000)
    })

    onUnmounted(() => {
      if (timer) {
        clearInterval(timer)
      }
      variables.readRowCountChart?.dispose()
      variables.writeRowCountChart?.dispose()
      variables.readQpsChart?.dispose()
      variables.writeQpsChart?.dispose()
      variables.delayChart?.dispose()
    })

    return { 
      variables, 
      handleDateRangeChange,
      handleTimeOptionChange,
      t
    }
  },
  render() {
    const dateRange = this.variables.dateRange
    return (
      <Row gutter={12}>
        <Col span={24}>
          <Card
            title={this.t('project.metrics.metrics_title')}
            headStyle={{ padding: '16px 20px' }}
            bodyStyle={{ padding: '4px 20px 20px' }}
            extra={
              <Space align="center">
                <Select
                  value={this.variables.selectedTimeOption}
                  options={this.variables.timeOptions}
                  onChange={this.handleTimeOptionChange}
                  style={{ width: '150px' }}
                />
                {this.variables.showDatePicker && (
                  <RangePicker
                    showTime={{
                      defaultValue: [
                        dayjs().startOf('day'),
                        dayjs().endOf('day')
                      ]
                    }}
                    value={
                      dateRange
                        ? [dayjs(dateRange[0]), dayjs(dateRange[1])]
                        : null
                    }
                    onChange={(dates: any) =>
                      this.handleDateRangeChange(
                        dates && dates[0] && dates[1]
                          ? [dates[0].valueOf(), dates[1].valueOf()]
                          : null
                      )
                    }
                    allowClear
                    style={{ width: '320px' }}
                    placeholder={[
                      this.t('project.metrics.start_time'),
                      this.t('project.metrics.end_time')
                    ]}
                    placement="bottomRight"
                    size="small"
                  />
                )}
              </Space>
            }
          >
            <Row gutter={[12, 12]}>
              <Col span={12}>
                <Card>
                  <div
                    ref={(el) => (this.variables.readRowCountChartRef = el)}
                    class={styles.chart}
                  />
                </Card>
              </Col>
              <Col span={12}>
                <Card>
                  <div
                    ref={(el) => (this.variables.writeRowCountChartRef = el)}
                    class={styles.chart}
                  />
                </Card>
              </Col>
              <Col span={12}>
                <Card>
                  <div
                    ref={(el) => (this.variables.readQpsChartRef = el)}
                    class={styles.chart}
                  />
                </Card>
              </Col>
              <Col span={12}>
                <Card>
                  <div
                    ref={(el) => (this.variables.writeQpsChartRef = el)}
                    class={styles.chart}
                  />
                </Card>
              </Col>
              <Col span={24}>
                <Card>
                  <div
                    ref={(el) => (this.variables.delayChartRef = el)}
                    class={styles.chart}
                  />
                </Card>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>
    )
  }
})

export { TaskMetrics } 