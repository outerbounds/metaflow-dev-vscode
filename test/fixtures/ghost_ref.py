from metaflow import FlowSpec, step

class GhostFlow(FlowSpec):
    @step
    def start(self):
        self.next(self.does_not_exist)

    @step
    def end(self):
        pass
