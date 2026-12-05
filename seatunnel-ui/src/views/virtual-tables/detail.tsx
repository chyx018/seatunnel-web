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
import {
  Breadcrumb,
  Button,
  Card,
  Modal,
  Space,
  Steps,
  Typography
} from 'ant-design-vue'
import StepOneForm from './step-one-form'
import StepTwoForm from './step-two-form'
import StepTwoTable from './step-two-table'
import StepThreeParams from './step-three-params'
import { PlusOutlined } from '@ant-design/icons-vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useDetail } from './use-detail'
import styles from './index.module.scss'

const VirtualTablesDetail = defineComponent({
  name: 'VirtualTablesDetail',
  setup() {
    const { t } = useI18n()
    const route = useRoute()
    const router = useRouter()
    const {
      state,
      stepOneFormRef,
      stepTwoFormRef,
      onAddRecord,
      onChangeStep,
      createOrUpdate
    } = useDetail(route.params.id as string)
    const onClose = () => {
      Modal.confirm({
        title: t('virtual_tables.warning'),
        content: t('virtual_tables.close_confirm_tips'),
        okText: t('virtual_tables.confirm'),
        cancelText: t('virtual_tables.cancel'),
        onOk: () => {
          router.push({
            name: 'virtual-tables-list',
            query: { tab: 'virtual-tables' }
          })
        }
      })
    }

    return () => (
      <Space direction='vertical' size='middle' style={{ width: '100%' }}>
        <Breadcrumb>
          <Breadcrumb.Item>
            <a onClick={onClose}>{t('virtual_tables.virtual_tables')}</a>
          </Breadcrumb.Item>
          <Breadcrumb.Item>
            {route.params.id
              ? t('virtual_tables.edit_virtual_tables')
              : t('virtual_tables.create_virtual_tables')}
          </Breadcrumb.Item>
        </Breadcrumb>
        <Card
          title={
            route.params.id
              ? t('virtual_tables.edit_virtual_tables')
              : t('virtual_tables.create_virtual_tables')
          }
        >
          <div class={styles['detail-content']}>
            <Steps current={state.current} class={styles['detail-step']}>
              <Steps.Step title={t('virtual_tables.configure')} />
              <Steps.Step title={t('virtual_tables.model')} />
              <Steps.Step title={t('virtual_tables.complete')} />
            </Steps>
            <div class={styles['width-100']} v-show={state.current === 1}>
              <Space style={{ justifyContent: 'center', width: '100%' }}>
                <StepOneForm params={state.stepOne} ref={stepOneFormRef} />
              </Space>
            </div>
            <div class={styles['detail-step-two']} v-show={state.current === 2}>
              <StepTwoForm ref={stepTwoFormRef} />
              <div class={styles['detail-table-header']}>
                <span class={styles['detail-table-title']}>
                  <Typography.Text>
                    {t('virtual_tables.table_structure')}
                  </Typography.Text>
                </span>
                <Button
                  type='link'
                  icon={<PlusOutlined />}
                  onClick={onAddRecord}
                >
                  {t('virtual_tables.add')}
                </Button>
              </div>
              <StepTwoTable
                list={state.stepTwo.list}
                fieldTypes={state.fieldTypes}
              />
            </div>
            <div
              class={styles['detail-step-three']}
              v-show={state.current === 3}
            >
              <div class={styles['detail-step-three-params']}>
                <StepThreeParams
                  class={styles['detail-step-three-left']}
                  params={[
                    {
                      label: t('virtual_tables.source_type'),
                      value: state.stepOne.pluginName || ''
                    },
                    {
                      label: t('virtual_tables.source_name'),
                      value: state.stepOne.datasourceName || ''
                    },
                    {
                      label: t('virtual_tables.virtual_tables_name'),
                      value: state.stepOne.tableName || ''
                    }
                  ]}
                />
                <StepThreeParams
                  class={styles['detail-step-three-right']}
                  params={state.stepTwo.config}
                  cols={3}
                />
              </div>
              <StepTwoTable
                class={styles['width-100']}
                list={state.stepTwo.list}
                plain
                fieldTypes={state.fieldTypes}
              />
            </div>
          </div>
          <Space style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button
              v-show={state.current !== 1}
              type='primary'
              onClick={() => void onChangeStep(-1)}
            >
              {t('virtual_tables.previous_step')}
            </Button>
            <Button onClick={onClose}>{t('virtual_tables.cancel')}</Button>

            {state.current !== 3 && (
              <Button
                type='primary'
                onClick={() => void onChangeStep(1)}
                loading={state.goNexting}
              >
                {t('virtual_tables.next_step')}
              </Button>
            )}
            <Button
              v-show={state.current === 3}
              onClick={createOrUpdate}
              loading={state.saving}
              type='primary'
            >
              {t('virtual_tables.confirm')}
            </Button>
          </Space>
        </Card>
      </Space>
    )
  }
})

export default VirtualTablesDetail
