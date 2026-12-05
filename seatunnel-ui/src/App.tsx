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

import { defineComponent, computed } from 'vue'
import {
  ConfigProvider as AntdConfigProvider,
  StyleProvider as AntdStyleProvider,
  theme as antdTheme
} from 'ant-design-vue'
import antdEnUS from 'ant-design-vue/es/locale/en_US'
import antdZhCN from 'ant-design-vue/es/locale/zh_CN'
import { useThemeStore } from '@/store/theme'
import { useSettingStore } from '@/store/setting'
import { useI18n } from 'vue-i18n'
import themeList from '@/themes'

const App = defineComponent({
  setup() {
    const themeStore = useThemeStore()
    const settingStore = useSettingStore()

    if (settingStore.getLocales) {
      const { locale } = useI18n()
      locale.value = settingStore.getLocales
    }

    const antdThemeConfig = computed(() => {
      const isDark = themeStore.getDarkTheme
      const { primaryColor, bodyColor } = themeList[isDark ? 'dark' : 'light']
        .common
      return {
        algorithm: isDark
          ? antdTheme.darkAlgorithm
          : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: primaryColor,
          colorBgLayout: bodyColor,
          borderRadius: settingStore.getFilletValue
        },
        components: {
          // AntD 的页头/侧栏默认是深色，这里对齐原来的 cardColor
          Layout: {
            colorBgHeader: isDark ? '#18181c' : '#ffffff',
            colorBgTrigger: isDark ? '#18181c' : '#ffffff'
          }
        }
      }
    })

    return {
      settingStore,
      antdThemeConfig
    }
  },
  render() {
    return (
      // hashPriority='high'：AntD 默认用 :where() 把样式压到最低优先级，
      // 会被 Tailwind preflight 的 [type='button']（同特异性、样式表靠后）盖掉，
      // 主按钮变成白字透明底，只有 hover 才显形
      <AntdStyleProvider hashPriority='high'>
        <AntdConfigProvider
          locale={
            this.settingStore.getLocales === 'zh_CN' ? antdZhCN : antdEnUS
          }
          theme={this.antdThemeConfig}
        >
          <router-view />
        </AntdConfigProvider>
      </AntdStyleProvider>
    )
  }
})

export default App
