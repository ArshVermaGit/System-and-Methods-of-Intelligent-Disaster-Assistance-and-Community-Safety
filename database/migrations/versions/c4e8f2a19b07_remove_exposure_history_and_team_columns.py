"""remove_exposure_history_and_team_columns

Revision ID: c4e8f2a19b07
Revises: 7384f0f9b0bf
Create Date: 2026-12-04 00:54:30+05:30

Drops exposure, reference-layer, history-event, and team-reviewer schema objects
while preserving core flood observation tables (`assessments`, `datasets`, `models`).
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geometry
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "c4e8f2a19b07"
down_revision: Union[str, None] = "7384f0f9b0bf"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Drop exposure and reference-layer tables
    op.drop_index(op.f("ix_exposure_results_assessment_id"), table_name="exposure_results")
    op.drop_table("exposure_results")
    op.drop_table("exposure_layer_summaries")

    op.drop_index(op.f("ix_geo_features_layer_type"), table_name="geo_features")
    op.drop_geospatial_index(
        "idx_geo_features_geom",
        table_name="geo_features",
        postgresql_using="gist",
        column_name="geom",
    )
    op.drop_geospatial_table("geo_features")

    # 2. Drop history-only audit event table
    op.drop_index(op.f("ix_assessment_events_assessment_id"), table_name="assessment_events")
    op.drop_table("assessment_events")

    # 3. Drop team-reviewer / withdrawal-only columns from assessments
    op.drop_column("assessments", "withdrawal_reason")
    op.drop_column("assessments", "withdrawn_by")
    op.drop_column("assessments", "withdrawn_at")
    op.drop_column("assessments", "published_by")


def downgrade() -> None:
    # Restore team-reviewer columns on assessments
    op.add_column("assessments", sa.Column("published_by", sa.String(length=128), nullable=True))
    op.add_column(
        "assessments", sa.Column("withdrawn_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("assessments", sa.Column("withdrawn_by", sa.String(length=128), nullable=True))
    op.add_column("assessments", sa.Column("withdrawal_reason", sa.Text(), nullable=True))

    # Restore assessment_events
    op.create_table(
        "assessment_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("assessment_id", sa.UUID(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["assessment_id"], ["assessments.assessment_id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_assessment_events_assessment_id"),
        "assessment_events",
        ["assessment_id"],
        unique=False,
    )

    # Restore geo_features
    op.create_geospatial_table(
        "geo_features",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("layer_type", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=True),
        sa.Column("source", sa.String(length=255), nullable=False),
        sa.Column("source_feature_id", sa.String(length=255), nullable=False),
        sa.Column("extract_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("extract_provider", sa.String(length=255), nullable=True),
        sa.Column("properties", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "geom",
            Geometry(
                srid=4326,
                dimension=2,
                spatial_index=False,
                from_text="ST_GeomFromEWKT",
                name="geometry",
                nullable=False,
            ),
            nullable=False,
        ),
        sa.Column(
            "imported_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "layer_type", "source", "source_feature_id", name="uq_geo_features_layer_source_fid"
        ),
    )
    op.create_geospatial_index(
        "idx_geo_features_geom",
        "geo_features",
        ["geom"],
        unique=False,
        postgresql_using="gist",
        postgresql_ops={},
    )
    op.create_index(
        op.f("ix_geo_features_layer_type"), "geo_features", ["layer_type"], unique=False
    )

    # Restore exposure_layer_summaries and exposure_results
    op.create_table(
        "exposure_layer_summaries",
        sa.Column("assessment_id", sa.UUID(), nullable=False),
        sa.Column("layer_type", sa.String(length=64), nullable=False),
        sa.Column("data_status", sa.String(length=32), nullable=False),
        sa.Column("features_tested", sa.Integer(), nullable=False),
        sa.Column("features_exposed", sa.Integer(), nullable=False),
        sa.Column("exposed_area_m2", sa.Float(), nullable=False),
        sa.Column("exposed_length_m", sa.Float(), nullable=False),
        sa.Column("extract_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("extract_provider", sa.String(length=255), nullable=True),
        sa.Column(
            "computed_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "data_status IN ('analysed', 'no_data')", name="ck_layer_summaries_data_status"
        ),
        sa.ForeignKeyConstraint(
            ["assessment_id"], ["assessments.assessment_id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("assessment_id", "layer_type"),
    )
    op.create_table(
        "exposure_results",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("assessment_id", sa.UUID(), nullable=False),
        sa.Column("layer_type", sa.String(length=64), nullable=False),
        sa.Column("feature_id", sa.Integer(), nullable=True),
        sa.Column("feature_name", sa.String(length=255), nullable=True),
        sa.Column("geometry_type", sa.String(length=64), nullable=False),
        sa.Column("measure", sa.String(length=32), nullable=False),
        sa.Column("total_value", sa.Float(), nullable=False),
        sa.Column("exposed_value", sa.Float(), nullable=False),
        sa.Column("exposure_percent", sa.Float(), nullable=False),
        sa.Column("coverage_percent", sa.Float(), nullable=False),
        sa.Column("is_exposed", sa.Boolean(), nullable=False),
        sa.Column(
            "computed_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["assessment_id"], ["assessments.assessment_id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(["feature_id"], ["geo_features.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_exposure_results_assessment_id"),
        "exposure_results",
        ["assessment_id"],
        unique=False,
    )
