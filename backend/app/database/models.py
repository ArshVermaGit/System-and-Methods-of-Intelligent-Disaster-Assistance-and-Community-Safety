"""SQLAlchemy ORM models for NIRVYX PostgreSQL + PostGIS database."""

import uuid

from geoalchemy2 import Geometry
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import declarative_base, relationship

Base = declarative_base()


class AssessmentModel(Base):
    """Assessment records for flood and landslide hazard analyses."""

    __tablename__ = "assessments"

    assessment_id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        nullable=False,
    )
    hazard_type = Column(String(32), nullable=False)
    location = Column(
        Geometry(geometry_type="POLYGON", srid=4326, spatial_index=True),
        nullable=True,
    )
    source_name = Column(String(255), nullable=False)
    acquisition_time = Column(DateTime(timezone=True), nullable=True)
    processing_time = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    processing_duration_ms = Column(Integer, nullable=True)
    model_version = Column(String(64), nullable=True)
    result_path = Column(String(512), nullable=True)
    status = Column(String(32), nullable=False, default="processing")
    publication_status = Column(
        String(32),
        nullable=False,
        server_default="pending_review",
    )
    product_id = Column(String(128), nullable=True, index=True)
    orbit_direction = Column(String(32), nullable=True)
    processing_settings = Column(JSONB, nullable=True)
    area_id = Column(String(64), nullable=True, index=True)
    published_at = Column(DateTime(timezone=True), nullable=True)
    published_by = Column(String(128), nullable=True)
    withdrawn_at = Column(DateTime(timezone=True), nullable=True)
    withdrawn_by = Column(String(128), nullable=True)
    withdrawal_reason = Column(Text, nullable=True)
    copernicus_credit = Column(String(256), nullable=True)
    is_georeferenced = Column(Boolean, nullable=False, default=True)
    summary = Column(JSONB, nullable=True)
    error_code = Column(String(64), nullable=True)
    error_message = Column(Text, nullable=True)
    dataset_id = Column(
        Integer,
        ForeignKey("datasets.id", ondelete="SET NULL"),
        nullable=True,
    )
    model_id = Column(
        Integer,
        ForeignKey("models.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "hazard_type IN ('flood', 'landslide')",
            name="ck_assessments_hazard_type",
        ),
        CheckConstraint(
            "status IN ('processing', 'completed', 'failed')",
            name="ck_assessments_status",
        ),
        CheckConstraint(
            "publication_status IN ('pending_review', 'published', 'withdrawn')",
            name="ck_assessments_publication_status",
        ),
        Index("ix_assessments_hazard_type", "hazard_type"),
        Index("ix_assessments_status", "status"),
        Index("ix_assessments_publication_status", "publication_status"),
        Index("ix_assessments_created_at_desc", created_at.desc()),
    )

    # Relationships
    dataset = relationship("DatasetModel", back_populates="assessments")
    model = relationship("MLModel", back_populates="assessments")
    events = relationship(
        "AssessmentEventModel",
        back_populates="assessment",
        cascade="all, delete-orphan",
        order_by="AssessmentEventModel.created_at.asc()",
    )
    exposure_results = relationship(
        "ExposureResultModel",
        back_populates="assessment",
        cascade="all, delete-orphan",
    )
    layer_summaries = relationship(
        "ExposureLayerSummaryModel",
        back_populates="assessment",
        cascade="all, delete-orphan",
    )


class DatasetModel(Base):
    """Source geospatial datasets uploaded or linked for assessment."""

    __tablename__ = "datasets"

    id = Column(Integer, primary_key=True, autoincrement=True)
    original_filename = Column(String(255), nullable=False)
    stored_path = Column(String(512), nullable=False)
    sha256 = Column(String(64), nullable=False)
    size_bytes = Column(BigInteger, nullable=False)
    format = Column(String(32), nullable=False)
    band_count = Column(Integer, nullable=False)
    width = Column(Integer, nullable=False)
    height = Column(Integer, nullable=False)
    crs = Column(String(64), nullable=True)
    footprint = Column(
        Geometry(geometry_type="POLYGON", srid=4326, spatial_index=True),
        nullable=True,
    )
    uploaded_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    assessments = relationship("AssessmentModel", back_populates="dataset")


