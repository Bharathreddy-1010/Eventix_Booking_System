export function createEventController(eventService) {
  return {
    async listUpcoming(_req, res, next) {
      try {
        const events = await eventService.listUpcoming();
        res.status(200).json({ events });
      } catch (err) {
        next(err);
      }
    },

    async search(req, res, next) {
      try {
        const events = await eventService.search(req.query);
        res.status(200).json({ events });
      } catch (err) {
        next(err);
      }
    },

    async getById(req, res, next) {
      try {
        const event = await eventService.getById(req.params.id);
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    async create(req, res, next) {
      try {
        const event = await eventService.create(req.body || {}, req.user?.id);
        res.status(201).json({ event });
      } catch (err) {
        next(err);
      }
    },

    async update(req, res, next) {
      try {
        const event = await eventService.update(req.params.id, req.body || {}, req.user?.id);
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    async addSeats(req, res, next) {
      try {
        const event = await eventService.addSeats(req.params.id, req.body || {}, req.user?.id);
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const result = await eventService.delete(req.params.id, req.user?.id);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
