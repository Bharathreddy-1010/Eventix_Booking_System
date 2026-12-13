import { Router } from 'express';
import { createEventRepository } from '../models/eventRepository.js';
import { createBookingRepository } from '../models/bookingRepository.js';
import { createEventService } from '../services/eventService.js';
import { createBookingService } from '../services/bookingService.js';
import { createGroqClient } from '../services/groqClient.js';
import { createAssistantService } from '../services/assistantService.js';
import { createAssistantController } from '../controllers/assistantController.js';

export function createAssistantRouter({ db, authenticate, config = {}, fetchFn = null }) {
  const eventRepository = createEventRepository(db);
  const bookingRepository = createBookingRepository(db);
  const eventService = createEventService({ eventRepository });
  const bookingService = createBookingService({ bookingRepository, eventRepository });

  const groqClient = createGroqClient({
    apiKey: config.groqApiKey || '',
    model: config.groqModel || 'llama-3.3-70b-versatile',
    fetchFn: fetchFn || globalThis.fetch,
  });

  const assistantService = createAssistantService({
    eventRepository,
    eventService,
    bookingService,
    groqClient,
  });
  const assistantController = createAssistantController(assistantService);

  const router = Router();
  router.use(authenticate);
  router.post('/chat', assistantController.chat);

  return router;
}
