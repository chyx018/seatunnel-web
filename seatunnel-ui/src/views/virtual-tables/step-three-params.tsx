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

import { defineComponent, PropType } from 'vue'
import { Card, Col, Row, Space } from 'ant-design-vue'

const StepThreeParams = defineComponent({
  name: 'StepThreeParams',
  props: {
    params: {
      type: Array as PropType<{ label: string; value: string }[]>,
      default: []
    },
    cols: {
      type: Number,
      default: 1
    }
  },
  setup(props) {
    return () => (
      <Card>
        <Row>
          {props.params.map((item) => (
            <Col span={Math.floor(24 / props.cols)}>
              <Space>
                <span>{item.label}:</span>
                <span>{item.value}</span>
              </Space>
            </Col>
          ))}
        </Row>
      </Card>
    )
  }
})

export default StepThreeParams
