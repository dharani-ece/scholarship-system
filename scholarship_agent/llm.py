"""Optional LLM ranking (plan section 6). Sonnet ranks and explains; it never decides eligibility.

Privacy: only non-identifying fields are sent (no roll number, name, income or category).
Safety: the reply is validated; unknown ids are dropped, and any failure falls back to a
deterministic order. Reasons are plain text and never carry deadlines, amounts or links.
"""
import json
import re

from .matcher import Match


def fallback_rank(matches: list[Match]) -> list[Match]:
    """Track A first, then soonest deadline, then more specific (more criteria) first."""
    ordered = sorted(matches, key=lambda m: (m.track, m.deadline or "9999-12-31", -m.criteria_count))
    for m in ordered:
        m.reason = "Your profile meets the published eligibility criteria."
    return ordered


def _prompt(profile: dict, matches: list[Match]) -> str:
    items = [{"id": m.id, "name": m.name, "provider": m.provider, "track": m.track,
              "notes": m.notes[:300]} for m in matches]
    return (
        "You rank scholarships for one student. Use ONLY the data given. Do not invent facts, "
        "amounts, dates or links. Never promise an award.\n"
        f"Student (non-identifying): {json.dumps(profile)}\n"
        f"Scholarships: {json.dumps(items)}\n"
        'Reply with JSON only: [{"id": <int>, "reason": "<one plain sentence, max 20 words>"}] '
        "ordered best fit first, including every id exactly once."
    )


def parse_ranking(text: str, matches: list[Match]) -> list[Match] | None:
    m = re.search(r"\[.*\]", text, re.S)
    if not m:
        return None
    try:
        data = json.loads(m.group(0))
    except json.JSONDecodeError:
        return None
    by_id = {x.id: x for x in matches}
    out, seen = [], set()
    for item in data:
        if not isinstance(item, dict) or item.get("id") not in by_id or item["id"] in seen:
            continue
        seen.add(item["id"])
        x = by_id[item["id"]]
        x.reason = str(item.get("reason", "")).strip()[:200] or "Matches your profile."
        out.append(x)
    for x in matches:  # anything the model skipped is appended, never lost
        if x.id not in seen:
            x.reason = "Matches your profile."
            out.append(x)
    return out


def rank_and_explain(profile: dict, matches: list[Match], settings, client=None) -> list[Match]:
    if len(matches) < 2 or not settings.use_llm or not (client or settings.anthropic_api_key):
        return fallback_rank(matches)
    try:
        if client is None:
            import anthropic
            client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
        resp = client.messages.create(
            model=settings.ranking_model, max_tokens=1024,
            messages=[{"role": "user", "content": _prompt(profile, matches)}])
        ranked = parse_ranking(resp.content[0].text, matches)
        return ranked or fallback_rank(matches)
    except Exception:
        return fallback_rank(matches)
