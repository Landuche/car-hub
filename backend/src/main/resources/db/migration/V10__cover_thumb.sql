-- Miniatura da capa, para os cards (a busca mostra fotos de ~300 px; a foto cheia
-- tem até 1600 px e o navegador, reduzindo tanto, serrilha). Fotos antigas sem
-- miniatura ganham uma na subida (ThumbnailBackfill).
ALTER TABLE car_version ADD COLUMN main_thumb VARCHAR(255);

UPDATE car_version v SET main_thumb = p.thumb_key
FROM version_photo p
WHERE p.version_id = v.id AND p.image_key = v.main_photo;
