"""SQLAlchemy ORM models for NIRVYX PostgreSQL + PostGIS database."""

import uuid

from geoalchemy2 import Geometry
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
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

    dataset = relationship("DatasetModel", back_populates="assessments")
    model = relationship("MLModel", back_populates="assessments")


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
