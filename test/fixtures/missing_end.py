from metaflow import FlowSpec, step

class NoEndFlow(FlowSpec):
    @step
    def start(self):
        self.next(self.process)

    @step
    def process(self):
        pass
