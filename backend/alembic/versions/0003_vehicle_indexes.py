"""index vehicle filter columns (NFR-1)

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-10
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNS = ("make", "model", "year", "status")


def upgrade() -> None:
    for column in COLUMNS:
        op.create_index(f"ix_vehicles_{column}", "vehicles", [column])


def downgrade() -> None:
    for column in COLUMNS:
        op.drop_index(f"ix_vehicles_{column}", table_name="vehicles")
