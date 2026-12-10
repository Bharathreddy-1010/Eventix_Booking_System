export function createEventController(eventService) {
  return {
    listUpcoming(_req, res, next) {
      try {
        const events = eventService.listUpcoming();
        res.status(200).json({ events });
      } catch (err) {
        next(err);
      }
    },

    search(req, res, next) {
      try {
        const events = eventService.search(req.query);
        res.status(200).json({ events });
      } catch (err) {
        next(err);
      }
    },

    getById(req, res, next) {
      try {
        const event = eventService.getById(req.params.id);
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    create(req, res, next) {
      try {
        const event = eventService.create(req.body || {});
        res.status(201).json({ event });
      } catch (err) {
        next(err);
      }
    },

    update(req, res, next) {
      try {
        const event = eventService.update(req.params.id, req.body || {});
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    addSeats(req, res, next) {
      try {
        const event = eventService.addSeats(req.params.id, req.body || {});
        res.status(200).json({ event });
      } catch (err) {
        next(err);
      }
    },

    remove(req, res, next) {
      try {
        const result = eventService.delete(req.params.id);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
