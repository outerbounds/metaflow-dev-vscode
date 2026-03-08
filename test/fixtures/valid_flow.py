from metaflow import FlowSpec, step

class ValidFlow(FlowSpec):
    @step
    def start(self):
        self.next(self.process)

    @step
    def process(self):
        self.next(self.end)

    @step
    def end(self):
        pass
