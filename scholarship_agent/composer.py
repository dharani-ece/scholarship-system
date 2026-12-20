"""Email composer (plan section 9). Every fact comes from database fields via the template.
The email never contains income, category or other sensitive student data."""
from datetime import date

from jinja2 import Environment, StrictUndefined

_env = Environment(undefined=StrictUndefined, autoescape=False, trim_blocks=True, lstrip_blocks=True)

MATCH_TEMPLATE = _env.from_string("""\
Dear {{ name }},

{{ college }} found {{ total }} scholarship{{ 's' if total != 1 else '' }} you may be eligible for, based on the details we hold for you.

{% if college_items %}
COLLEGE SCHOLARSHIPS (management approval is required)
{% for m in college_items %}
{{ loop.index }}. {{ m.name }}{{ ' - ' + m.provider if m.provider else '' }}
   Amount: {{ m.amount }}
   Deadline: {{ m.deadline or 'Not specified' }}
   How to apply: Submit your application at the college office or portal by the deadline. Management will review it.
{% if m.documents %}
   Documents needed: {{ m.documents | join(', ') }}
{% endif %}
{% if m.reason %}
   Why: {{ m.reason }}
{% endif %}

{% endfor %}
{% endif %}
{% if external_items %}
EXTERNAL SCHOLARSHIPS (you apply yourself)
{% for m in external_items %}
{{ loop.index }}. {{ m.name }}{{ ' - ' + m.provider if m.provider else '' }}
   Amount: {{ m.amount }}
   Deadline: {{ m.deadline or 'Not specified' }}
   Apply directly at: {{ m.apply_link or 'See source link' }}
{% if m.documents %}
   Documents needed: {{ m.documents | join(', ') }}
{% endif %}
{% if m.source_url %}
   Source: {{ m.source_url }}
{% endif %}
{% if m.reason %}
   Why: {{ m.reason }}
{% endif %}

{% endfor %}
{% endif %}
Please verify every detail on the official website or with the college office before you apply. This email is a guide only and does not guarantee any award.

Need help? Contact {{ contact }}. To stop these emails, reply with STOP.

Regards,
{{ college }} Scholarship Cell
""")

REMINDER_TEMPLATE = _env.from_string("""\
Dear {{ name }},

Reminder: the deadline for "{{ m.name }}" is {{ m.deadline }} ({{ days }} day{{ 's' if days != 1 else '' }} left).

{% if m.apply_mode == 'college' %}
Submit your application at the college office or portal. Management approval is required.
{% else %}
Apply directly at: {{ m.apply_link }}
{% endif %}
Please verify details on the official site before applying. To stop these emails, reply with STOP.

Regards,
{{ college }} Scholarship Cell
""")


def compose_matches_email(student, ranked, settings) -> tuple[str, str]:
    college_items = [m for m in ranked if m.apply_mode == "college"]
    external_items = [m for m in ranked if m.apply_mode == "external"]
    total = len(ranked)
    subject = f"Scholarships you may be eligible for: {total} open now"
    body = MATCH_TEMPLATE.render(
        name=student["name"], college=settings.college_name, contact=settings.college_contact,
        total=total, college_items=college_items, external_items=external_items)
    return subject, body


def compose_reminder_email(student, m, days: int, settings) -> tuple[str, str]:
    subject = f"Reminder: {m.name} closes in {days} day{'s' if days != 1 else ''}"
    body = REMINDER_TEMPLATE.render(name=student["name"], m=m, days=days, college=settings.college_name)
    return subject, body


def days_left(deadline: str, today: date) -> int:
    return (date.fromisoformat(deadline) - today).days
