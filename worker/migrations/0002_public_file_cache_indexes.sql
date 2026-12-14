CREATE INDEX IF NOT EXISTS idx_file_metadata_public_object
  ON file_metadata(object_key, visibility);

CREATE INDEX IF NOT EXISTS idx_generated_assets_public_storage_path
  ON generated_assets(storage_path, public_visible);
