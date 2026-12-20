import os
from dataclasses import dataclass, field


@dataclass
class Settings:
    db_path: str = field(default_factory=lambda: os.getenv("SCHOLARSHIP_DB", "data/scholarship.db"))
    # Models from plan section 6. Ranking uses Sonnet; extraction (Haiku) is a later phase.
    ranking_model: str = field(default_factory=lambda: os.getenv("RANKING_MODEL", "claude-sonnet-5-5"))
    anthropic_api_key: str = field(default_factory=lambda: os.getenv("ANTHROPIC_API_KEY", ""))
    use_llm: bool = field(default_factory=lambda: os.getenv("USE_LLM", "1") == "1")
    # Email: "console" prints, "smtp" sends via SMTP.
    mail_backend: str = field(default_factory=lambda: os.getenv("MAIL_BACKEND", "console"))
    smtp_host: str = field(default_factory=lambda: os.getenv("SMTP_HOST", ""))
    smtp_port: int = field(default_factory=lambda: int(os.getenv("SMTP_PORT", "587")))
    smtp_user: str = field(default_factory=lambda: os.getenv("SMTP_USER", ""))
    smtp_password: str = field(default_factory=lambda: os.getenv("SMTP_PASSWORD", ""))
    mail_from: str = field(default_factory=lambda: os.getenv("MAIL_FROM", "scholarships@college.example"))
    college_name: str = field(default_factory=lambda: os.getenv("COLLEGE_NAME", "Your College"))
    college_contact: str = field(default_factory=lambda: os.getenv("COLLEGE_CONTACT", "the scholarship office"))
    reminder_days: tuple = (7, 2)
    max_lookups_per_hour: int = int(os.getenv("MAX_LOOKUPS_PER_HOUR", "200"))
