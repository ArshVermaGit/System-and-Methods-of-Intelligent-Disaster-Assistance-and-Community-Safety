BEGIN;

CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL, 
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 76ba788c3880

CREATE EXTENSION IF NOT EXISTS postgis;;

CREATE TABLE datasets (
    id SERIAL NOT NULL, 
    original_filename VARCHAR(255) NOT NULL, 
    stored_path VARCHAR(512) NOT NULL, 
    sha256 VARCHAR(64) NOT NULL, 
    size_bytes BIGINT NOT NULL, 
    format VARCHAR(32) NOT NULL, 
    band_count INTEGER NOT NULL, 
    width INTEGER NOT NULL, 
    height INTEGER NOT NULL, 
    crs VARCHAR(64), 
    footprint geometry(POLYGON,4326), 
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id)
);

CREATE INDEX idx_datasets_footprint ON datasets USING gist (footprint);

CREATE TABLE geo_features (
    id SERIAL NOT NULL, 
    layer_type VARCHAR(64) NOT NULL, 
    name VARCHAR(255), 
    source VARCHAR(255) NOT NULL, 
    source_feature_id VARCHAR(255) NOT NULL, 
    properties JSONB, 
    geom geometry(GEOMETRY,4326) NOT NULL, 
    imported_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_geo_features_layer_source_fid UNIQUE (layer_type, source, source_feature_id)
);

CREATE INDEX idx_geo_features_geom ON geo_features USING gist (geom);

CREATE INDEX ix_geo_features_layer_type ON geo_features (layer_type);

CREATE TABLE models (
    id SERIAL NOT NULL, 
    hazard_type VARCHAR(32) NOT NULL, 
    version VARCHAR(64) NOT NULL, 
    architecture VARCHAR(128), 
    checkpoint_sha256 VARCHAR(64), 
    is_mock BOOLEAN NOT NULL, 
    metadata JSONB, 
    PRIMARY KEY (id), 
    CONSTRAINT uq_models_hazard_version_mock UNIQUE (hazard_type, version, is_mock)
);

CREATE TABLE assessments (
    assessment_id UUID NOT NULL, 
    hazard_type VARCHAR(32) NOT NULL, 
    location geometry(POLYGON,4326), 
    source_name VARCHAR(255) NOT NULL, 
    acquisition_time TIMESTAMP WITH TIME ZONE, 
    processing_time TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    processing_duration_ms INTEGER, 
    model_version VARCHAR(64), 
    result_path VARCHAR(512), 
    status VARCHAR(32) NOT NULL, 
    is_mock BOOLEAN NOT NULL, 
    is_georeferenced BOOLEAN NOT NULL, 
    summary JSONB, 
    error_code VARCHAR(64), 
    error_message TEXT, 
    dataset_id INTEGER, 
    model_id INTEGER, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (assessment_id), 
    CONSTRAINT ck_assessments_hazard_type CHECK (hazard_type IN ('flood', 'landslide')), 
    CONSTRAINT ck_assessments_status CHECK (status IN ('processing', 'completed', 'failed')), 
    FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE SET NULL, 
    FOREIGN KEY(model_id) REFERENCES models (id) ON DELETE SET NULL
);

CREATE INDEX idx_assessments_location ON assessments USING gist (location);

CREATE INDEX ix_assessments_created_at_desc ON assessments (created_at DESC);

CREATE INDEX ix_assessments_hazard_type ON assessments (hazard_type);

CREATE INDEX ix_assessments_status ON assessments (status);

CREATE TABLE assessment_events (
    id SERIAL NOT NULL, 
    assessment_id UUID NOT NULL, 
    status VARCHAR(32) NOT NULL, 
    message TEXT, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(assessment_id) REFERENCES assessments (assessment_id) ON DELETE CASCADE
);

CREATE INDEX ix_assessment_events_assessment_id ON assessment_events (assessment_id);

CREATE TABLE exposure_layer_summaries (
    assessment_id UUID NOT NULL, 
    layer_type VARCHAR(64) NOT NULL, 
    data_status VARCHAR(32) NOT NULL, 
    features_tested INTEGER NOT NULL, 
    features_exposed INTEGER NOT NULL, 
    exposed_area_m2 FLOAT NOT NULL, 
    exposed_length_m FLOAT NOT NULL, 
    computed_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (assessment_id, layer_type), 
    CONSTRAINT ck_layer_summaries_data_status CHECK (data_status IN ('analysed', 'no_data')), 
    FOREIGN KEY(assessment_id) REFERENCES assessments (assessment_id) ON DELETE CASCADE
);

CREATE TABLE exposure_results (
    id SERIAL NOT NULL, 
    assessment_id UUID NOT NULL, 
    layer_type VARCHAR(64) NOT NULL, 
    feature_id INTEGER, 
    feature_name VARCHAR(255), 
    geometry_type VARCHAR(64) NOT NULL, 
    measure VARCHAR(32) NOT NULL, 
    total_value FLOAT NOT NULL, 
    exposed_value FLOAT NOT NULL, 
    exposure_percent FLOAT NOT NULL, 
    coverage_percent FLOAT NOT NULL, 
    is_exposed BOOLEAN NOT NULL, 
    computed_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(assessment_id) REFERENCES assessments (assessment_id) ON DELETE CASCADE, 
    FOREIGN KEY(feature_id) REFERENCES geo_features (id) ON DELETE SET NULL
);

CREATE INDEX ix_exposure_results_assessment_id ON exposure_results (assessment_id);

INSERT INTO alembic_version (version_num) VALUES ('76ba788c3880') RETURNING alembic_version.version_num;

-- Running upgrade 76ba788c3880 -> fa27fbcc1e04

ALTER TABLE assessments DROP COLUMN is_mock;

ALTER TABLE models DROP CONSTRAINT uq_models_hazard_version_mock;

ALTER TABLE models ADD CONSTRAINT uq_models_hazard_version UNIQUE (hazard_type, version);

ALTER TABLE models DROP COLUMN is_mock;

UPDATE alembic_version SET version_num='fa27fbcc1e04' WHERE alembic_version.version_num = '76ba788c3880';

COMMIT;

