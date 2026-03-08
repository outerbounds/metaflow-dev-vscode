"""
flow_checker.py — Pure Metaflow FlowSpec static analysis.

No I/O, no VS Code dependencies. Takes source text, returns diagnostic dicts.
Compatible with Python 3.7+.

Each diagnostic dict:
    {
        "rule":     str,   # "missing_anchor" | "unreachable_step" | "missing_next" | "ghost_ref"
        "message":  str,
        "line":     int,   # 0-indexed
        "col_start": int,  # 0-indexed, inclusive
        "col_end":   int,  # 0-indexed, exclusive
        "severity": str,   # "error" | "warning"
    }
"""
import ast
from dataclasses import dataclass, field
from typing import List, Dict


@dataclass
class StepInfo:
    name: str
    def_line: int        # 0-indexed
    def_col_start: int
    def_col_end: int
    next_calls: List[Dict] = field(default_factory=list)
    # Each next_call: {"targets": [...], "line": int, "col_start": int}
    # Each target:   {"name": str, "line": int, "col_start": int, "col_end": int}
    has_next_call: bool = False
    is_join: bool = False    # True if first non-self param is named 'inputs'


def _is_step_decorator(decorator):
    """Return True if this decorator node is @step."""
    if isinstance(decorator, ast.Name) and decorator.id == 'step':
        return True
    if isinstance(decorator, ast.Attribute) and decorator.attr == 'step':
        return True
    return False


def _is_flowspec_class(node):
    """Return True if this ClassDef inherits from FlowSpec (by name)."""
    for base in node.bases:
        if isinstance(base, ast.Name) and base.id == 'FlowSpec':
            return True
        if isinstance(base, ast.Attribute) and base.attr == 'FlowSpec':
            return True
    return False


def _get_self_next_calls(func_node):
    """Return all ast.Call nodes that are self.next(...) anywhere in the function."""
    calls = []
    for node in ast.walk(func_node):
        if not isinstance(node, ast.Call):
            continue
        func = node.func
        if (isinstance(func, ast.Attribute) and
                func.attr == 'next' and
                isinstance(func.value, ast.Name) and
                func.value.id == 'self'):
            calls.append(node)
    return calls


def _extract_step_targets(call_node):
    """
    Extract positional self.X step references from a self.next(...) call.

    Keyword arguments (foreach=, num_parallel=, etc.) are ignored.
    Returns list of dicts: {name, line (0-indexed), col_start, col_end}.
    """
    targets = []
    for arg in call_node.args:
        if (isinstance(arg, ast.Attribute) and
                isinstance(arg.value, ast.Name) and
                arg.value.id == 'self'):
            # col_offset of ast.Attribute is the start of the full 'self.X' expression
            col_start = arg.col_offset
            col_end = arg.col_offset + len('self.') + len(arg.attr)
            targets.append({
                'name': arg.attr,
                'line': arg.lineno - 1,   # convert to 0-indexed
                'col_start': col_start,
                'col_end': col_end,
            })
    return targets


def _collect_steps(class_node):
    """Collect a StepInfo for every @step-decorated method in the class."""
    steps = {}  # name -> StepInfo
    for item in class_node.body:
        if not isinstance(item, ast.FunctionDef):
            continue
        if not any(_is_step_decorator(d) for d in item.decorator_list):
            continue

        # Join detection: first non-self argument named 'inputs'
        args_list = item.args.args
        is_join = len(args_list) >= 2 and args_list[1].arg == 'inputs'

        next_call_nodes = _get_self_next_calls(item)
        next_calls = []
        for c in next_call_nodes:
            next_calls.append({
                'targets': _extract_step_targets(c),
                'line': c.lineno - 1,
                'col_start': c.col_offset,
            })

        info = StepInfo(
            name=item.name,
            def_line=item.lineno - 1,
            def_col_start=item.col_offset,
            def_col_end=item.col_offset + len('def ') + len(item.name),
            next_calls=next_calls,
            has_next_call=len(next_call_nodes) > 0,
            is_join=is_join,
        )
        steps[item.name] = info
    return steps


def check_flow(source):
    # type: (str) -> list
    """
    Parse the source and return a list of diagnostic dicts.

    Raises SyntaxError if the source is not valid Python — let the caller
    (analyzer.py) catch it and return an error response.
    """
    tree = ast.parse(source)  # raises SyntaxError on invalid syntax
    diagnostics = []

    for node in ast.walk(tree):
        if not isinstance(node, ast.ClassDef):
            continue
        if not _is_flowspec_class(node):
            continue

        steps = _collect_steps(node)

        class_line = node.lineno - 1
        class_col_start = node.col_offset
        class_col_end = node.col_offset + len('class ') + len(node.name)

        # ------------------------------------------------------------------ #
        # Rule 1: Missing anchors — no 'start' or no 'end' step              #
        # ------------------------------------------------------------------ #
        if 'start' not in steps:
            diagnostics.append({
                'rule': 'missing_anchor',
                'message': "FlowSpec '{}' has no @step method named 'start'".format(node.name),
                'line': class_line,
                'col_start': class_col_start,
                'col_end': class_col_end,
                'severity': 'error',
            })

        if 'end' not in steps:
            diagnostics.append({
                'rule': 'missing_anchor',
                'message': "FlowSpec '{}' has no @step method named 'end'".format(node.name),
                'line': class_line,
                'col_start': class_col_start,
                'col_end': class_col_end,
                'severity': 'error',
            })

        # ------------------------------------------------------------------ #
        # Rule 2: Unreachable steps — BFS from 'start'                       #
        # ------------------------------------------------------------------ #
        if 'start' in steps:
            visited = set()
            queue = ['start']
            while queue:
                current = queue.pop(0)
                if current in visited:
                    continue
                visited.add(current)
                if current in steps:
                    for call in steps[current].next_calls:
                        for target in call['targets']:
                            if target['name'] not in visited:
                                queue.append(target['name'])

            for step_name, step_info in steps.items():
                if step_name not in visited:
                    diagnostics.append({
                        'rule': 'unreachable_step',
                        'message': "Step '{}' is unreachable from 'start'".format(step_name),
                        'line': step_info.def_line,
                        'col_start': step_info.def_col_start,
                        'col_end': step_info.def_col_end,
                        'severity': 'warning',
                    })

        # ------------------------------------------------------------------ #
        # Rule 3: Missing self.next() call                                    #
        # 'end' is exempt; join steps are exempt (Metaflow handles implicitly)#
        # ------------------------------------------------------------------ #
        for step_name, step_info in steps.items():
            if step_name == 'end':
                continue
            if step_info.is_join:
                continue
            if not step_info.has_next_call:
                diagnostics.append({
                    'rule': 'missing_next',
                    'message': "Step '{}' has no self.next() call".format(step_name),
                    'line': step_info.def_line,
                    'col_start': step_info.def_col_start,
                    'col_end': step_info.def_col_end,
                    'severity': 'error',
                })

        # ------------------------------------------------------------------ #
        # Rule 4: Ghost references — self.next(self.X) where X is not a step #
        # Squiggly covers only the 'self.X' token, not the whole call.       #
        # ------------------------------------------------------------------ #
        for step_name, step_info in steps.items():
            for call in step_info.next_calls:
                for target in call['targets']:
                    if target['name'] not in steps:
                        diagnostics.append({
                            'rule': 'ghost_ref',
                            'message': "Step '{}' is not defined in '{}'".format(
                                target['name'], node.name),
                            'line': target['line'],
                            'col_start': target['col_start'],
                            'col_end': target['col_end'],
                            'severity': 'error',
                        })

    return diagnostics
