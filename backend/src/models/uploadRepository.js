export function createUploadRepository(db) {
  return {
    async create({ id, uploadedBy = null, mimeType, dataBase64 }) {
      const row = await db.get(
        `INSERT INTO uploaded_images (id, uploaded_by, mime_type, data_base64)
         VALUES ($1, $2, $3, $4)
         RETURNING id, uploaded_by, mime_type, created_at`,
        [id, uploadedBy, mimeType, dataBase64]
      );
      return row;
    },

    async findById(id) {
      return db.get(
        `SELECT id, uploaded_by, mime_type, data_base64, created_at
         FROM uploaded_images
         WHERE id = $1`,
        [id]
      );
    },
  };
}
