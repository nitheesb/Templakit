#!/usr/bin/env python3
"""Run: python3 .claude/hooks/test_kubectl_readonly.py"""

import json
import subprocess
import sys
import unittest
from pathlib import Path

HOOK = Path(__file__).resolve().with_name("kubectl_readonly.py")

ALLOWED = [
    "kubectl get pods -n prod -o wide", "kubectl -nprod describe pod web-1",
    "kubectl logs web-1 -c app --previous --tail=200",
    "kubectl get events --sort-by=.lastTimestamp -A",
    "kubectl config current-context",
    "kubectl rollout status deployment/web --watch=false",
    "kubectl get pods -o jsonpath='{.items[*].status.phase}'",
    "kubectl get pods -o 'jsonpath={.items[?(@.x==\"y\")].metadata.name}'",
    "kubectl logs web-1 --since-time=2026-01-01T00:00:00Z",
    "kubectl get pods --request-timeout=5s", "kubectl logs -l app=web --prefix",
    "kubectl logs --previous=true web-1", "kubectl cluster-info",
]
REFUSED = [
    "kubectl delete pod web-1", "kubectl apply -f x.yaml", "kubectl exec web-1 -- sh",
    "kubectl get secrets", "kubectl get secret/db -o yaml",
    "kubectl get pods,secrets", "kubectl describe secrets.v1. db",
    "kubectl get --raw /api/v1/namespaces/a/secrets/b",
    "kubectl config view --raw", "kubectl get pods; rm -rf .",
    "kubectl get pods > out.txt", "kubectl logs -f web-1",
    "kubectl get pods --kubeconfig=/tmp/other", "helm list", "",
    "kubectl cluster-info dump", 'kubectl get pods -o "jsonpath={$(id)}"',
    "kubectl get pods -o jsonpath={.items}", "kubectl get pods 'a'; id 'b'",
    """kubectl get pods "it's"; id 'x'""", "kubectl get pods \\'; id \\'",
    "kubectl get 'secrets' -o jsonpath='{.items}'", "kubectl get pods 'a\nb'",
]


def run(command):
    event = {"tool_name": "Bash", "tool_input": {"command": command}}
    return subprocess.run(
        [sys.executable, str(HOOK)], input=json.dumps(event),
        capture_output=True, text=True,
    ).returncode


class ReadOnly(unittest.TestCase):
    def test_allowed(self):
        for command in ALLOWED:
            with self.subTest(command=command):
                self.assertEqual(run(command), 0)

    def test_refused(self):
        for command in REFUSED:
            with self.subTest(command=command):
                self.assertEqual(run(command), 2)


if __name__ == "__main__":
    unittest.main()
