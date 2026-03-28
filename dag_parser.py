"""
Metaflow DAG Parser
-------------------
Parses a Metaflow flow file using the AST module (zero dependencies)
and outputs the DAG topology as JSON:

  {
    "steps": ["start", "process", "end"],
    "edges": [["start", "process"], ["process", "end"]],
    "error": null
  }

Usage:
  python dag_parser.py <path_to_flow.py>
"""

import ast
import json
import sys


def parse_next_args(call_node):
    """Extract step names from a self.next(...) call node."""
    targets = []
    for arg in call_node.args:
        # self.next(self.some_step)  -> Attribute node
        if isinstance(arg, ast.Attribute):
            targets.append(arg.attr)
    return targets


def parse_flow(filepath):
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            source = f.read()
    except Exception as e:
        return {"steps": [], "edges": [], "error": str(e)}

    try:
        tree = ast.parse(source, filename=filepath)
    except SyntaxError as e:
        return {"steps": [], "edges": [], "error": f"SyntaxError: {e}"}

    steps = []
    edges = []

    for node in ast.walk(tree):
        # Find classes that inherit from FlowSpec
        if not isinstance(node, ast.ClassDef):
            continue

        is_flow = any(
            (isinstance(b, ast.Name) and b.id == "FlowSpec")
            or (isinstance(b, ast.Attribute) and b.attr == "FlowSpec")
            for b in node.bases
        )
        if not is_flow:
            continue

        # Collect all @step methods
        step_methods = set()
        for item in node.body:
            if not isinstance(item, ast.FunctionDef):
                continue
            has_step_decorator = any(
                (isinstance(d, ast.Name) and d.id == "step")
                or (isinstance(d, ast.Attribute) and d.attr == "step")
                for d in item.decorator_list
            )
            if has_step_decorator:
                step_methods.add(item.name)

        steps = list(step_methods)

        # Extract edges from self.next(...) calls inside each step method
        for item in node.body:
            if not isinstance(item, ast.FunctionDef):
                continue
            if item.name not in step_methods:
                continue

            for subnode in ast.walk(item):
                if not isinstance(subnode, ast.Call):
                    continue
                func = subnode.func
                # Match self.next(...)
                if (
                    isinstance(func, ast.Attribute)
                    and func.attr == "next"
                    and isinstance(func.value, ast.Name)
                    and func.value.id == "self"
                ):
                    for target in parse_next_args(subnode):
                        edges.append([item.name, target])

        # Only process the first FlowSpec subclass found
        break

    # Topological sort: BFS from "start" for display ordering
    ordered = []
    if "start" in steps:
        visited = set()
        queue = ["start"]
        adj = {}
        for s in steps:
            adj[s] = []
        for frm, to in edges:
            if frm in adj:
                adj[frm].append(to)

        while queue:
            node_name = queue.pop(0)
            if node_name in visited:
                continue
            visited.add(node_name)
            ordered.append(node_name)
            for neighbor in adj.get(node_name, []):
                if neighbor not in visited:
                    queue.append(neighbor)

        # Add any steps not reachable from start
        for s in steps:
            if s not in visited:
                ordered.append(s)
        steps = ordered

    return {"steps": steps, "edges": edges, "error": None}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"steps": [], "edges": [], "error": "No file path provided"}))
        sys.exit(1)

    result = parse_flow(sys.argv[1])
    print(json.dumps(result))
