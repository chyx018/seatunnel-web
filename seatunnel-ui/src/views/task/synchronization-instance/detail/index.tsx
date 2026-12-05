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

import { defineComponent } from 'vue'
import { RunningInstance } from './running-instance'
import { TaskDefinition } from './task-definition'
import { TaskMetrics } from './task-metrics'
import {
  Breadcrumb,
  BreadcrumbItem,
  Card,
  Space,
  TabPane,
  Tabs
} from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { useRouter, useRoute } from 'vue-router'
import type { Router } from 'vue-router'

const SynchronizationInstanceDetail = defineComponent({
  name: 'SynchronizationInstanceDetail',
  setup() {
    const { t } = useI18n()
    const router: Router = useRouter()
    const route = useRoute()

    return {
      t,
      router,
      route
    }
  },
  render() {
    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card>
          <Breadcrumb>
            <BreadcrumbItem>
              <span
                onClick={() =>
                  this.router.push({
                    name: 'synchronization-instance',
                    params: { projectCode: this.route.params.projectCode },
                    query: {
                      project: this.route.query.project,
                      global: this.route.query.global
                    }
                  })
                }
              >
                {this.t('menu.synchronization_instance')}
              </span>
            </BreadcrumbItem>
            <BreadcrumbItem>{this.route.query.taskName}</BreadcrumbItem>
          </Breadcrumb>
        </Card>
        <Tabs type='card'>
          <TabPane
            key='task-definition'
            tab={this.t('project.synchronization_instance.sync_task_definition')}
          >
            <TaskDefinition />
          </TabPane>
          <TabPane
            key='running-instance'
            tab={this.t('project.synchronization_instance.data_pipeline_running_instance')}
          >
            <RunningInstance />
          </TabPane>
          <TabPane
            key='task-metrics'
            tab={this.t('project.synchronization_instance.task_metrics')}
          >
            <TaskMetrics />
          </TabPane>
        </Tabs>
      </Space>
    )
  }
})

export default SynchronizationInstanceDetail
