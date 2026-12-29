#!/usr/bin/env python3
"""rename-session.sh <title|Issue #N|PR #N>: rename the current Antigravity session.

A Python script despite the .sh name (AGENTS.md and land.sh call it by this
path). Normalizes "issue 12", "#12" and "pr12" to "Issue #12" / "PR #12", then
POSTs the title to Antigravity's local ConversationService (UpdateConversation).
Env, set by Antigravity: ANTIGRAVITY_LS_ADDRESS, ANTIGRAVITY_CSRF_TOKEN,
ANTIGRAVITY_CONVERSATION_ID. Outside Antigravity (any is unset) it exits 0
silently, so callers need no guard. Exit 1 on a missing argument or a failed
request.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

def parse_title(args):
    """Return the session title for the CLI words: Issue/PR numbers get canonical form, other text is kept."""
    text = " ".join(args).strip()
    m_issue = re.match(r"^(?:issue\s*#?|#)(\d+)$", text, re.I)
    if m_issue:
        return f"Issue #{m_issue.group(1)}"
    m_pr = re.match(r"^(?:pr\s*#?)(\d+)$", text, re.I)
    if m_pr:
        return f"PR #{m_pr.group(1)}"
    return text

def main():
    """Entry point: validate args and environment, then send the rename request."""
    if len(sys.argv) < 2:
        print("Usage: rename-session.sh <title|Issue #XXX|PR #XXX>", file=sys.stderr)
        sys.exit(1)

    title = parse_title(sys.argv[1:])
    if not title:
        sys.exit(0)

    ls_address = os.environ.get("ANTIGRAVITY_LS_ADDRESS")
    csrf_token = os.environ.get("ANTIGRAVITY_CSRF_TOKEN")
    conv_id = os.environ.get("ANTIGRAVITY_CONVERSATION_ID")

    if not (ls_address and csrf_token and conv_id):
        # Silently succeed if running outside Antigravity environment
        sys.exit(0)

    url = f"http://{ls_address}/product.v1.ConversationService/UpdateConversation"
    payload = json.dumps({
        "conversationId": conv_id,
        "annotations": {"title": title}
    }).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": csrf_token
        },
        method="POST"
    )

    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            new_title = data.get("annotations", {}).get("title", title)
            print(f"Session renamed to: {new_title}")
    except Exception as e:
        print(f"Failed to rename session: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
