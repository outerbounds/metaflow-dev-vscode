import ast
import json
import sys
import os

class MetaflowParser(ast.NodeVisitor):
    def __init__(self):
        self.steps = {}
        self.flow_class = None

    def visit_ClassDef(self, node):
        # Check if inherits from FlowSpec
        for base in node.bases:
            if isinstance(base, ast.Name) and base.id == 'FlowSpec':
                self.flow_class = node.name
                break
            elif isinstance(base, ast.Attribute) and base.attr == 'FlowSpec':
                self.flow_class = node.name
                break
        
        if self.flow_class:
            self.generic_visit(node)

    def visit_FunctionDef(self, node):
        # Check for @step decorator
        is_step = False
        for decorator in node.decorator_list:
            if isinstance(decorator, ast.Name) and decorator.id == 'step':
                is_step = True
                break
            elif isinstance(decorator, ast.Attribute) and decorator.attr == 'step':
                is_step = True
                break
        
        if is_step:
            step_name = node.name
            next_steps = []
            step_type = 'linear'
            
            # Look for self.next(...)
            for subnode in ast.walk(node):
                if isinstance(subnode, ast.Call):
                    if isinstance(subnode.func, ast.Attribute) and \
                       isinstance(subnode.func.value, ast.Name) and \
                       subnode.func.value.id == 'self' and \
                       subnode.func.attr == 'next':
                        
                        # Extract arguments
                        args = []
                        for arg in subnode.args:
                            if isinstance(arg, ast.Attribute) and \
                               isinstance(arg.value, ast.Name) and \
                               arg.value.id == 'self':
                                args.append(arg.attr)
                        
                        # Extract foreach
                        is_foreach = False
                        for keyword in subnode.keywords:
                            if keyword.arg == 'foreach':
                                is_foreach = True
                                break
                        
                        if is_foreach:
                            step_type = 'foreach'
                        elif len(args) > 1:
                            step_type = 'split'
                        
                        next_steps.extend(args)

            # Check if it's a join step (accepts 'inputs' argument)
            for arg in node.args.args:
                if arg.arg == 'inputs':
                    step_type = 'join'
                    break

            self.steps[step_name] = {
                'name': step_name,
                'line': node.lineno,
                'type': step_type,
                'next': next_steps
            }

def get_dag_order(steps):
    if not steps:
        return []
    
    # Simple Topological Sort/BFS from 'start'
    ordered = []
    visited = set()
    queue = ['start'] if 'start' in steps else []
    
    # If no 'start', just return alphabetically but 'start' is usually there
    if not queue and steps:
        queue = [sorted(steps.keys())[0]]

    while queue:
        curr = queue.pop(0)
        if curr in visited or curr not in steps:
            continue
        
        visited.add(curr)
        ordered.append(steps[curr])
        
        for nxt in steps[curr]['next']:
            if nxt not in visited:
                queue.append(nxt)
    
    # Add any remaining steps that weren't reachable (e.g. disconnected components)
    for step_name in sorted(steps.keys()):
        if step_name not in visited:
            ordered.append(steps[step_name])
            
    return ordered

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No file path provided"}))
        return

    file_path = sys.argv[1]
    if not os.path.exists(file_path):
        print(json.dumps({"error": f"File not found: {file_path}"}))
        return

    try:
        with open(file_path, 'r') as f:
            tree = ast.parse(f.read())
        
        parser = MetaflowParser()
        parser.visit(tree)
        
        dag_ordered_steps = get_dag_order(parser.steps)
        print(json.dumps(dag_ordered_steps))
        
    except Exception as e:
        print(json.dumps({"error": str(e)}))

if __name__ == "__main__":
    main()
