#!/usr/bin/env python3
"""
Persistent NDJSON analysis server for the metaflow-dev VS Code extension.

Reads newline-delimited JSON requests from stdin, writes responses to stdout.
Each line is a complete JSON object.

Request:  {"id": "req-001", "method": "analyze", "params": {"uri": "...", "text": "..."}}
Response: {"id": "req-001", "diagnostics": [...]}
Error:    {"id": "req-001", "error": "..."}
"""
import sys
import json
import os

# Ensure the server directory is on the path so flow_checker can be imported
sys.path.insert(0, os.path.dirname(__file__))

from flow_checker import check_flow


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except (ValueError, KeyError):
            # Malformed JSON — skip silently
            continue

        req_id = msg.get('id', 'unknown')
        method = msg.get('method')

        if method == 'analyze':
            params = msg.get('params', {})
            text = params.get('text', '')
            try:
                diagnostics = check_flow(text)
                response = {'id': req_id, 'diagnostics': diagnostics}
            except SyntaxError as e:
                response = {'id': req_id, 'error': 'SyntaxError: {}'.format(e)}
            except Exception as e:
                response = {'id': req_id, 'error': str(e)}
        else:
            response = {'id': req_id, 'error': 'Unknown method: {}'.format(method)}

        sys.stdout.write(json.dumps(response) + '\n')
        sys.stdout.flush()


if __name__ == '__main__':
    main()
