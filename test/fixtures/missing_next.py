from metaflow import FlowSpec, step

class MissingNextFlow(FlowSpec):
    @step
    def start(self):
        self.next(self.process)

    @step
    def process(self):
        x = 1 + 1  # no self.next() call

    @step
    def end(self):
        pass
