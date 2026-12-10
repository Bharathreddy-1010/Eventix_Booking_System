export function createAuthController(authService) {
  return {
    register(req, res, next) {
      try {
        const result = authService.register(req.body || {});
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },

    login(req, res, next) {
      try {
        const result = authService.login(req.body || {});
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    me(req, res, next) {
      try {
        const user = authService.getProfile(req.user.id);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
