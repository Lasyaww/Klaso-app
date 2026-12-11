"""Add A/B C/D slot rotation tables, class_sessions.slot, notes.link_url, and assessments/marks tables.

Revision ID: 0001_slots_assessments
Revises:
Create Date: 2026-12-11
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0001_slots_assessments"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "class_sessions" in tables:
        cols = {c["name"] for c in inspector.get_columns("class_sessions")}
        if "slot" not in cols:
            op.add_column("class_sessions", sa.Column("slot", sa.String(), nullable=True))

    if "notes" in tables:
        cols = {c["name"] for c in inspector.get_columns("notes")}
        if "link_url" not in cols:
            op.add_column("notes", sa.Column("link_url", sa.String(), nullable=True))

    if "assessments" not in tables:
        op.create_table(
            "assessments",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("subject_id", sa.Integer(), sa.ForeignKey("subjects.id"), nullable=False, index=True),
            sa.Column("faculty_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False, index=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("assessment_type", sa.String(), nullable=False, server_default="Internal"),
            sa.Column("max_marks", sa.Float(), nullable=False),
            sa.Column("assessment_date", sa.String(), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
        )

    if "assessment_marks" not in tables:
        op.create_table(
            "assessment_marks",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("assessment_id", sa.Integer(), sa.ForeignKey("assessments.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("student_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False, index=True),
            sa.Column("marks_obtained", sa.Float(), nullable=False),
            sa.Column("remarks", sa.String(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
            sa.UniqueConstraint("assessment_id", "student_id", name="uq_assessment_student"),
        )

    if "rotation_config" not in tables:
        op.create_table(
            "rotation_config",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("rotation_start_date", sa.String(), nullable=False),
            sa.Column("starting_group", sa.String(), nullable=False, server_default="AB"),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
        )

    if "holidays" not in tables:
        op.create_table(
            "holidays",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("date", sa.String(), nullable=False, unique=True, index=True),
            sa.Column("description", sa.String(), nullable=False, server_default="Campus Holiday"),
            sa.Column("created_at", sa.DateTime(), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    for tbl in ("holidays", "rotation_config", "assessment_marks", "assessments"):
        if tbl in tables:
            op.drop_table(tbl)
