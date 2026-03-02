from metaflow import FlowSpec, step

class SampleFlow(FlowSpec):
    @step
    def start(self):
        print("Starting...")
        self.next(self.intermediate_step)

    @step
    def intermediate_step(self):
        print("Intermediate step...")
        self.next(self.linear_step)

    @step
    def linear_step(self):
        print("Linear step")
        self.next(self.split_step)

    @step
    def split_step(self):
        print("Splitting...")
        self.next(self.branch_a, self.branch_b)

    @step
    def branch_a(self):
        print("Branch A")
        self.next(self.join_step)

    @step
    def branch_b(self):
        print("Branch B")
        self.next(self.join_step)

    @step
    def join_step(self, inputs):
        print("Joining...")
        self.next(self.foreach_step)

    @step
    def foreach_step(self):
        self.items = [1, 2, 3]
        self.next(self.analyze_item, foreach='items')

    @step
    def analyze_item(self):
        print("Analyzing item", self.input)
        self.next(self.end_join)

    @step
    def end_join(self, inputs):
        self.next(self.end)

    @step
    def end(self):
        print("End.")

if __name__ == '__main__':
    SampleFlow()
