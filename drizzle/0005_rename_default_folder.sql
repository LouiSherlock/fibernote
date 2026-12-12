UPDATE "folders"
SET "name" = '默认文件夹'
WHERE "is_default" = true AND "name" = '默认空间';
