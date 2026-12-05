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
import { useI18n } from 'vue-i18n'
import { Card, List, ListItem, Select, Space, Switch } from 'ant-design-vue'
import { useSettingStore } from '@/store/setting'
import Theme from './theme'

const rowStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center'
}

const Setting = defineComponent({
  name: 'Setting',
  render() {
    const { t, locale } = useI18n()

    return (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Card title={t('setting.table_setting')}>
          <List>
            <ListItem>
              <div style={rowStyle}>
                <span>{t('setting.sequence_column')}</span>
                <Switch
                  checked={useSettingStore().getSequenceColumn}
                  onChange={(v: boolean) => {
                    useSettingStore().setSequenceColumn(v)
                  }}
                />
              </div>
            </ListItem>
            <ListItem>
              <div style={rowStyle}>
                <span>{t('setting.data_unique_value')}</span>
                <Switch
                  checked={useSettingStore().getDataUniqueValue}
                  onChange={(v: boolean) => {
                    useSettingStore().setDataUniqueValue(v)
                  }}
                />
              </div>
            </ListItem>
          </List>
        </Card>
        <Card title={t('setting.language_setting')}>
          <List>
            <ListItem>
              <div style={rowStyle}>
                <span>{t('setting.language')}</span>
                <div class='w-56'>
                  <Select
                    style={{ width: '100%' }}
                    value={useSettingStore().getLocales}
                    options={[
                      { value: 'en_US', label: t('setting.english') },
                      { value: 'zh_CN', label: t('setting.chinese') }
                    ]}
                    onUpdate:value={(l: any) => {
                      locale.value = l
                      useSettingStore().setLocales(l)
                    }}
                  />
                </div>
              </div>
            </ListItem>
          </List>
        </Card>
        <Card title={t('setting.request_setting')}>
          <List>
            <ListItem>
              <div style={rowStyle}>
                <span>{t('setting.request_time')}</span>
                <div class='w-56'>
                  <Select
                    style={{ width: '100%' }}
                    value={useSettingStore().getRequestTimeValue}
                    onUpdate:value={(v: number) => {
                      useSettingStore().setRequestTimeValue(v)
                    }}
                    options={[
                      { value: 3000, label: '3000ms' },
                      { value: 6000, label: '6000ms' },
                      { value: 10000, label: '10000ms' },
                      { value: 20000, label: '20000ms' },
                      { value: 30000, label: '30000ms' }
                    ]}
                  />
                </div>
              </div>
            </ListItem>
          </List>
        </Card>
        <Card title={t('setting.theme_setting')}>
          <List>
            <ListItem>
              <div style={rowStyle}>
                <span>{t('setting.model')}</span>
                <div class='w-56'>
                  <Theme/>
                  {/* <Select
                    value={'light'}
                    options={[
                      { value: 'light', label: t('setting.light') }
                    ]}
                  /> */}
                </div>
              </div>
            </ListItem>
            {/* <ListItem>
              <div style={rowStyle}>
                <span>{t('setting.hue')}</span>
                <div class='w-56'>
                  <Select
                    value={'purple'}
                    options={[
                      { value: 'purple', label: t('setting.purple') }
                    ]}
                  />
                </div>
              </div>
            </ListItem> */}
            <ListItem>
              <div style={rowStyle}>
                <span>{t('setting.fillet')}</span>
                <div class='w-56'>
                  <Select
                    style={{ width: '100%' }}
                    value={useSettingStore().getFilletValue}
                    onUpdate:value={(v: number) => {
                      useSettingStore().setFilletValue(v)
                    }}
                    options={[
                      { value: 5, label: '5px' },
                      { value: 10, label: '10px' },
                      { value: 15, label: '15px' },
                      { value: 20, label: '20px' },
                      { value: 25, label: '25px' },
                      { value: 30, label: '30px' }
                    ]}
                  />
                </div>
              </div>
            </ListItem>
          </List>
        </Card>
      </Space>
    )
  }
})

export default Setting
