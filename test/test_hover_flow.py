"""
Sample Metaflow flow to test decorator hover documentation.
Open this file in VS Code with the extension loaded and hover over the decorators.
"""
from metaflow import FlowSpec, step, retry, catch, timeout, resources, card, batch, kubernetes, conda, pypi, environment, secrets, schedule, project, trigger, trigger_on_finish, conda_base, pypi_base, parallel, pytorch_parallel

@schedule(weekly=True)
@project(name='test_project')
@trigger(event='my_event')
@trigger_on_finish(flow='UpstreamFlow')
@conda_base(libraries={'pandas': '1.3.0'})
class TestHoverFlow(FlowSpec):

    @environment(vars={'MY_VAR': 'hello'})
    @retry(times=5, minutes_between_retries=1)
    @catch(var='error_info', print_exception=True)
    @timeout(hours=1, minutes=30)
    @resources(cpu=4, memory=8192, gpu=1)
    @card(type='default')
    @secrets(sources=['my-secret'])
    @kubernetes(cpu=2, memory=4096, image='my-image:latest')
    @batch(cpu=4, gpu=1, memory=16384, queue='my-queue')
    @conda(packages={'numpy': '1.21.0'})
    @pypi(packages={'requests': '2.26.0'})
    @step
    def start(self):
        """
        Hover over each decorator above to see its documentation tooltip!
        """
        self.next(self.parallel_step, num_parallel=2)

    @parallel
    @step
    def parallel_step(self):
        """
        This step runs in parallel. Hover over @parallel to see its docs.
        """
        self.next(self.join_step)

    @step
    def join_step(self, inputs):
        self.next(self.end)

    @step
    def end(self):
        pass


if __name__ == '__main__':
    TestHoverFlow()
