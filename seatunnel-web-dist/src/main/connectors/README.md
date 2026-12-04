# Connector jars for option metadata

Put SeaTunnel connector plugin jars in this directory (or mount it into the
container) to let the Web console render enum / single-choice options as
dropdowns.

The console reads `${ST_WEB_BASEDIR_PATH}/connectors/*.jar` with an isolated
class loader and only reflects enum constants from `/option-rules` types. Jobs
are still submitted to and executed by the SeaTunnel engine; these jars are not
used to run jobs.

If `ST_WEB_BASEDIR_PATH` is not set, the package root is used when the daemon
script starts the application.
