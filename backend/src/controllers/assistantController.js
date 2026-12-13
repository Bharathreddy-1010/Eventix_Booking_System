export function createAssistantController(assistantService) {
  return {
    async chat(req, res, next) {
      try {
        const result = await assistantService.handleMessage({
          user: req.user,
          message: req.body?.message,
          context: req.body?.context || {},
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
