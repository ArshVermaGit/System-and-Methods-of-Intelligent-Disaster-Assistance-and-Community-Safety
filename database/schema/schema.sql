--
-- PostgreSQL database dump
--

-- Dumped from database version 16.4 (Debian 16.4-1.pgdg110+2)
-- Dumped by pg_dump version 16.4 (Debian 16.4-1.pgdg110+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: postgis; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public;


--
-- Name: EXTENSION postgis; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION postgis IS 'PostGIS geometry and geography spatial types and functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


ALTER TABLE public.alembic_version OWNER TO disaster_user;

--
-- Name: assessment_events; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.assessment_events (
    id integer NOT NULL,
    assessment_id uuid NOT NULL,
    status character varying(32) NOT NULL,
    message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.assessment_events OWNER TO disaster_user;

--
-- Name: assessment_events_id_seq; Type: SEQUENCE; Schema: public; Owner: disaster_user
--

CREATE SEQUENCE public.assessment_events_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.assessment_events_id_seq OWNER TO disaster_user;

--
-- Name: assessment_events_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: disaster_user
--

ALTER SEQUENCE public.assessment_events_id_seq OWNED BY public.assessment_events.id;


--
-- Name: assessments; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.assessments (
    assessment_id uuid NOT NULL,
    hazard_type character varying(32) NOT NULL,
    location public.geometry(Polygon,4326),
    source_name character varying(255) NOT NULL,
    acquisition_time timestamp with time zone,
    processing_time timestamp with time zone DEFAULT now() NOT NULL,
    processing_duration_ms integer,
    model_version character varying(64),
    result_path character varying(512),
    status character varying(32) NOT NULL,
    is_georeferenced boolean NOT NULL,
    summary jsonb,
    error_code character varying(64),
    error_message text,
    dataset_id integer,
    model_id integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    publication_status character varying(32) DEFAULT 'pending_review'::character varying NOT NULL,
    product_id character varying(128),
    orbit_direction character varying(32),
    processing_settings jsonb,
    area_id character varying(64),
    published_at timestamp with time zone,
    published_by character varying(128),
    withdrawn_at timestamp with time zone,
    withdrawn_by character varying(128),
    withdrawal_reason text,
    copernicus_credit character varying(256),
    CONSTRAINT ck_assessments_hazard_type CHECK (((hazard_type)::text = ANY ((ARRAY['flood'::character varying, 'landslide'::character varying])::text[]))),
    CONSTRAINT ck_assessments_publication_status CHECK (((publication_status)::text = ANY ((ARRAY['pending_review'::character varying, 'published'::character varying, 'withdrawn'::character varying])::text[]))),
    CONSTRAINT ck_assessments_status CHECK (((status)::text = ANY ((ARRAY['processing'::character varying, 'completed'::character varying, 'failed'::character varying])::text[])))
);


ALTER TABLE public.assessments OWNER TO disaster_user;

--
-- Name: datasets; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.datasets (
    id integer NOT NULL,
    original_filename character varying(255) NOT NULL,
    stored_path character varying(512) NOT NULL,
    sha256 character varying(64) NOT NULL,
    size_bytes bigint NOT NULL,
    format character varying(32) NOT NULL,
    band_count integer NOT NULL,
    width integer NOT NULL,
    height integer NOT NULL,
    crs character varying(64),
    footprint public.geometry(Polygon,4326),
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.datasets OWNER TO disaster_user;

--
-- Name: datasets_id_seq; Type: SEQUENCE; Schema: public; Owner: disaster_user
--

CREATE SEQUENCE public.datasets_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.datasets_id_seq OWNER TO disaster_user;

--
-- Name: datasets_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: disaster_user
--

ALTER SEQUENCE public.datasets_id_seq OWNED BY public.datasets.id;


--
-- Name: exposure_layer_summaries; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.exposure_layer_summaries (
    assessment_id uuid NOT NULL,
    layer_type character varying(64) NOT NULL,
    data_status character varying(32) NOT NULL,
    features_tested integer NOT NULL,
    features_exposed integer NOT NULL,
    exposed_area_m2 double precision NOT NULL,
    exposed_length_m double precision NOT NULL,
    computed_at timestamp with time zone DEFAULT now() NOT NULL,
    extract_date timestamp with time zone,
    extract_provider character varying(255),
    CONSTRAINT ck_layer_summaries_data_status CHECK (((data_status)::text = ANY ((ARRAY['analysed'::character varying, 'no_data'::character varying])::text[])))
);


ALTER TABLE public.exposure_layer_summaries OWNER TO disaster_user;

--
-- Name: exposure_results; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.exposure_results (
    id integer NOT NULL,
    assessment_id uuid NOT NULL,
    layer_type character varying(64) NOT NULL,
    feature_id integer,
    feature_name character varying(255),
    geometry_type character varying(64) NOT NULL,
    measure character varying(32) NOT NULL,
    total_value double precision NOT NULL,
    exposed_value double precision NOT NULL,
    exposure_percent double precision NOT NULL,
    coverage_percent double precision NOT NULL,
    is_exposed boolean NOT NULL,
    computed_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.exposure_results OWNER TO disaster_user;

--
-- Name: exposure_results_id_seq; Type: SEQUENCE; Schema: public; Owner: disaster_user
--

CREATE SEQUENCE public.exposure_results_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.exposure_results_id_seq OWNER TO disaster_user;

--
-- Name: exposure_results_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: disaster_user
--

ALTER SEQUENCE public.exposure_results_id_seq OWNED BY public.exposure_results.id;


--
-- Name: geo_features; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.geo_features (
    id integer NOT NULL,
    layer_type character varying(64) NOT NULL,
    name character varying(255),
    source character varying(255) NOT NULL,
    source_feature_id character varying(255) NOT NULL,
    properties jsonb,
    geom public.geometry(Geometry,4326) NOT NULL,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    extract_date timestamp with time zone,
    extract_provider character varying(255)
);


ALTER TABLE public.geo_features OWNER TO disaster_user;

--
-- Name: geo_features_id_seq; Type: SEQUENCE; Schema: public; Owner: disaster_user
--

CREATE SEQUENCE public.geo_features_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.geo_features_id_seq OWNER TO disaster_user;

--
-- Name: geo_features_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: disaster_user
--

ALTER SEQUENCE public.geo_features_id_seq OWNED BY public.geo_features.id;


--
-- Name: models; Type: TABLE; Schema: public; Owner: disaster_user
--

CREATE TABLE public.models (
    id integer NOT NULL,
    hazard_type character varying(32) NOT NULL,
    version character varying(64) NOT NULL,
    architecture character varying(128),
    checkpoint_sha256 character varying(64),
    metadata jsonb
);


ALTER TABLE public.models OWNER TO disaster_user;

--
-- Name: models_id_seq; Type: SEQUENCE; Schema: public; Owner: disaster_user
--

CREATE SEQUENCE public.models_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.models_id_seq OWNER TO disaster_user;

--
-- Name: models_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: disaster_user
--

ALTER SEQUENCE public.models_id_seq OWNED BY public.models.id;


--
-- Name: assessment_events id; Type: DEFAULT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.assessment_events ALTER COLUMN id SET DEFAULT nextval('public.assessment_events_id_seq'::regclass);


--
-- Name: datasets id; Type: DEFAULT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.datasets ALTER COLUMN id SET DEFAULT nextval('public.datasets_id_seq'::regclass);


--
-- Name: exposure_results id; Type: DEFAULT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.exposure_results ALTER COLUMN id SET DEFAULT nextval('public.exposure_results_id_seq'::regclass);


--
-- Name: geo_features id; Type: DEFAULT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.geo_features ALTER COLUMN id SET DEFAULT nextval('public.geo_features_id_seq'::regclass);


--
-- Name: models id; Type: DEFAULT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.models ALTER COLUMN id SET DEFAULT nextval('public.models_id_seq'::regclass);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: assessment_events assessment_events_pkey; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.assessment_events
    ADD CONSTRAINT assessment_events_pkey PRIMARY KEY (id);


--
-- Name: assessments assessments_pkey; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_pkey PRIMARY KEY (assessment_id);


--
-- Name: datasets datasets_pkey; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.datasets
    ADD CONSTRAINT datasets_pkey PRIMARY KEY (id);


--
-- Name: exposure_layer_summaries exposure_layer_summaries_pkey; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.exposure_layer_summaries
    ADD CONSTRAINT exposure_layer_summaries_pkey PRIMARY KEY (assessment_id, layer_type);


--
-- Name: exposure_results exposure_results_pkey; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.exposure_results
    ADD CONSTRAINT exposure_results_pkey PRIMARY KEY (id);


--
-- Name: geo_features geo_features_pkey; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.geo_features
    ADD CONSTRAINT geo_features_pkey PRIMARY KEY (id);


--
-- Name: models models_pkey; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.models
    ADD CONSTRAINT models_pkey PRIMARY KEY (id);


--
-- Name: geo_features uq_geo_features_layer_source_fid; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.geo_features
    ADD CONSTRAINT uq_geo_features_layer_source_fid UNIQUE (layer_type, source, source_feature_id);


--
-- Name: models uq_models_hazard_version; Type: CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.models
    ADD CONSTRAINT uq_models_hazard_version UNIQUE (hazard_type, version);


--
-- Name: idx_assessments_location; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX idx_assessments_location ON public.assessments USING gist (location);


--
-- Name: idx_datasets_footprint; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX idx_datasets_footprint ON public.datasets USING gist (footprint);


--
-- Name: idx_geo_features_geom; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX idx_geo_features_geom ON public.geo_features USING gist (geom);


--
-- Name: ix_assessment_events_assessment_id; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_assessment_events_assessment_id ON public.assessment_events USING btree (assessment_id);


--
-- Name: ix_assessments_area_id; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_assessments_area_id ON public.assessments USING btree (area_id);


--
-- Name: ix_assessments_created_at_desc; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_assessments_created_at_desc ON public.assessments USING btree (created_at DESC);


--
-- Name: ix_assessments_hazard_type; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_assessments_hazard_type ON public.assessments USING btree (hazard_type);


--
-- Name: ix_assessments_product_id; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_assessments_product_id ON public.assessments USING btree (product_id);


--
-- Name: ix_assessments_publication_status; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_assessments_publication_status ON public.assessments USING btree (publication_status);


--
-- Name: ix_assessments_status; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_assessments_status ON public.assessments USING btree (status);


--
-- Name: ix_exposure_results_assessment_id; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_exposure_results_assessment_id ON public.exposure_results USING btree (assessment_id);


--
-- Name: ix_geo_features_layer_type; Type: INDEX; Schema: public; Owner: disaster_user
--

CREATE INDEX ix_geo_features_layer_type ON public.geo_features USING btree (layer_type);


--
-- Name: assessment_events assessment_events_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.assessment_events
    ADD CONSTRAINT assessment_events_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(assessment_id) ON DELETE CASCADE;


--
-- Name: assessments assessments_dataset_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_dataset_id_fkey FOREIGN KEY (dataset_id) REFERENCES public.datasets(id) ON DELETE SET NULL;


--
-- Name: assessments assessments_model_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.models(id) ON DELETE SET NULL;


--
-- Name: exposure_layer_summaries exposure_layer_summaries_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.exposure_layer_summaries
    ADD CONSTRAINT exposure_layer_summaries_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(assessment_id) ON DELETE CASCADE;


--
-- Name: exposure_results exposure_results_assessment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.exposure_results
    ADD CONSTRAINT exposure_results_assessment_id_fkey FOREIGN KEY (assessment_id) REFERENCES public.assessments(assessment_id) ON DELETE CASCADE;


--
-- Name: exposure_results exposure_results_feature_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: disaster_user
--

ALTER TABLE ONLY public.exposure_results
    ADD CONSTRAINT exposure_results_feature_id_fkey FOREIGN KEY (feature_id) REFERENCES public.geo_features(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

