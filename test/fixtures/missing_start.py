from metaflow import FlowSpec, step

class NoStartFlow(FlowSpec):
    @step
    def end(self):
        pass
