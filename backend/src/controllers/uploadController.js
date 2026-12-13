export function createUploadController(uploadService) {
  return {
    async uploadImage(req, res, next) {
      try {
        const image = await uploadService.uploadImage({
          dataUrl: req.body?.dataUrl,
          userId: req.user?.id,
        });
        res.status(201).json({ image });
      } catch (err) {
        next(err);
      }
    },

    async serveImage(req, res, next) {
      try {
        const image = await uploadService.getImageById(req.params.id);
        res.setHeader('Content-Type', image.mimeType);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.status(200).send(image.buffer);
      } catch (err) {
        next(err);
      }
    },
  };
}
