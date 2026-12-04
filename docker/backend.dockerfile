#
# Licensed to the Apache Software Foundation (ASF) under one or more
# contributor license agreements.  See the NOTICE file distributed with
# this work for additional information regarding copyright ownership.
# The ASF licenses this file to You under the Apache License, Version 2.0
# (the "License"); you may not use this file except in compliance with
# the License.  You may obtain a copy of the License at
#
#    http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#

FROM eclipse-temurin:17-jre-alpine

ENV DOCKER=true
ENV TZ=Asia/Shanghai
ENV SEATUNNEL_WEB_HOME=/opt/app/seatunnel-web
ENV SEATUNNEL_HOME=/opt/app/seatunnel-web
ENV ST_WEB_BASEDIR_PATH=/opt/app/seatunnel-web
ENV JAVA_OPTS="-Xms512m -Xmx512m"

WORKDIR $SEATUNNEL_WEB_HOME

ADD seatunnel-web-dist/target/apache-seatunnel-web-*/apache-seatunnel-web-*/ $SEATUNNEL_WEB_HOME/

EXPOSE 8801

CMD [ "/bin/sh", "/opt/app/seatunnel-web/bin/seatunnel-backend-daemon.sh", "run" ]