class MLModel(Base):
    """Registered machine learning model checkpoints and metadata."""

    __tablename__ = "models"

    id = Column(Integer, primary_key=True, autoincrement=True)
    hazard_type = Column(String(32), nullable=False)
    version = Column(String(64), nullable=False)
    architecture = Column(String(128), nullable=True)
    checkpoint_sha256 = Column(String(64), nullable=True)
    metadata_json = Column("metadata", JSONB, nullable=True)

    __table_args__ = (
        UniqueConstraint(
            "hazard_type",
            "version",
            name="uq_models_hazard_version",
        ),
    )

    assessments = relationship("AssessmentModel", back_populates="model")


class AssessmentEventModel(Base):
    """Audit log events and lifecycle transitions for assessments."""

    __tablename__ = "assessment_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    assessment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("assessments.assessment_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = Column(String(32), nullable=False)
    message = Column(Text, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    assessment = relationship("AssessmentModel", back_populates="events")


class GeoFeatureModel(Base):
    """Reference geospatial features (buildings, roads, settlements, etc.)."""

    __tablename__ = "geo_features"

    id = Column(Integer, primary_key=True, autoincrement=True)
    layer_type = Column(String(64), nullable=False, index=True)
    name = Column(String(255), nullable=True)
    source = Column(String(255), nullable=False)
    source_feature_id = Column(String(255), nullable=False)
    extract_date = Column(DateTime(timezone=True), nullable=True)
    extract_provider = Column(String(255), nullable=True)
    properties = Column(JSONB, nullable=True)
    geom = Column(
        Geometry(geometry_type="GEOMETRY", srid=4326, spatial_index=True),
        nullable=False,
    )
    imported_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint(
            "layer_type",
            "source",
            "source_feature_id",
            name="uq_geo_features_layer_source_fid",
        ),
    )


class ExposureResultModel(Base):
    """Per-feature exposure calculation results for an assessment."""

    __tablename__ = "exposure_results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    assessment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("assessments.assessment_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    layer_type = Column(String(64), nullable=False)
    feature_id = Column(
        Integer,
        ForeignKey("geo_features.id", ondelete="SET NULL"),
        nullable=True,
    )
    feature_name = Column(String(255), nullable=True)
    geometry_type = Column(String(64), nullable=False)
    measure = Column(String(32), nullable=False)
    total_value = Column(Float, nullable=False, default=0.0)
    exposed_value = Column(Float, nullable=False, default=0.0)
    exposure_percent = Column(Float, nullable=False, default=0.0)
    coverage_percent = Column(Float, nullable=False, default=100.0)
    is_exposed = Column(Boolean, nullable=False, default=False)
    computed_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    assessment = relationship("AssessmentModel", back_populates="exposure_results")
    feature = relationship("GeoFeatureModel")


class ExposureLayerSummaryModel(Base):
    """Aggregated summary of exposure per layer for an assessment."""

    __tablename__ = "exposure_layer_summaries"

    assessment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("assessments.assessment_id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    )
    layer_type = Column(String(64), primary_key=True, nullable=False)
    data_status = Column(String(32), nullable=False)
    features_tested = Column(Integer, nullable=False, default=0)
    features_exposed = Column(Integer, nullable=False, default=0)
    exposed_area_m2 = Column(Float, nullable=False, default=0.0)
    exposed_length_m = Column(Float, nullable=False, default=0.0)
    extract_date = Column(DateTime(timezone=True), nullable=True)
    extract_provider = Column(String(255), nullable=True)
    computed_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "data_status IN ('analysed', 'no_data')",
            name="ck_layer_summaries_data_status",
        ),
    )

    assessment = relationship("AssessmentModel", back_populates="layer_summaries")
