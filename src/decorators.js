/**
 * Metaflow decorator metadata for hover documentation.
 *
 * Each entry contains:
 *  - description: short summary of what the decorator does
 *  - params: array of { name, type, default, description }
 *  - docUrl: link to the official Metaflow docs page
 *  - level: "step" or "flow"
 */
const DECORATOR_INFO = {
  step: {
    description: 'Marks a method in a FlowSpec as a Metaflow Step. Must be placed closest to the method (before other decorators).',
    params: [
      { name: 'f', type: 'Callable', default: '—', description: 'Function to make into a Metaflow Step.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/step',
    level: 'step'
  },

  retry: {
    description: 'Specifies the number of times the task corresponding to a step needs to be retried. Useful for handling transient errors such as networking issues.',
    params: [
      { name: 'times', type: 'int', default: '3', description: 'Number of times to retry this task.' },
      { name: 'minutes_between_retries', type: 'int', default: '2', description: 'Number of minutes between retries.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/retry',
    level: 'step'
  },

  catch: {
    description: 'Specifies that the step will succeed under all circumstances. Creates an optional artifact containing the caught exception.',
    params: [
      { name: 'var', type: 'str', default: 'None', description: 'Name of the artifact in which to store the caught exception.' },
      { name: 'print_exception', type: 'bool', default: 'True', description: 'Determines whether the exception is printed to stdout when caught.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/catch',
    level: 'step'
  },

  timeout: {
    description: 'Specifies a timeout for your step. Useful if the step may hang indefinitely. All values are added together.',
    params: [
      { name: 'seconds', type: 'int', default: '0', description: 'Number of seconds to wait prior to timing out.' },
      { name: 'minutes', type: 'int', default: '0', description: 'Number of minutes to wait prior to timing out.' },
      { name: 'hours', type: 'int', default: '0', description: 'Number of hours to wait prior to timing out.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/timeout',
    level: 'step'
  },

  resources: {
    description: 'Specifies the resources needed when executing this step. Use with @batch or @kubernetes to specify requirements independently of the compute layer.',
    params: [
      { name: 'cpu', type: 'int', default: '1', description: 'Number of CPUs required for this step.' },
      { name: 'gpu', type: 'int', default: 'None', description: 'Number of GPUs required for this step.' },
      { name: 'memory', type: 'int', default: '4096', description: 'Memory size (in MB) required for this step.' },
      { name: 'disk', type: 'int', default: 'None', description: 'Disk size (in MB) required for this step. Only applies on Kubernetes.' },
      { name: 'shared_memory', type: 'int', default: 'None', description: 'Size (in MiB) of the /dev/shm volume for this step.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/resources',
    level: 'step'
  },

  environment: {
    description: 'Specifies environment variables to be set prior to the execution of a step.',
    params: [
      { name: 'vars', type: 'Dict[str, str]', default: '{}', description: 'Dictionary of environment variables to set.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/environment',
    level: 'step'
  },

  card: {
    description: 'Creates a human-readable report (a Metaflow Card) after this step completes. Multiple @card decorators can be added to a step.',
    params: [
      { name: 'type', type: 'str', default: "'default'", description: 'Card type.' },
      { name: 'id', type: 'str', default: 'None', description: 'If multiple cards are present, use this id to identify this card.' },
      { name: 'options', type: 'Dict[str, Any]', default: '{}', description: 'Options passed to the card. Contents depend on the card type.' },
      { name: 'timeout', type: 'int', default: '45', description: 'Interrupt reporting if it takes more than this many seconds.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/card',
    level: 'step'
  },

  secrets: {
    description: 'Specifies secrets to be retrieved and injected as environment variables prior to the execution of a step.',
    params: [
      { name: 'sources', type: 'List[Union[str, Dict]]', default: '[]', description: 'List of secret specs, defining how the secrets are to be retrieved.' },
      { name: 'role', type: 'str', default: 'None', description: 'Role to use for fetching secrets.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/secrets',
    level: 'step'
  },

  kubernetes: {
    description: 'Specifies that this step should execute on Kubernetes.',
    params: [
      { name: 'cpu', type: 'int', default: '1', description: 'Number of CPUs required for this step.' },
      { name: 'memory', type: 'int', default: '4096', description: 'Memory size (in MB) required for this step.' },
      { name: 'disk', type: 'int', default: '10240', description: 'Disk size (in MB) required for this step.' },
      { name: 'image', type: 'str', default: 'None', description: 'Docker image to use when launching on Kubernetes.' },
      { name: 'namespace', type: 'str', default: 'METAFLOW_KUBERNETES_NAMESPACE', description: 'Kubernetes namespace to use when launching pod.' },
      { name: 'gpu', type: 'int', default: 'None', description: 'Number of GPUs required for this step.' },
      { name: 'gpu_vendor', type: 'str', default: 'KUBERNETES_GPU_VENDOR', description: 'The vendor of the GPUs to be used.' },
      { name: 'service_account', type: 'str', default: 'METAFLOW_KUBERNETES_SERVICE_ACCOUNT', description: 'Kubernetes service account to use.' },
      { name: 'node_selector', type: 'Union[Dict, str]', default: 'None', description: 'Kubernetes node selector(s) to apply to the pod.' },
      { name: 'tolerations', type: 'List[Dict]', default: '[]', description: 'Kubernetes tolerations to use when launching pod.' },
      { name: 'shared_memory', type: 'int', default: 'None', description: 'Shared memory size (in MiB) required for this step.' },
      { name: 'port', type: 'int', default: 'None', description: 'Port number to specify in the Kubernetes job object.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/kubernetes',
    level: 'step'
  },

  batch: {
    description: 'Specifies that this step should execute on AWS Batch.',
    params: [
      { name: 'cpu', type: 'int', default: '1', description: 'Number of CPUs required for this step.' },
      { name: 'gpu', type: 'int', default: '0', description: 'Number of GPUs required for this step.' },
      { name: 'memory', type: 'int', default: '4096', description: 'Memory size (in MB) required for this step.' },
      { name: 'image', type: 'str', default: 'None', description: 'Docker image to use when launching on AWS Batch.' },
      { name: 'queue', type: 'str', default: 'METAFLOW_BATCH_JOB_QUEUE', description: 'AWS Batch Job Queue to submit the job to.' },
      { name: 'iam_role', type: 'str', default: 'METAFLOW_ECS_S3_ACCESS_IAM_ROLE', description: 'AWS IAM role that the container uses to access cloud resources.' },
      { name: 'execution_role', type: 'str', default: 'METAFLOW_ECS_FARGATE_EXECUTION_ROLE', description: 'AWS IAM role for triggering Fargate tasks.' },
      { name: 'shared_memory', type: 'int', default: 'None', description: 'Size (in MiB) of the /dev/shm volume for this step.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/batch',
    level: 'step'
  },

  conda: {
    description: 'Specifies the Conda environment for the step. Augments attributes set in @conda_base.',
    params: [
      { name: 'packages', type: 'Dict[str, str]', default: '{}', description: 'Packages to use for this step. Key is package name, value is the version.' },
      { name: 'libraries', type: 'Dict[str, str]', default: '{}', description: 'Supported for backward compatibility. packages takes precedence.' },
      { name: 'python', type: 'str', default: 'None', description: "Version of Python to use, e.g. '3.7.4'. None uses the current interpreter version." },
      { name: 'disabled', type: 'bool', default: 'False', description: 'If set to True, disables @conda.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/conda',
    level: 'step'
  },

  pypi: {
    description: 'Specifies the PyPI packages for the step. Augments attributes set in @pypi_base.',
    params: [
      { name: 'packages', type: 'Dict[str, str]', default: '{}', description: 'Packages to use for this step. Key is package name, value is the version.' },
      { name: 'python', type: 'str', default: 'None', description: "Version of Python to use, e.g. '3.7.4'. None uses the current interpreter version." }
    ],
    docUrl: 'https://docs.metaflow.org/api/step-decorators/pypi',
    level: 'step'
  },

  parallel: {
    description: 'Enables parallel execution of a step across multiple nodes. Use with `num_parallel` in `self.next()` to specify the number of parallel tasks.',
    params: [],
    docUrl: 'https://docs.metaflow.org/scaling/remote-tasks/introduction',
    level: 'step'
  },

  pytorch_parallel: {
    description: 'Enables distributed PyTorch training across multiple nodes. Sets up the PyTorch distributed environment automatically. Extends @parallel.',
    params: [
      { name: 'master_port', type: 'int', default: 'None', description: 'Port to use for the PyTorch distributed master process.' }
    ],
    docUrl: 'https://docs.metaflow.org/scaling/remote-tasks/introduction',
    level: 'step'
  },

  // --- Flow-level decorators ---

  conda_base: {
    description: 'Specifies the Conda environment for all steps of the flow.',
    params: [
      { name: 'packages', type: 'Dict[str, str]', default: '{}', description: 'Packages to use for this flow. Key is package name, value is the version.' },
      { name: 'libraries', type: 'Dict[str, str]', default: '{}', description: 'Supported for backward compatibility. packages takes precedence.' },
      { name: 'python', type: 'str', default: 'None', description: "Version of Python to use, e.g. '3.7.4'. None uses the current interpreter version." },
      { name: 'disabled', type: 'bool', default: 'False', description: 'If set to True, disables Conda.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/flow-decorators/conda_base',
    level: 'flow'
  },

  pypi_base: {
    description: 'Specifies the PyPI packages for all steps of the flow. Analogous to @conda_base but for PyPI.',
    params: [
      { name: 'packages', type: 'Dict[str, str]', default: '{}', description: 'Packages to use for this flow. Key is package name, value is the version.' },
      { name: 'python', type: 'str', default: 'None', description: "Version of Python to use, e.g. '3.7.4'. None uses the current interpreter version." }
    ],
    docUrl: 'https://docs.metaflow.org/api/flow-decorators',
    level: 'flow'
  },

  project: {
    description: 'Specifies what flows belong to the same project. Creates a project-specific namespace for all flows with the same name.',
    params: [
      { name: 'name', type: 'str', default: '—', description: 'Project name. Must be unique among all projects using the same production scheduler. Only lowercase alphanumeric and underscores.' },
      { name: 'branch', type: 'str', default: 'None', description: 'The branch to use. Defaults to user.<username> unless production is True.' },
      { name: 'production', type: 'bool', default: 'False', description: 'Whether or not the branch is the production branch.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/flow-decorators/project',
    level: 'flow'
  },

  schedule: {
    description: 'Specifies the times when the flow should be run on a production scheduler.',
    params: [
      { name: 'hourly', type: 'bool', default: 'False', description: 'Run the workflow hourly.' },
      { name: 'daily', type: 'bool', default: 'True', description: 'Run the workflow daily.' },
      { name: 'weekly', type: 'bool', default: 'False', description: 'Run the workflow weekly.' },
      { name: 'cron', type: 'str', default: 'None', description: 'Run the workflow at a custom Cron schedule.' },
      { name: 'timezone', type: 'str', default: 'None', description: 'Timezone on which the schedule runs (IANA format).' }
    ],
    docUrl: 'https://docs.metaflow.org/api/flow-decorators/schedule',
    level: 'flow'
  },

  trigger: {
    description: 'Specifies the event(s) that this flow depends on.',
    params: [
      { name: 'event', type: 'Union[str, Dict]', default: 'None', description: 'Event dependency for this flow.' },
      { name: 'events', type: 'List[Union[str, Dict]]', default: '[]', description: 'Events dependency for this flow.' },
      { name: 'options', type: 'Dict[str, Any]', default: '{}', description: 'Backend-specific configuration for tuning eventing behavior.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/flow-decorators/trigger',
    level: 'flow'
  },

  trigger_on_finish: {
    description: 'Specifies the flow(s) that this flow depends on. Triggers when upstream runs finish.',
    params: [
      { name: 'flow', type: 'Union[str, Dict]', default: 'None', description: 'Upstream flow dependency for this flow.' },
      { name: 'flows', type: 'List[Union[str, Dict]]', default: '[]', description: 'Upstream flow dependencies for this flow.' },
      { name: 'options', type: 'Dict[str, Any]', default: '{}', description: 'Backend-specific configuration for tuning eventing behavior.' }
    ],
    docUrl: 'https://docs.metaflow.org/api/flow-decorators/trigger_on_finish',
    level: 'flow'
  }
};

module.exports = { DECORATOR_INFO };
