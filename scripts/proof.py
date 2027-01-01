#!/usr/bin/env python3
"""What each kit does, for its poster on the home page: src/data/proof.json.

The hooks and the MCP server are run here and their own answers written down; the
rest is quoted from the kits' files, and this stops if a quoted line is not there.
Run after a change to a kit: python3 scripts/proof.py   (needs the MCP kit's requirements)
"""
import json, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KITS = ROOT / "content/kits"


def hook(script, command, passes="Allowed"):
    event = {"tool_name": "Bash", "tool_input": {"command": command}, "cwd": "/repo"}
    r = subprocess.run([sys.executable, str(KITS / script)], input=json.dumps(event), capture_output=True, text=True)
    if r.returncode == 0:
        return {"a": command, "b": passes, "ok": True}
    said = re.sub(r"^(Blocked by guard_commands|Refused): ", "", r.stderr.strip()).split(". Do not")[0].rstrip(".")
    return {"a": command, "b": f"Refused: {said}", "ok": False}


def quoted(path, *lines):
    text = re.sub(r"\s+", " ", (KITS / path).read_text())
    for line in lines:
        assert re.sub(r"\s+", " ", line) in text, f"{path} no longer says: {line}"


def log_tool():
    sys.path.insert(0, str(KITS / "mcp-server-starter/files/mcp-server"))
    os.environ.update(LOG_FILES="sample=mcp-server/sample.log", CLAUDE_PROJECT_DIR=str(KITS / "mcp-server-starter/files"))
    sys.dont_write_bytecode = True
    import server
    rows = [{"a": 'tail_log("sample", 1)', "b": re.sub(r"^\S+Z ", "… ", server.tail_log("sample", 1)), "ok": True}]
    try:
        server.tail_log("/etc/passwd")
    except Exception as e:
        rows.append({"a": 'tail_log("/etc/passwd")', "b": f"Refused: {e}".rstrip("."), "ok": False})
    return rows


G, K = "guard-hooks/files/.claude/hooks/guard_commands.py", "agent-crew/files/.claude/hooks/kubectl_readonly.py"
quoted("prompt-patterns/files/log-triage.md", '10:02:13 WARN unknown config key "DB_POOL_SIZE" ignored', "10:09:02 ERROR POST /orders 500 context deadline exceeded", "A good answer starts at the ignored config key at 10:02:13, not at the 500s.")
S = "ops-skills/files/.claude/skills"
quoted(f"{S}/review-diff/SKILL.md", "End with one line: safe to merge, or fix first.")
quoted(f"{S}/terraform-plan-review/SKILL.md", "Verdict: apply, apply after checks (list them), or do not apply.")
quoted(f"{S}/write-postmortem/SKILL.md", "Mark gaps as `UNKNOWN` and list them as open questions.")
W = "ci-runner/files/.github/workflows"
quoted(f"{W}/claude-review.yml", "Post each finding as an inline comment", "github.event.pull_request.head.repo.full_name == github.repository", "!github.event.pull_request.draft")
quoted(f"{W}/claude-mention.yml", "contains(github.event.comment.body, '@claude')")
quoted(f"{W}/README.md", "only users with write access can trigger a run")

proof = {
    "prompt-patterns": {"lead": "The log prompt looks for the first failure, not the loudest", "rows": [
        {"a": '10:02:13 WARN  unknown config key "DB_POOL_SIZE" ignored', "b": "The answer starts here", "ok": True},
        {"a": "10:09:02 ERROR POST /orders 500 context deadline exceeded", "b": "Not here", "ok": False}]},
    "mcp-server-starter": {"lead": "The log tool reads the logs you list, by name", "rows": log_tool()},
    "guard-hooks": {"lead": "What the hook answers when Claude tries", "rows": [hook(G, c, "Not blocked") for c in ("terraform destroy", "git push --force origin main", "rm -rf ./build")]},
    "ops-skills": {"lead": "You type one line, and each ends in something you can act on", "rows": [
        {"a": "/review-diff main", "b": "Safe to merge, or fix first", "ok": True},
        {"a": "/terraform-plan-review plan.json", "b": "Apply, apply after checks, or do not apply", "ok": True},
        {"a": "/write-postmortem notes.txt", "b": "A timeline, with the gaps marked UNKNOWN", "ok": True}]},
    "ci-runner": {"lead": "What starts it, and what you get", "rows": [
        {"a": "A pull request opens, not as a draft", "b": "Each finding as an inline comment", "ok": True},
        {"a": "Someone with write access comments @claude", "b": "An answer in the same place", "ok": True},
        {"a": "The pull request is from a fork", "b": "No review: forks get no secrets", "ok": False}]},
    "agent-crew": {"lead": "What the Kubernetes agent may run", "rows": [hook(K, c) for c in ("kubectl get pods -n payments", "kubectl delete pod api-0", "kubectl get secret db -o yaml")]},
}
out, text = ROOT / "src/data/proof.json", json.dumps(proof, indent=2, ensure_ascii=False) + "\n"
if "--check" in sys.argv:
    sys.exit(0 if out.read_text() == text else "proof.json is out of date: run python3 scripts/proof.py")
out.write_text(text)
print(text)
