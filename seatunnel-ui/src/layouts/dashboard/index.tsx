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

import { defineComponent, watch, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Layout, LayoutHeader, LayoutContent } from 'ant-design-vue'
import { useMessage } from 'naive-ui'
import Header from './header'
import Sidebar from './sidebar'

const Dashboard = defineComponent({
  setup() {
    // 未迁移页面仍按 naive-ui 的 message 语义调用 window.$message
    window.$message = useMessage()
    const route = useRoute()
    const showSide = ref(false)

    const menuKey = ref(route.meta.activeMenu as string)

    watch(
      () => route,
      () => {
        showSide.value = route?.meta?.showSide as boolean
        menuKey.value = route.meta.activeSide as string
      },
      {
        immediate: true,
        deep: true
      }
    )
    return {
      showSide,
      menuKey
    }
  },
  render() {
    return (
      <Layout class='dashboard-shell'>
        <LayoutHeader class='dashboard-header'>
          <Header />
        </LayoutHeader>
        <Layout>
          {this.showSide && <Sidebar sideKey={this.menuKey} />}
          <LayoutContent class='dashboard-content'>
            <div class='dashboard-content-inner'>
              <router-view
                key={this['$route'].fullPath}
                class={!this.showSide && 'px-32 py-12'}
              />
            </div>
          </LayoutContent>
        </Layout>
      </Layout>
    )
  }
})

export default Dashboard
